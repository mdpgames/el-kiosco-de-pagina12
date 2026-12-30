'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { harness, source } = require('./board-fixture.cjs');

test('el tablero no añade botones invisibles, teclas de movimiento ni control manual de rotativa', () => {
  const runtime = JSON.parse(source('manifest.json')).runtime;
  assert.ok(runtime.includes('belt.js')); assert.ok(!runtime.includes('keyboard.js'));
  const markup = source('index.template.html').split('<body')[1];
  for (const text of [markup, ...runtime.map(source)])
    assert.doesNotMatch(text, /board-cell|btnBeltStep|id="beltControls"/);
  const h = harness({belt:true});
  assert.equal(h.nodes.get('board').listeners.keydown,undefined);
  assert.ok(h.rows.every(row=>row.children.length===0));
});

test('dos toques aceptan posiciones del DOM y un segundo pointerup no duplica la jugada', () => {
  const h=harness(), el=h.c.els.get(1);
  el.shelf='0'; el.slot='1';
  h.tap(0,1); assert.equal(h.G.sel,el);
  h.tap(2,1); h.pointer('pointerup',2,1);
  assert.equal(h.G.sh[2].f[1],el.it); assert.equal(h.G.sel,null);
  assert.equal(h.G.used,1); assert.equal(h.G.hist.length,1);
  assert.equal(h.events.filter(e=>e.name==='mover').length,1);
});

test('un paquete se selecciona sin revelar el contenido y la persiana no acepta entregas', () => {
  const h=harness(), el=h.c.els.get(0);
  h.tap(0,0); assert.equal(h.G.sel,el);
  assert.equal(h.events.find(e=>e.name==='agarrar').data.tipo,'envuelto');
  h.tap(3,2); assert.equal(h.G.used,0); assert.equal(h.G.sel,el);
  h.tap(0,0); assert.equal(h.G.sel,null); assert.equal(h.G.used,0);
});

test('un segundo dedo, una ventana abierta o un producto reemplazado no ejecutan la jugada', () => {
  const h=harness();
  h.nodes.get('modal').classList.remove('off'); h.tap(0,1); assert.equal(h.G.sel,null);
  h.nodes.get('modal').classList.add('off');
  h.pointer('pointerdown',0,1);
  h.pointer('pointerdown',1,0,{pointerId:2}); h.pointer('pointerup',1,0,{pointerId:2});
  assert.equal(h.G.sel,null); h.pointer('pointerup',0,1); assert.equal(h.G.sel,h.c.els.get(1));
  h.G.sh[0].f[1]={id:90,t:'mate'};
  h.tap(2,1); assert.equal(h.G.used,0); assert.equal(h.G.sel,null);
});

test('una colocación en pausa o con origen obsoleto no modifica tablero, historial ni movimientos', () => {
  for(const state of [{resumeReplay:true},{cuenta:true},{over:true},{}]) {
    const h=harness(); Object.assign(h.G,state);
    const expected=Object.keys(state).length?h.G.sh[0].f[1]:{...h.G.sh[0].f[1]};
    const before=JSON.stringify(h.G.sh);
    assert.equal(h.c.doMove(0,1,2,0,'tap',expected),false);
    assert.equal(h.G.used,0); assert.equal(h.G.hist.length,0); assert.equal(JSON.stringify(h.G.sh),before);
  }
});

test('no se levanta una ficha mientras se reconstruyen jugadas guardadas', () => {
  const h = harness();
  h.G.resumeReplay = true;
  h.tap(0,1);
  assert.equal(h.G.sel, null); assert.equal(h.G.used, 0);
  h.G.resumeReplay = false;
  h.tap(0,1); assert.equal(h.G.sel, h.c.els.get(1));
});

test('una rotativa automática se detiene durante avisos, recuperación o pistas y vuelve al terminar', () => {
  const h=harness({belt:true});
  assert.equal(h.c.BELT.paused(),false);
  for (const key of ['cuenta','resumeReplay','hintPending','hintHold','over']) {
    h.G[key]=true; assert.equal(h.c.BELT.paused(),true); h.G[key]=false;
    assert.equal(h.c.BELT.paused(),false);
  }
  h.nodes.get('modal').classList.remove('off'); assert.equal(h.c.BELT.paused(),true);
  h.nodes.get('modal').classList.add('off'); assert.equal(h.c.BELT.paused(),false);
  h.c.AD.on=true; assert.equal(h.c.BELT.paused(),true);
  assert.equal(h.G.used,0); assert.equal(h.G.off,0);
});
