'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const KE = require('../src/engine.js');

const read = file => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
const ui = read('ui.js'), board = read('board.js'), effects = read('effects.js');
function section(source, from, to) {
  const first = source.indexOf(from), last = source.indexOf(to, first + from.length);
  assert.ok(first >= 0 && last > first, from);
  return source.slice(first, last);
}

function domNode() {
  const classes = new Set(), contents = new Map();
  return {
    textContent: '', style: {}, children: [], offsetHeight: 110,
    classList: { add: key => classes.add(key), remove: key => classes.delete(key), contains: key => classes.has(key) },
    appendChild(node) { this.children.push(node); node.parent = this; },
    remove() { if (this.parent) this.parent.children = this.parent.children.filter(n => n !== this); },
    querySelector(key) {
      if (!contents.has(key)) contents.set(key, { textContent: '' });
      return contents.get(key);
    },
  };
}

const plain = value => JSON.parse(JSON.stringify(value));
const movesBackAndForth = [[1, 0, 2, 1], [2, 1, 1, 0]];
const forbidden = () => { throw new Error('El tutorial no liquida vidas ni resultados de Aventura o Diario'); };

function harness(saved = { tut: false, vistas: {} }) {
  const nodes = new Map(), saves = [], calls = [], intervals = new Map(), timeouts = new Map();
  const $ = key => nodes.get(key) || null;
  for (const key of ['#game', '#game>.tips', '#modal', '.bottom']) nodes.set(key, domNode());
  nodes.get('#modal').classList.add('off');
  let hand = false, id = 0;
  const context = vm.createContext({
    $, G: null, P: plain(saved), KE, AD: {}, P12: { prueba: false }, TEST: null,
    SPR: t => 'sprites/' + t, nameOf: t => t, STAR: () => '',
    MECH: { persiana: { name: 'Persiana' }, envuelto: { name: 'Paquete envuelto' }, rotativa: { name: 'Rotativa' },
      caja: { name: 'Caja' }, caramelo: { name: 'Caramelo' }, pedido: { name: 'Pedido' } },
    addEventListener(){}, document: { hidden: false, addEventListener(){}, createElement: domNode, querySelector: key => key === '.hand' && hand ? {} : $(key) },
    setInterval(fn) { intervals.set(++id, fn); return id; }, clearInterval: key => intervals.delete(key),
    setTimeout(fn) { timeouts.set(++id, fn); return id; }, clearTimeout: key => timeouts.delete(key),
    layout() {}, placeTips() {}, render() {}, clearSel() {}, cancelPendingGeneration() {},
    clearHint() { hand = false; }, findHint: () => [1, 0, 2, 1], showMove() { hand = true; }, drag: null,
    freeSlot: i => context.G.sh[i].f.indexOf(null), cartVisible: () => true, cnt: row => row.filter(Boolean).length, els: new Map(),
    movable: it => it && it.t !== KE.BOX && it.t !== KE.WILD, moveCoordinate: v => Number.isSafeInteger(v) ? v : null,
    snap: () => context.compact(), resolveShelf: () => { throw new Error('Esta pareja reversible no implica venta ni cambio de capa'); },
    FX: { land() {} }, SND: { play() {} }, A11Y: null, LOG() {},
    VIDAS: { enCurso: forbidden, ganar: forbidden, perder: forbidden }, PROC: { done: forbidden }, win: forbidden, lose: forbidden,
    CIERRE: { cuenta() { calls.push('abre'); } }, DIA: { begin() { calls.push('diario-comienza'); } },
    HOME: { show() { calls.push('inicio'); } },
    startLevel(n, quiet, level, mode) {
      let next = 0;
      const product = t => t ? { t, id: next++, w: false } : null;
      context.G = { n, mode, L: level, used: 0, elapsedMs:0, m: 0, g: 0, goal: null, score: 0, pen: 0, hist: [], lock: new Set(), over: false,
        sh: level.shelves.map(x => ({ f: x.f.map(product), b: x.b.map(row => row.map(product)), k: x.k })) };
    },
    save() { saves.push(plain(context.P)); },
    modal(html) {
      const modal = nodes.get('#modal'); modal.classList.remove('off'); modal.innerHTML = html;
      for (const key of ['#tutNext', '#tutSkip']) {
        nodes.delete(key);
        if (html.includes(`id="${key.slice(1)}"`)) nodes.set(key, domNode());
      }
    },
  });
  const entry = section(board, '  if (!quiet) return showTapa();', '\nfunction buildTimeBar()');
  vm.runInContext(read('clock.js')+'\n'+read('tutorial-content.js'), context);
  vm.runInContext(section(ui, 'const TUT =', '\nif (TEST)') + '\nglobalThis.tut = TUT;\n'
    + section(effects, 'function compact()', 'function starsFor()')
    + section(board, 'const isTrio =', 'async function resolveShelf(')
    + section(board, 'function showTapa()', 'function cancelPendingGeneration()')
    + '\nfunction enter(L, mode, quiet) {\n' + entry, context);
  return {
    context, $, calls, saves, hasHand: () => hand,
    guide: () => [...intervals.values()].forEach(fn => fn()),
    finishMotion: async () => {
      for (let i = 0; i < 6; i++) await Promise.resolve();
      for (const fn of timeouts.values()) fn();
      timeouts.clear();
    },
    beginLevel(mode, level, quiet = false) {
      context.G = { mode, L: level, over: false }; context.enter(level, mode, quiet);
    },
  };
}

