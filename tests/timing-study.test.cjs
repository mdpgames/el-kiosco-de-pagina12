'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { harness, source } = require('./board-fixture.cjs');

// Conserva los handlers de board.js. Los observadores de captura van antes de
// esos handlers y los de burbujeo después, como en la página.
function observe(node) {
  const listeners = [];
  node.addEventListener = (type, fn, options) => listeners.push({ type, fn, capture: !!options.capture });
  node.removeEventListener = (type, fn, capture) => {
    const i = listeners.findIndex(x => x.type === type && x.fn === fn && x.capture === capture);
    assert.notEqual(i, -1);
    listeners.splice(i, 1);
  };
  node.fire = (type, e, capture = false) => {
    for (const x of listeners) if (x.type === type && x.capture === capture) x.fn(e);
  };
  node.count = () => listeners.length;
  return node;
}

function setup({ search = '?medir=1', prueba = true, webdriver = false, reaction = false, iframe = false, belt = false } = {}) {
  const h = harness({ belt }), { G, Element, nodes } = h;
  h.c.DIA = { guardar() {} };
  h.c.TUT.after = () => {};
  Object.assign(G, { n: 2, boardRevision: 0, metadata: 'no-exportar' });
  const board = observe(nodes.get('board')), document = observe({ hidden: false }), window = observe({});
  window.KE = h.c.KE;
  const debug = new Element('div', 'dbg'), section = {}, c = key => nodes.get('study' + key);
  let clock = 0, nextFrame, report, clicked = 0, revoked = 0, opened = 0;
  new Element('div', 'ad').classList.add('off');
  debug.hidden = true;
  debug.querySelector = () => ({ after(el) {
    for (const m of el.innerHTML.matchAll(/id="(study\w+)"/g)) new Element('button', m[1]);
  } });
  board.querySelector = () => board.autoHint;
  section.scrollIntoView = () => {};
  Object.assign(document, {
    getElementById: id => nodes.get(id), hasFocus: () => true, body: new Element(),
    createElement: tag => tag === 'details' ? section : {
      click() { assert.equal(this.download, 'kiosco-tiempos.json'); clicked++; }, remove() {}
    }
  });
  const api = window.__kiosco = {
    P12: { prueba }, APP: { enIframe: iframe, userId: 'no-exportar' }, G: null,
    CAMPAIGN: { version: 5 }, DBGUI: { abrir() { debug.hidden = false; } },
    isOpen: vm.runInContext('isOpen', h.c)
  };
  vm.runInNewContext(source('timing-study.js'), {
    window, document, URLSearchParams, navigator: { webdriver }, location: { search },
    REACTION_TEST: reaction ? { open() { opened++; } } : undefined,
    performance: { now: () => clock },
    requestAnimationFrame(fn) { nextFrame = fn; return 1; },
    cancelAnimationFrame() { nextFrame = null; }, setTimeout: fn => fn(),
    Blob: class { constructor([data], options) { assert.equal(options.type, 'application/json'); this.data = data; } },
    URL: { createObjectURL(blob) { report = JSON.parse(blob.data); return 'blob:local'; },
      revokeObjectURL(url) { assert.equal(url, 'blob:local'); revoked++; } }
  });
  function tick(ms) { clock = ms; nextFrame?.(); }
  function play() { c('Start').onclick(); debug.hidden = true; api.G = G; tick(100); }
  function point(ms, type, shelf, slot, isTrusted = true) {
    clock = ms;
    const event = { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, isTrusted };
    board.fire(type, event, true);
    h.pointer(type, shelf, slot, event);
    board.fire(type, event);
  }
  function tap(ms, shelf, slot, trusted) {
    point(ms, 'pointerdown', shelf, slot, trusted);
    point(ms + 50, 'pointerup', shelf, slot, trusted);
  }
  function exportData() {
    const before = clicked;
    c('Export').onclick();
    assert.equal(clicked, before + 1); assert.equal(revoked, clicked);
    return report;
  }
  return { ...h, runtime: h.c, board, document, window, debug, section, c, play, tick, point, tap, exportData, api,
    frames: () => !!nextFrame, opened: () => opened };
}

