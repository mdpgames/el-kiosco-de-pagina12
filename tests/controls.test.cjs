'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Ejecutar las funciones distribuidas con sus dependencias externas controladas.
const read = name => fs.readFileSync(path.resolve(__dirname, '../src', name), 'utf8');
function section(text, from, to) {
  const a = text.indexOf(from), b = text.indexOf(to, a + from.length);
  assert.ok(a >= 0 && b > a, `Sección de producción: ${from}`);
  return text.slice(a, b);
}
const flow = read('flow.js'), board = read('board.js'), ui = read('ui.js');
const load = (code, globals) => {
  const c = vm.createContext({performance:{now:()=>0}, ...globals});
  vm.runInContext(read('tutorial-content.js'), c);
  if (code.includes('CLOCK.')) {
    c.document ??= {};
    c.document.addEventListener ??= () => {};
    c.addEventListener ??= () => {};
    c.setInterval ??= () => {};
    vm.runInContext(read('clock.js'), c);
  }
  vm.runInContext(code, c);
  return c;
};
const freshGame = (overrides = {}) => ({ n: 4, L: { seconds: 60, par: 5, shelves: [] }, sh: [], mode: 'av', proc: true, used: 2, elapsedMs: 3000, tickAt: 0, score: 0, pen: 0, hints: 3, lock: new Set(), over: false, ...overrides });

test('reiniciar conserva nivel y modalidad en Aventura rejugada y modo prueba', () => {
  const calls = [], level = { seconds: 90, shelves: [] };
  const c = load(section(flow, 'function restartKeep()', 'function modal('), {
    G: freshGame({ n: 2, L: level }),
    VIDAS: { hay: () => true, sinVidas: () => calls.push('sin-vidas') },
    PROC: { S: { n: 7 }, play: quiet => calls.push(['actual', quiet]) },
    startLevel: (...args) => calls.push(args), abandona: () => calls.push('abandona')
  });
  c.retryLevel();
  assert.deepEqual(calls.pop(), [2, true, level, 'av']);
  c.G = freshGame({ mode: 'test', proc: false, n: 35, L: level });
  c.retryLevel();
  assert.deepEqual(calls.pop(), [35, true, level, 'test']);
  c.G = freshGame({ n: 7 });
  c.retryLevel();
  assert.deepEqual(calls.pop(), ['actual', true]);
  c.VIDAS.hay = () => false;
  c.retryLevel();
  assert.equal(calls.pop(), 'sin-vidas');
});

test('el reloj corre al verse la góndola y guarda el intento una sola vez, sin esperar una jugada', () => {
  for (const mode of ['av', 'dia', 'tut']) {
    const saved = []; let now = 0;
    const c = load(read('clock.js') + '\nglobalThis.timer = CLOCK;', {
      performance: { now: () => now }, document: { hidden: false, addEventListener() {} }, addEventListener() {}, setInterval() {},
      G: freshGame({ mode, used: 0, elapsedMs: 0, tickAt: null, cuenta: true }), AD: { on: false }, clockHud() {}, checkEnd() {},
      $: id => ({ classList: { contains: () => id === '#modal' } }),
      VIDAS: { enCurso: () => saved.push('vida') }, RESUME: { capture: () => saved.push('av') }, DIA: { guardar: () => saved.push('dia') }
    });
    const advance = ms => { for (const end = now + ms; now < end;) { now += 100; c.timer.pulse(); } };
    advance(3000);
    assert.equal(c.G.elapsedMs, 0, 'La cuenta regresiva no gasta tiempo'); assert.equal(c.timer.started(c.G), false);
    c.G.cuenta = false; advance(2000);
    assert.equal(c.timer.started(c.G), mode !== 'tut'); assert.equal(c.G.elapsedMs, mode === 'tut' ? 0 : 1900);
    assert.deepEqual(saved, { av: ['vida', 'av'], dia: ['dia'], tut: [] }[mode]);
  }
});