test('Aventura confirma una tarjeta por paso y el Diario retomado vuelve a la primera pendiente', () => {
  const level = { mechs: ['persiana', 'envuelto', 'persiana', 'inventada'] };
  const av = harness();
  av.beginLevel('av', level);
  assert.match(av.$('#modal').innerHTML, /<h1>Persiana<\/h1>/);
  assert.deepEqual(av.saves, []);
  assert.deepEqual(plain(av.context.P.vistas), {});

  const first = av.$('#tutNext').onclick;
  first(); first();
  assert.match(av.$('#modal').innerHTML, /<h1>Paquete envuelto<\/h1>/);
  assert.deepEqual(av.saves.map(p => p.vistas), [{ persiana: true }]);
  assert.deepEqual(av.calls, []);

  const day = harness(av.saves[0]);
  day.beginLevel('dia', level, true);
  assert.match(day.$('#modal').innerHTML, /<h1>Paquete envuelto<\/h1>/);
  assert.match(day.$('#modal').innerHTML, />Listo</);
  assert.deepEqual(day.saves, []);
  const last = day.$('#tutNext').onclick;
  last(); last();
  assert.deepEqual(day.saves.map(p => p.vistas), [{ persiana: true, envuelto: true }]);
  assert.deepEqual(day.calls, ['abre'], 'Al retomar no se inicia otro Diario');

  const reopened = harness(day.saves[0]);
  reopened.beginLevel('av', level);
  assert.deepEqual(reopened.calls, ['abre']);
  assert.ok(reopened.$('#modal').classList.contains('off'));
  assert.equal(reopened.saves.length, 0);
});

test('salir antes de confirmar deja la tarjeta pendiente y desactiva su botón aunque G sea el mismo', () => {
  const h = harness();
  h.beginLevel('av', { mech: 'rotativa' });
  assert.match(h.$('#modal').innerHTML, /<h1>Rotativa<\/h1>/);
  const read = h.$('#tutNext').onclick;
  h.$('#game').classList.add('off');
  read();
  assert.deepEqual(h.saves, []);
  assert.deepEqual(h.calls, []);
  h.$('#game').classList.remove('off');
  h.beginLevel('dia', { mech: 'rotativa' });
  read();
  assert.deepEqual(h.saves, []);
  h.$('#tutNext').onclick();
  assert.deepEqual(h.saves.map(p => p.vistas), [{ rotativa: true }]);
  assert.deepEqual(h.calls, ['diario-comienza', 'abre']);
});

test('Aventura presenta la fila de atrás una sola vez cuando aparece, sin depender del número de nivel', () => {
  const h = harness({ tut: true, vistas: {} });
  const front = { f: ['mate', null, null], b: [], k: 0 };
  h.beginLevel('av', { n: 2, shelves: [front] });
  assert.deepEqual(h.calls, ['abre']);
  const layered = { n: 6, shelves: [{ ...front, b: [['chupetin', null, null]] }] };
  h.beginLevel('av', layered);
  assert.match(h.$('#modal').innerHTML, /Productos de atrás.*<\/h1>/);
  assert.match(h.$('#modal').innerHTML, /oscuros están atrás.*Vaciá el frente del estante.*más de una fila/);
  assert.doesNotMatch(h.$('#modal').innerHTML, /chupetin/);
  assert.deepEqual(h.saves, []);
  const oldButton = h.$('#tutNext').onclick;
  h.beginLevel('av', layered);
  oldButton();
  assert.deepEqual(h.saves, [], 'un diálogo reemplazado no marca la explicación como vista');
  const ok = h.$('#tutNext').onclick;
  ok(); ok();
  assert.deepEqual(h.calls, ['abre', 'abre']);
  assert.deepEqual(h.saves.map(p => p.vistas), [{ atras: true }]);
  const recovered = harness(h.saves[0]);
  recovered.beginLevel('av', { n: 7, shelves: [{ ...front, b: [['alfajor'], ['mate']] }] });
  assert.deepEqual(recovered.calls, ['abre'], 'la segunda fila escondida sigue la misma regla');
  assert.deepEqual(recovered.saves, []);
});