test('el panel se carga al final y empieza detenido aun con ?medir=1', () => {
  assert.deepEqual(JSON.parse(source('manifest.json')).runtime.slice(-3), ['ui.js', 'reaction-test.js', 'timing-study.js']);
  const h = setup({ reaction: true });
  assert.equal(h.section.open, true); assert.equal(h.debug.hidden, false);
  assert.equal(h.board.count(), 0); assert.equal(h.frames(), false);
  assert.match(h.c('Status').textContent, /Detenida/);
  h.c('Reaction').onclick();
  assert.equal(h.opened(), 1); assert.equal(h.frames(), false);
  const normal = setup({ search: '' });
  assert.equal(normal.debug.hidden, true); assert.equal(normal.c('Reaction'), undefined);
  for (const opts of [{ prueba: false }, { iframe: true }, { search: '?prueba=1-20' }, { search: '?userId=abc' }, { search: '?date=x' }])
    assert.equal(setup(opts).c('Start'), undefined);
  for (const opts of [{ webdriver: true }, { search: '?bot=1' }]) {
    const bot = setup(opts);
    assert.equal(bot.c('Start').disabled, true); bot.play(); assert.equal(bot.frames(), false);
  }
});

test('dos toques y un arrastre reales del motor separan búsqueda, selección y entrega', () => {
  const h = setup();
  h.play();
  h.tap(300, 0, 1); h.tap(450, 2, 1);
  h.G.lock.add(3); h.tick(560); h.G.lock.clear();
  h.point(650, 'pointerdown', 1, 1);
  h.point(690, 'pointermove', 2, 0);
  h.point(850, 'pointerup', 2, 0);
  assert.equal(h.G.used, 2);
  const report = h.exportData();
  assert.equal(report.formato, 'kiosco-tiempos-v1'); assert.equal(report.campana, 5);
  assert.doesNotMatch(JSON.stringify(report), /no-exportar|sifon|userId|clientX|clientY/);
  const common = { intento: 1, modo: 'av', nivel: 2, estantes: 4, entrada: 'touch', errores: 0, deselecciones: 0,
    piezasFrente: 4, ventaDirecta: false };
  assert.deepEqual(report.muestras, [
    { ...common, gesto: 'toques', primerVistazoMs: 200, busquedaMs: 200, seleccionMs: 50,
      colocacionMs: 150, intervaloMs: null, reutilizaDestino: null, conAnimacion: false },
    { ...common, gesto: 'arrastre', primerVistazoMs: null, busquedaMs: 150, seleccionMs: 40,
      colocacionMs: 160, intervaloMs: 350, reutilizaDestino: true, conAnimacion: true }
  ]);
});

test('contactos vacíos y deselecciones se cuentan aparte. El Diario no exporta su fecha', () => {
  const h = setup();
  h.G.mode = 'dia'; h.G.n = 'no-exportar'; h.G.cuenta = true;
  h.play(); h.tick(750); h.G.cuenta = false; h.tick(1000);
  h.tap(1100, 2, 0); h.tap(1200, 0, 1); h.tap(1300, 0, 1);
  h.tap(1500, 1, 0); h.tap(1700, 2, 0);
  const [sample] = h.exportData().muestras;
  assert.equal(sample.errores, 1); assert.equal(sample.deselecciones, 1);
  assert.equal(sample.primerVistazoMs, 100); assert.equal(sample.busquedaMs, 500);
  assert.equal(sample.modo, 'dia'); assert.equal(sample.nivel, null);
});

test('cuenta frentes disponibles al soltar, incluida la rotativa visible, y reconoce ventas con comodín', () => {
  for (const [off, expected] of [[0, 5], [80, 6]]) {
    const h = setup({ belt: true });
    h.G.sh[0].f[1].t = 'radio';
    h.G.sh[1].f[0].t = 'caramelo';
    h.play(); h.tap(200, 0, 1);
    h.G.off = off;
    h.tap(350, 1, 2);
    const [sample] = h.exportData().muestras;
    assert.equal(sample.ventaDirecta, true);
    assert.equal(sample.estantes, 6);
    assert.equal(sample.piezasFrente, expected); // No incluye persiana ni reserva.
  }
});