test('abandono cobra una sola vez y nunca en un nivel sin empezar o ya ganado', () => {
  const calls = [];
  const c = load(section(flow, 'function abandona()', 'function confirmUndo('), {
    G: freshGame(), LOG() {}, PERFIL: { nivel: () => calls.push('perfil') },
    VIDAS: { perder: () => calls.push('vida') }, PROC: { done: () => calls.push('progreso') }
  });
  c.abandona(); c.abandona();
  assert.deepEqual(calls, ['perfil', 'vida', 'progreso']);
  c.G = freshGame({ used: 0, elapsedMs: 0 }); c.abandona();
  c.G = freshGame({ over: true, won: true }); c.abandona();
  assert.equal(calls.length, 3);
  c.G = freshGame({ used: 0, elapsedMs: 1500 }); c.abandona();
  assert.equal(calls.length, 6, 'mirar la góndola con el reloj en marcha ya es un intento');
});

test('victoria cierra la vida antes de esperar el arte, incluso en el nivel 10', async () => {
  let release, lives = 0, progress = 0, profile = 0;
  const animation = new Promise(resolve => { release = resolve; });
  const c = load(section(flow, 'async function win()', 'function lose('), {
    G: freshGame({ n: 10 }),
    VIDAS: { ganar: () => { lives++; return ''; } },
    PROC: { S: { done: {} }, done: () => progress++ },
    starsFor: () => 3, hud() {}, ARTE: { ganar: () => animation }, PERFIL: { nivel: () => profile++ }
  });
  const pending = c.win();
  c.win();
  assert.equal(lives, 1);
  assert.equal(progress, 1);
  assert.equal(profile, 1);
  assert.equal(c.G.resultHandled, 'win');
  c.G = null; release(); await pending;
  assert.equal(lives, 1);
});

test('derrota no cobra dos veces si dos comprobaciones llegan durante una animación', async () => {
  let release, lives = 0, progress = 0, hudUpdates = 0;
  const animation = new Promise(resolve => { release = resolve; });
  const c = load(section(flow, 'async function perderNivel(', '// Versión vidas: en Aventura'), {
    G: freshGame(), compact: () => ({ sh: [] }), LOG() {},
    PROC: { done: () => progress++ }, PERFIL: { nivel() {} },
    VIDAS: { perder: () => { lives++; return ''; }, n: 2 },
    wait: () => animation, FX: { lose: () => 0 }, hud: () => hudUpdates++,
    beginPresentation: () => ({ pause: () => animation, active: () => !!c.G })
  });
  const pending = c.perderNivel('time');
  c.perderNivel('stuck');
  assert.equal(lives, 1); assert.equal(progress, 1); assert.equal(hudUpdates, 1);
  c.G = null; release(); await pending;
});

for (const mode of ['av', 'dia']) {
  test('antes de usar las ayudas, la confirmación explica el efecto real en ' + mode, () => {
    const av = mode === 'av', messages = [], button = {};
    const c = load(section(flow, 'function confirmUndo()', 'function confirmRetry()') +
      section(flow, 'function undo()', 'let hintTimer =') +
      section(flow, "$('#btnHint').onclick = function pista()", 'let tipEl ='), {
      G: freshGame({ mode, hist: [{ used: 1 }], undos: 3 }),
      $: id => id === '#btnHint' ? button : { classList: { contains: () => id === '#modal' } },
      modal: message => messages.push(message), AD: { on: false }, ADS: false, limitado: () => av,
      repeatPaidHint: () => false
    });
    const before = JSON.stringify(c.G);
    c.undo(); button.onclick();
    assert.equal(JSON.stringify(c.G), before, 'abrir la confirmación no consume la ayuda');
    assert.match(messages[0], /reloj conserva el tiempo/);
    assert.match(messages[0], av ? /Nivel 4/ : /Partida del día/);
    assert.match(messages[0], /data-a="undook"/);
    assert.match(messages[1], av ? /no descuenta segundos/ : /cuesta 100 puntos/);
    assert.match(messages[1], /data-a="pistaok"/);
    for (const message of messages) assert.match(message, /data-a="close">Cancelar/);
  });
}