test('sólo un pliego con fila posterior estrena la explicación del reverso', () => {
  const h = harness({ tut: true, vistas: { rotativa: true, atras: true } });
  const shelf = { f: ['mate', null, null], b: [['sifon', 'sifon', null]], k: 0 };
  const belt = { ...shelf, belt: true };
  h.beginLevel('av', { belt: 1, shelves: [shelf, { ...belt, b: [] }] });
  assert.deepEqual(h.calls, ['abre']);
  h.beginLevel('av', { belt: 1, shelves: [shelf, belt] });
  assert.match(h.$('#modal').innerHTML, /En la rotativa/);
  assert.match(h.$('#modal').innerHTML, /Vaciá el frente del pliego/);
  assert.match(h.$('#modal').innerHTML, />Listo</);
  h.$('#tutNext').onclick();
  h.beginLevel('av', { belt: 1, shelves: [shelf, belt] });
  assert.equal(h.saves.length, 1);
  assert.equal(h.saves[0].vistas.reverso, true);
  assert.deepEqual(h.calls, ['abre', 'abre', 'abre']);
});

test('la tarjeta de Caramelo reúne la regla y el vuelto en Aventura sin cambiar el Diario', () => {
  const level = { n: 51, shelves: [{ f: ['caramelo', 'mate', null], b: [], k: 0 }] };
  const day = harness();
  day.beginLevel('dia', level);
  assert.match(day.$('#modal').innerHTML, /<h1>Caramelo<\/h1>/);
  assert.doesNotMatch(day.$('#modal').innerHTML, /vuelto/);
  day.$('#tutNext').onclick();
  day.beginLevel('dia', { shelves: [{ f: ['mate'], b: [['sifon']] }] });
  assert.deepEqual(day.saves.map(p => p.vistas), [{ caramelo: true }]);
  assert.deepEqual(day.calls, ['diario-comienza', 'abre', 'diario-comienza', 'abre']);
  for (const h of [harness(day.saves[0]), harness()]) {
    h.beginLevel('av', level);
    assert.match(h.$('#modal').innerHTML, /El caramelo no se mueve.*caramelos de vuelto/);
    assert.match(h.$('#modal').innerHTML, />Listo</);
    h.$('#tutNext').onclick();
    assert.deepEqual(h.saves.map(p => p.vistas), [{ caramelo: true, vuelto: true }]);
    h.beginLevel('av', level);
    assert.deepEqual(h.calls, ['abre', 'abre']);
  }
});

test('más de 40 jugadas reversibles mantienen la práctica, su ayuda y el botón Saltar', async () => {
  const h = harness(), c = h.context;
  c.tut.run(() => { c.G = { mode: 'av', n: 1, used: 0 }; h.calls.push('continúa'); }, false);
  c.tut.start();
  const original = plain(c.compact());
  const skip = h.$('.bottom').children[0];
  assert.equal(skip.textContent, 'Saltar');
  h.guide(); assert.equal(h.hasHand(), true);

  for (let i = 0; i < 60; i++) {
    const mv = movesBackAndForth[i % 2];
    assert.equal(c.doMove(...mv, 'tap'), true);
    await h.finishMotion();
    assert.equal(c.G.used, i + 1);
    assert.equal(c.G.m, 0);
    if (i % 2 === 1) assert.deepEqual(plain(c.compact()), original);
  }

  assert.equal(c.G.L.seconds, 0);
  assert.equal(c.G.elapsedMs, 0);
  assert.equal(c.G.score, 0);
  assert.equal(c.G.over, false);
  h.guide(); c.checkEnd(); h.guide();
  const notice = h.$('#game>.tips').children[0].querySelector('p').textContent;
  assert.match(notice, /Juntá 3 productos iguales/);
  assert.equal(h.$('#game>.tips').children.length, 1);
  assert.equal(h.hasHand(), true);
  assert.equal(h.$('#modal').classList.contains('off'), true);
  assert.deepEqual(h.saves, []);

  skip.onclick(); skip.onclick();
  assert.equal(h.saves.length, 1);
  assert.equal(h.saves[0].tut, true);
  assert.deepEqual(h.calls, ['continúa']);
  assert.deepEqual(c.G, { mode: 'av', n: 1, used: 0 });
});

test('resolver el tablero de práctica tras muchas jugadas presenta el reloj una sola vez', () => {
  const h = harness(), c = h.context;
  c.tut.run(() => h.calls.push('continúa'), false); c.tut.start();
  c.G.used = 100;
  for (const shelf of c.G.sh) { shelf.f = [null, null, null]; shelf.b = []; }
  c.checkEnd();
  assert.match(h.$('#modal').innerHTML, /<h1>Tiempo restante<\/h1>/);
  assert.match(h.$('#modal').innerHTML, />Listo/);
  assert.doesNotMatch(h.$('#modal').innerHTML, /No quedan movimientos/);
  h.$('#tutNext').onclick();
  assert.deepEqual(h.calls, ['continúa']);
});
