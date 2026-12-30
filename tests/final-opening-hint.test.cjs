'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../src/effects.js'), 'utf8');
const from = source.indexOf('  ARTE.listo ='), to = source.indexOf('  ARTE.ganar =', from);
assert.ok(from >= 0 && to > from);
function harness() {
  const it = { id: 1, t: 'mate', w: false }, game = { off: false, inert: false }, dialog = { off: true };
  game.classList = { contains: () => game.off }; dialog.classList = { contains: () => dialog.off };
  const el = { it, isConnected: true, layer: 0, shelf: 0, slot: '0', classList: {} }, els = new Map([[it.id, el]]), timers = [];
  const G = { n: 1, mode: 'av', used: 0, over: false, cuenta: false, resumeReplay: false, geo: {}, lock: new Set(), sh: [{ f: [it, null, null] }, { f: [null, null, null] }] };
  let searches = 0, shown = 0;
  const c = vm.createContext({ ARTE: {}, G, els, document: { hidden: false }, AD: { on: false },
    $: selector => selector === '#game' ? game : selector === '#modal' ? dialog : null,
    setTimeout: fn => timers.push(fn), findHint: () => { searches++; return [0, 0, 1, 0]; }, showMove: () => { shown++; } });
  vm.runInContext(source.slice(from, to), c);
  return { c, G, game, dialog, el, els, get searches() { return searches; }, get shown() { return shown; },
    fire() { while (timers.length) timers.shift()(); } };
}

test('mano inicial muestra una pista sólo sobre el sprite actual listo y visible', () => {
  const h = harness(); h.c.ARTE.listo(); h.fire(); assert.equal(h.searches, 1); assert.equal(h.shown, 1); assert.equal(h.G.used, 0);
});

test('un temporizador anterior no busca ni dibuja pistas tras Inicio, Configuración o restauración', () => {
  for (const change of [h => { h.game.off = true; }, h => { h.dialog.off = false; h.game.inert = true; }, h => { h.c.G = { ...h.G }; }]) {
    const h = harness(); h.c.ARTE.listo(); change(h); assert.doesNotThrow(() => h.fire());
    assert.equal(h.searches, 0); assert.equal(h.shown, 0);
  }
});

test('replay, cierre, cuenta, bloqueo, fondo o geometría ausente invalidan la mano pendiente', () => {
  for (const change of [h => { h.G.resumeReplay = true; }, h => { h.G.over = true; }, h => { h.G.resultHandled = 'win'; },
    h => { h.G.cuenta = true; }, h => h.G.lock.add(0), h => { h.c.document.hidden = true; }, h => { h.G.geo = null; },
    h => { h.G.used = 1; }, h => { h.c.AD.on = true; }]) {
    const h = harness(); h.c.ARTE.listo(); change(h); h.fire(); assert.equal(h.searches, 0); assert.equal(h.shown, 0);
  }
});

test('sprite ausente, vendido, trasero u obsoleto no llega a showMove', () => {
  for (const change of [h => h.els.clear(), h => { h.el.isConnected = false; }, h => { h.el.it = { ...h.el.it }; },
    h => { h.el.layer = 1; }, h => { h.el.shelf = 1; }, h => { h.el.slot = '2'; }, h => { h.G.sh[0].f[0] = null; }]) {
    const h = harness(); h.c.ARTE.listo(); change(h); assert.doesNotThrow(() => h.fire());
    assert.equal(h.searches, 1); assert.equal(h.shown, 0);
  }
});