function hintsHarness(solution = [[0, 0, 1, 0]]) {
  const timers = [], shown = [], messages = [], attempts = [], hintButton = {}, modal = { off: true }, game = { off: false };
  const state = { m: 0, cols: 2, rows: 1, sh: [{ f: ['mate', null, null], b: [], k: 0 }, { f: ['alfajor', null, null], b: [], k: 0 }] };
  const c = load(section(flow, 'let hintTimer =', 'let tipEl ='), {
    G: freshGame({ hintOk: true }), ADS: false, limitado: () => false, AD: { on: false },
    document: { querySelectorAll: () => [] },
    $: s => s === '#btnHint' ? hintButton : { classList: { contains: () => s === '#modal' ? modal.off : game.off } },
    compact: () => JSON.parse(JSON.stringify(state)),
    HINTS: { cancel() {}, prepare(s, budget, repeat, current, done) { done(repeat || solution?.[0] || null); } },
    HINT_UI: { show() {}, clear() {}, notice: text => messages.push(text) },
    clearSel() {}, hud() {}, ayudasHud() {}, confirmHint() { throw new Error('La pista ya estaba confirmada'); },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimeout() {},
    KE: require('../src/engine.js'),
    SND: { play() {} }, LOG() {}, bumpEl() {}, DIA: { guardar() {} }, VIDAS: { enCurso: () => attempts.push(c.G.used) },
    floatText: (i, text) => messages.push(text)
  });
  c.showMove = mv => shown.push(mv);
  return { c, shown, messages, attempts, state, modal, game, request: () => hintButton.onclick(), finish: () => timers.findLast(t => t.ms === 30).fn() };
}

test('una búsqueda sin resultado no consume ayudas ni declara el tablero imposible', () => {
  const h = hintsHarness(null); h.request(); h.finish();
  assert.equal(h.c.G.hints, 3); assert.equal(h.c.G.used, 2);
  assert.deepEqual(h.messages, ['No encontré una pista']);
  assert.equal(h.shown.length, 0); assert.equal(h.c.G.hintPending, false);
});

test('pista válida cobra exactamente una vez aun con dos pedidos rápidos', () => {
  const h = hintsHarness(); h.request(); h.request(); h.finish();
  assert.equal(h.c.G.hints, 2); assert.equal(h.c.G.used, 2); assert.equal(h.c.G.elapsedMs,3000); assert.equal(h.shown.length, 1);
  h.request();
  assert.equal(h.c.G.hintPending, false, 'No se inicia otra búsqueda mientras la pista sigue visible');
});

test('una solicitud nueva verifica una ruta completa sin descontar tiempo ni reutilizar a ciegas la anterior', () => {
  const h = hintsHarness(), g = h.c.G;
  g.hints = 2;
  g.paidHint = { mv: [1, 0, 0, 1], revision: 0, key: JSON.stringify(h.state) };
  const checked = [];
  h.c.HINTS.prepare = (s, budget, repeat, current, done) => {
    checked.push({ budget, repeat });
    assert.equal(current(), true);
    done([0, 0, 1, 1]);
  };
  h.request(); h.finish();
  assert.deepEqual(checked, [{ budget: 64, repeat: null }]);
  assert.deepEqual(h.shown, [[0, 0, 1, 1]]);
  assert.equal(g.used, 2); assert.equal(g.hints, 1); assert.equal(g.elapsedMs,3000);
  assert.deepEqual(g.paidHint.mv, h.shown[0]);
});

test('una pista del Diario informa y guarda el costo completo aun con puntaje bajo', () => {
  for (const [score, pen] of [[0, 0], [150, 100], [250, 100]]) {
    const h = hintsHarness(); Object.assign(h.c.G, { mode: 'dia', score, pen, used: 0 });
    h.request(); h.finish();
    assert.equal(h.c.G.pen, pen + 100); assert.equal(h.c.G.used, 0); assert.equal(h.c.G.score, score);
    assert.equal(h.c.G.hints, 2); assert.deepEqual(h.messages, ['−100']);
  }
});

test('la primera pista consume sólo una ayuda y conserva el tiempo de observación', () => {
  const h = hintsHarness(); h.c.G.used = 0; h.request(); h.finish();
  assert.deepEqual(h.attempts, []);
  assert.equal(h.c.G.used, 0); assert.equal(h.c.G.hints, 2); assert.equal(h.c.G.elapsedMs,3000);
  const missing = hintsHarness(null); missing.c.G.used = 0; missing.request(); missing.finish();
  assert.deepEqual(missing.attempts, []); assert.equal(missing.c.G.used, 0);
  const obsolete = hintsHarness(); obsolete.c.G.used = 0; obsolete.request(); obsolete.c.clearHint(); obsolete.finish();
  assert.deepEqual(obsolete.attempts, []); assert.equal(obsolete.c.G.used, 0);
});

