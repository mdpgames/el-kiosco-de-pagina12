'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../src/flow.js'), 'utf8');
const code = source.slice(source.indexOf('const BOARD_RESIZE ='), source.indexOf('/* ---------- modo prueba:', source.indexOf('const BOARD_RESIZE =')));

function harness({ observer = true } = {}) {
  const board = { clientWidth: 342, clientHeight: 500 }, frames = new Map(), calls = [];
  let notify, serial = 0, off = false, afterRender = () => {};
  const c = vm.createContext({ G: { n: 1, geo: {}, used: 0, hints: 3, undos: 3, hist: [], sh: [{ f: ['mate', null, null], b: [] }] },
    document: { hidden: false }, $: key => key === '#board' ? board : { classList: { contains: () => off } },
    requestAnimationFrame(fn) { frames.set(++serial, fn); return serial; },
    layout() { calls.push(['layout', c.G.n, board.clientWidth, board.clientHeight]); },
    render(instant) { calls.push(['render', instant]); afterRender(); }, CAJA: { place() { calls.push(['box']); } },
    ...(observer ? { ResizeObserver: class { constructor(fn) { notify = fn; } observe(node) { assert.equal(node, board); } } } : {}) });
  vm.runInContext(code + '\nglobalThis.watcher=BOARD_RESIZE;', c);
  return { c, board, calls, frames, fire: () => notify(), hide: value => { off = value; }, afterRender: fn => { afterRender = fn; },
    flush() { const current = [...frames.values()]; frames.clear(); current.forEach(fn => fn()); } };
}

test('el alto que cambia al mostrar HUD vuelve a medir el tablero y se estabiliza sin bucle ni costos', () => {
  const h = harness(), before = JSON.stringify(h.c.G);
  h.afterRender(() => { if (h.board.clientHeight === 500) { h.board.clientHeight = 440; h.fire(); } });
  h.fire(); h.flush(); h.flush();
  assert.deepEqual(h.calls.filter(x => x[0] === 'layout'), [['layout', 1, 342, 500], ['layout', 1, 342, 440]]);
  assert.equal(h.frames.size, 0); assert.equal(JSON.stringify(h.c.G), before);
  h.fire(); h.flush(); assert.equal(h.calls.filter(x => x[0] === 'layout').length, 2);
});

test('varias notificaciones se agrupan y usan la última dimensión disponible', () => {
  const h = harness(); h.fire(); h.board.clientHeight = 450; h.fire(); h.board.clientHeight = 430; h.fire();
  assert.equal(h.frames.size, 1); h.flush();
  assert.deepEqual(h.calls, [['layout', 1, 342, 430], ['render', true], ['box']]);
});

test('un frame pendiente de otro G no redibuja una partida nueva', () => {
  const h = harness(); h.fire(); h.c.G = { ...h.c.G, n: 2 }; h.flush();
  assert.deepEqual(h.calls, []);
  h.fire(); h.flush(); assert.equal(h.calls[0][1], 2);
});

test('una notificación del nuevo G antes del frame reemplaza correctamente al propietario viejo', () => {
  const h = harness(); h.fire(); h.c.G = { ...h.c.G, n: 2 }; h.board.clientHeight = 420; h.fire(); h.flush();
  assert.deepEqual(h.calls[0], ['layout', 2, 342, 420]);
});

test('la vista oculta, el documento en segundo plano y el tablero vacío no provocan render', () => {
  const h = harness(); h.hide(true); h.fire(); assert.equal(h.frames.size, 0);
  h.hide(false); h.c.document.hidden = true; h.fire(); assert.equal(h.frames.size, 0);
  h.c.document.hidden = false; h.board.clientHeight = 0; h.fire(); assert.equal(h.frames.size, 0);
  h.board.clientHeight = 450; h.fire(); h.hide(true); h.flush(); assert.deepEqual(h.calls, []);
});

test('sin ResizeObserver el código mantiene el fallback de resize existente sin lanzar error', () => {
  const h = harness({ observer: false }); assert.equal(h.c.watcher, null); assert.equal(h.frames.size, 0);
});