test('también identifica el destino previo al retirar de allí y distingue una jugada sin relación', () => {
  for (const reuse of [true, false]) {
    const h = setup(); h.play();
    h.tap(200, 0, 1); h.tap(350, 2, 1);
    // El fixture no hace render. Actualizar el estante del sprite como en el juego.
    h.runtime.els.get(1).shelf = 2;
    h.board.fire('lostpointercapture', { pointerId: 1 });
    if (reuse) h.tap(600, 2, 1); else h.tap(600, 0, 0);
    h.tap(800, 1, 2);
    const [, sample] = h.exportData().muestras;
    assert.equal(sample.reutilizaDestino, reuse);
  }
});

test('pausas, pérdida de foco y saltos de animación cortan los intervalos', () => {
  for (const kind of ['modal', 'ad', 'debug', 'hidden', 'blur', 'gap']) {
    const h = setup(); h.play();
    h.tap(200, 0, 1); h.tap(350, 2, 1); h.tick(500);
    const interrupt = on => {
      if (kind === 'modal' || kind === 'ad') h.nodes.get(kind).classList.toggle('off', !on);
      if (kind === 'debug') h.debug.hidden = !on;
      if (kind === 'hidden') { h.document.hidden = on; h.document.fire('visibilitychange'); }
      if (kind === 'blur') h.window.fire(on ? 'blur' : 'focus');
    };
    interrupt(true); h.tick(650); interrupt(false); h.tick(kind === 'gap' ? 5000 : 750);
    const t = kind === 'gap' ? 5100 : 850;
    h.tap(t, 1, 1); h.tap(t + 150, 2, 2);
    const [, sample] = h.exportData().muestras;
    assert.equal(sample.intervaloMs, null, kind); assert.equal(sample.busquedaMs, 100, kind);
    assert.equal(sample.primerVistazoMs, null, kind);
    assert.equal(sample.reutilizaDestino, null, kind);
  }
});

test('descarta tutorial, restauraciones, pistas, bots y entradas sintéticas', () => {
  for (const kind of ['tut', 'resume', 'hint', 'auto', 'bot', 'synthetic']) {
    const h = setup();
    if (kind === 'tut') h.G.mode = 'tut';
    if (kind === 'resume') h.G.resumeReplay = true;
    if (kind === 'auto') { h.G.n = 1; h.board.autoHint = true; }
    h.play();
    if (kind === 'hint') { h.G.hintPending = true; h.tick(120); h.G.hintPending = false; h.G.hints--; }
    if (kind === 'bot' || kind === 'resume') h.runtime.doMove(0, 1, 2, 1, kind);
    else { h.tap(200, 0, 1, kind !== 'synthetic'); h.tap(350, 2, 1, kind !== 'synthetic'); }
    h.tick(500);
    assert.equal(h.c('Export').disabled, true, kind);
    if (kind === 'tut') continue;
    h.G.resumeReplay = false; h.board.autoHint = false; h.tick(550);
    h.tap(650, 1, 1); h.tap(800, 2, 0);
    const samples = h.exportData().muestras;
    assert.equal(samples.length, 1, kind); assert.equal(samples[0].intervaloMs, null, kind);
    assert.equal(samples[0].primerVistazoMs, null, kind);
  }
});

test('detener libera los listeners y conserva la descarga. Borrar quita las muestras y detiene', () => {
  const h = setup();
  h.api.G = h.G; h.play();
  h.tap(200, 0, 1); h.tap(350, 2, 1);
  h.c('Stop').onclick(); h.tap(450, 1, 1); h.tap(600, 2, 0);
  assert.equal(h.frames(), false);
  assert.equal(h.board.count() + h.window.count() + h.document.count(), 0);
  const data = h.exportData();
  assert.equal(data.muestras.length, 1); assert.equal(data.muestras[0].primerVistazoMs, null);
  h.c('Start').onclick(); h.c('Clear').onclick();
  assert.equal(h.frames(), false); assert.equal(h.c('Export').disabled, true);
  assert.match(h.c('Status').textContent, /Detenida.*0 jugadas/);
});