test('pistas pendientes se descartan al cambiar de nivel, mover, abrir ayuda o salir al mapa', () => {
  for (const change of [
    h => { h.c.G = freshGame({ hintOk: true }); },
    h => { h.state.sh[0].f[0] = 'sifon'; },
    h => { h.c.clearHint(); },
    h => { h.modal.off = false; },
    h => { h.game.off = true; },
    h => { h.c.G.used = 9; }
  ]) {
    const h = hintsHarness(); h.request(); change(h); const used = h.c.G.used; h.finish();
    assert.equal(h.c.G.hints, 3); assert.equal(h.c.G.used, used); assert.equal(h.shown.length, 0);
  }
});

test('el primer paso del tutorial acepta tanto toque como arrastre', () => {
  const c = load(section(ui, '  const STEPS =', '  const img =') + '\nglobalThis.steps = STEPS;', {});
  assert.equal(c.steps[0][1]({ how: 'tap' }), true);
  assert.equal(c.steps[0][1]({ how: 'drag' }), true);
  assert.equal(c.steps[0][1]({}), false);
});

test('consultar las reglas conserva el objeto de partida, tablero, tiempo y ayudas', () => {
  let html = '';
  const buttons = {}, game = freshGame({ L: { seconds: 60, mechs: ['caja'] } });
  const before = JSON.stringify(game);
  const c = load(section(ui, 'const TUT =', '\nif (TEST)') + '\nglobalThis.tut = TUT;', {
    G: game, SPR: t => 'sprites/' + t, nameOf: t => t, STAR: () => '<svg></svg>', VIDA_IMG: 'vida.webp',
    P: {}, P12: { prueba: true }, localStorage: { getItem: () => null },
    MECH: { caja: { name: 'Caja' } },
    modal: text => { html = text; },
    $: id => buttons[id] || (buttons[id] = {})
  });
  c.tut.help();
  assert.equal(c.G, game); assert.equal(JSON.stringify(game), before);
  assert.match(html, />Volver</); assert.match(html, /Siguiente/);
  buttons['#tutHelpNext'].onclick();
  assert.match(html, /También podés tocar un producto y después tocar otro estante/);
  buttons['#tutHelpPrev'].onclick();
  assert.match(html, /Arrastrá un producto a otro estante/);
  assert.equal(c.G, game); assert.equal(JSON.stringify(game), before);
});

test('diálogos aíslan el foco y permiten usar Debug visible exclusivamente en prueba', () => {
  const listeners = {}, doc = { activeElement: null, addEventListener: (name, fn) => { listeners[name] = fn; } };
  class Element {
    constructor(type, off = false) {
      this.type = type; this.attrs = {}; this.children = []; this.isConnected = true; this.scrolls = [];
      const classes = new Set(off ? ['off'] : []);
      this.classList = { contains: x => classes.has(x), add: x => classes.add(x), remove: x => classes.delete(x) };
    }
    append(...items) { for (const item of items) { item.parent = this; this.children.push(item); } }
    contains(item) { return item === this || this.children.some(c => c.contains(item)); }
    descendants() { return this.children.flatMap(c => [c, ...c.descendants()]); }
    setAttribute(k, v) { this.attrs[k] = v; }
    hasAttribute(k) { return Object.hasOwn(this.attrs, k); }
    closest() { for (let e = this; e; e = e.parent) if (e.hidden || e.inert) return e; return null; }
    getClientRects() { return this.closest() ? [] : [{}]; }
    getBoundingClientRect() { return this.rect || { top: 0, bottom: 100, left: 0, right: 100 }; }
    scrollIntoView(options) { this.scrolls.push(options); }
    querySelectorAll() { return this.descendants().filter(c => c.type === 'button' || c.type === 'input'); }
    querySelector(selector) {
      if (selector === '[role="dialog"]') return this.descendants().find(c => c.attrs.role === 'dialog');
      if (selector === 'h1, h2') return this.descendants().find(c => c.type === 'h1');
      if (selector === '#rRow' || selector === '#rRow, .stock-grid, #masteryPracticeHub') return this.descendants().find(c => c.id === 'rRow' || c.attrs.id === 'rRow') || null;
      return this.descendants().find(c => c.attrs['data-a'] === 'close');
    }
    focus() { doc.activeElement = this; }
    click() { if (this.onclick) this.onclick(); }
  }
  const home = new Element('section'), map = new Element('section', true), game = new Element('section', true);
  const modal = new Element('div', true), ad = new Element('div', true), gear = new Element('button'), mapBack = new Element('button');
  const debug = new Element('div'), debugInput = new Element('input'), debugClose = new Element('button'), account = { prueba: true };
  debug.hidden = true; debug.append(debugInput, debugClose);
  home.append(gear); map.append(mapBack);
  const card = new Element('div'), heading = new Element('h1'), first = new Element('button'), close = new Element('button');
  card.setAttribute('role', 'dialog'); close.setAttribute('data-a', 'close'); card.append(heading, first, close); modal.append(card);
  const elements = { '#home': home, '#map': map, '#game': game, '#modal': modal, '#ad': ad, '#dbg': debug, '#d_x': debugClose };
  doc.activeElement = gear;
  const c = load(section(board, 'const UI_FOCUS =', '\nfunction show(') + '\nglobalThis.uiFocus = UI_FOCUS;', {
    $: s => elements[s], document: doc, P12: account, MutationObserver: class { observe() {} }
  });
  assert.equal(map.inert, true); assert.equal(game.inert, true); assert.equal(home.inert, false);
  modal.classList.remove('off'); c.uiFocus.sync();
  assert.equal(home.inert, true); assert.equal(home.attrs['aria-hidden'], 'true');
  assert.equal(doc.activeElement, first); assert.equal(card.attrs['aria-labelledby'], heading.id);
  let prevented = false;
  close.focus(); listeners.keydown({ key: 'Tab', preventDefault: () => { prevented = true; } });
  assert.equal(doc.activeElement, first); assert.equal(prevented, true);
  listeners.keydown({ key: 'Tab', shiftKey: true, preventDefault() {} });
  assert.equal(doc.activeElement, close);
  close.onclick = () => { modal.classList.add('off'); c.uiFocus.sync(); };
  listeners.keydown({ key: 'Escape', preventDefault() {} });
  assert.equal(doc.activeElement, gear); assert.equal(modal.inert, true); assert.equal(home.inert, false);
  home.classList.add('off'); map.classList.remove('off'); c.uiFocus.sync();
  assert.equal(doc.activeElement, mapBack); assert.equal(home.inert, true); assert.equal(map.inert, false);
  modal.classList.remove('off'); c.uiFocus.sync();
  debug.hidden = false; debugInput.focus(); listeners.focusin({ target: debugInput });
  assert.equal(doc.activeElement, debugInput);
  listeners.keydown({ key: '5' }); c.uiFocus.sync();
  assert.equal(doc.activeElement, debugInput, 'Una actualización de la tarjeta no roba el foco al input Debug');
  prevented = false;
  listeners.keydown({ key: 'Tab', preventDefault: () => { prevented = true; } });
  assert.equal(prevented, false);
  account.prueba = false; listeners.focusin({ target: debugInput });
  assert.equal(doc.activeElement, first, 'La excepción no existe fuera de prueba');
  account.prueba = true; debugInput.focus(); debug.hidden = true; listeners.focusin({ target: debugInput });
  assert.equal(doc.activeElement, first, 'Un panel oculto no evita el encierro de foco');
  debug.hidden = false; debugInput.focus();
  modal.classList.add('off'); c.uiFocus.sync();
  assert.equal(doc.activeElement, debugInput, 'Cerrar Configuración al abrir Debug conserva el foco en su input');
  modal.classList.remove('off'); c.uiFocus.sync();
  debugClose.onclick = () => { debug.hidden = true; c.uiFocus.sync(); };
  listeners.keydown({ key: 'Escape', preventDefault() {} });
  assert.equal(doc.activeElement, first);
  card.rect = { top: 20, bottom: 120, left: 0, right: 100 };
  first.rect = { top: -70, bottom: -50, left: 5, right: 40 };
  close.rect = { top: 140, bottom: 184, left: 5, right: 90 };
  close.focus(); listeners.keydown({ key: 'Tab', preventDefault() {} });
  assert.equal(doc.activeElement, first);
  assert.equal(first.scrolls.length, 1, 'Tab envuelve a un control de arriba y lo trae a la vista');
  assert.equal(first.scrolls[0].block, 'nearest'); assert.equal(first.scrolls[0].inline, 'nearest');
  first.focus(); listeners.keydown({ key: 'Tab', shiftKey: true, preventDefault() {} });
  assert.equal(doc.activeElement, close); assert.equal(close.scrolls.length, 1, 'ShiftTab muestra el último control');
  first.rect = { top: 30, bottom: 50, left: 5, right: 40 };
  close.focus(); listeners.keydown({ key: 'Tab', preventDefault() {} });
  assert.equal(first.scrolls.length, 1, 'Un control ya visible no provoca scroll');
  close.click();
  assert.equal(mapBack.scrolls.length, 0, 'Volver al tablero no desplaza su posición');
});

test('una venta envuelta pendiente no toca productos de otro nivel con los mismos ids', async () => {
  let release, touched = 0;
  const paused = new Promise(resolve => { release = resolve; });
  const trio = [0, 1, 2].map(id => ({ id, t: 'mate', wasW: true }));
  const original = freshGame({ sh: [{ f: trio, b: [] }] });
  const elements = new Map(trio.map(it => [it.id, { classList: { add: () => touched++ } }]));
  const c = load(section(board, 'async function resolveShelf(', '// Una venta abre las cajas'), {
    G: original, els: elements, cnt: list => list.filter(Boolean).length, isTrio: () => true,
    wait: () => paused
  });
  const pending = c.resolveShelf(0, original);
  c.G = freshGame();
  // El nuevo nivel vuelve a numerar desde cero. Ni sus nodos ni sus registros pueden tocarse.
  elements.clear(); elements.set(0, { classList: { add: () => touched++ } });
  release(); await pending;
  assert.equal(touched, 0);
});

test('el temporizador de una caja antigua no borra un producto del nivel nuevo', () => {
  for (const sameGame of [false, true]) {
    let timer, removed = 0;
    const original = freshGame({ sh: [{ f: [{ id: 0, t: 'caja' }, null, null], b: [] }] });
    const box = { classList: { add() {} }, remove: () => removed++ };
    const elements = new Map([[0, box]]);
    const c = load(section(board, 'function openBoxes(', '// Vuelto (misma regla'), {
      G: original, els: elements, neighbors: () => [0], KE: { BOX: 'caja' }, FX: { box() {} }, fijarSalida() {},
      setTimeout: fn => { timer = fn; }
    });
    c.openBoxes(0, original);
    const replacement = {};
    elements.set(0, replacement);
    if (!sameGame) c.G = freshGame();
    timer();
    assert.equal(elements.get(0), replacement); assert.equal(removed, 0);
  }
});

test('el temporizador de caja elimina normalmente su propio nodo y registro', () => {
  let timer, removed = 0;
  const original = freshGame({ sh: [{ f: [{ id: 0, t: 'caja' }, null, null], b: [] }] });
  const elements = new Map([[0, { classList: { add() {} }, remove: () => removed++ }]]);
  const c = load(section(board, 'function openBoxes(', '// Vuelto (misma regla'), {
    G: original, els: elements, neighbors: () => [0], KE: { BOX: 'caja' }, FX: { box() {} }, fijarSalida() {},
    setTimeout: fn => { timer = fn; }
  });
  c.openBoxes(0, original); timer();
  assert.equal(elements.has(0), false); assert.equal(removed, 1);
});

test('salir invalida cargas antes de abrir el destino y antes de preparar el mapa', () => {
  const calls = [];
  const c = load(section(board, 'function cancelPendingGeneration()', '\nfunction layout('), {
    G: { mode: 'av', proc: true }, TEST: false,
    DIA: { cancelPending: () => calls.push('daily-cancel') },
    PROC: { cancelGeneration: () => calls.push('worker-cancel'), map: () => calls.push('map-and-prepare') },
    HOME: { show: () => calls.push('home') }, TUT: { close: () => calls.push('tutorial-close') }
  });
  c.goMap();
  assert.deepEqual(calls.splice(0), ['daily-cancel', 'worker-cancel', 'map-and-prepare']);
  c.G.mode = 'dia'; c.goMap();
  assert.deepEqual(calls.splice(0), ['daily-cancel', 'worker-cancel', 'home']);
  c.G.mode = 'tut'; c.goMap();
  assert.deepEqual(calls, ['daily-cancel', 'worker-cancel', 'tutorial-close']);
});
