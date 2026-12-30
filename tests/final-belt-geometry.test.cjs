'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm=require('node:vm');
const {harness,source,part}=require('./board-fixture.cjs');
const board=source('board.js');
function geometry(width) {
  const h = harness({ belt: true }); h.nodes.get('board').clientWidth = width; h.nodes.get('board').clientHeight = 560;
  new h.Element('div', 'beltlabel'); h.nodes.get('board').children = [];
  // Tres columnas, tres filas y cinco pliegos. Los productos no intervienen en layout.
  h.G.L = { cols: 3, rows: 3, par: 19, seconds: 120 }; h.G.nReg = 9; h.G.nb = 5; h.G.off = 0;
  h.G.sh = Array.from({ length: 14 }, (_, i) => ({ f: [null, null, null], b: i === 0 ? [[null, null, null]] : [], k: 0, belt: i >= 9 }));
  h.G.shelfEls = h.G.sh.map(() => { const row = new h.Element(); h.nodes.get('board').appendChild(row); return row; });
  vm.runInContext(board.slice(board.indexOf('function medirBoca('), board.indexOf('function shelfRect(')), h.c);
  vm.runInContext(part(source('hint-runtime.js'), 'function viewAt(', 'function verified('), h.c);
  h.c.layout();
  return h;
}

test('la pista de rotativa puede mostrar 13/0 y 10/2 a 344 px sin achicar productos ni gastar', () => {
  const h = geometry(344), initial = JSON.stringify(h.G.sh), size = h.G.geo.iw;
  assert.ok(Math.abs(h.G.geo.shelfW - 332 / 3) < .000001); assert.ok(Math.abs(size - h.G.geo.shelfW * .985 / 3) < .000001);
  assert.equal(h.G.geo.gx, 3); assert.ok(Math.abs(h.G.geo.sp - (h.G.geo.shelfW + 3)) < .000001);
  let found = false;
  for (let step = 0; step <= h.G.nb; step++) {
    if (h.c.frontSlotOnBoard(13,0) && h.c.frontSlotOnBoard(10,2) && h.c.cartVisible(13) && h.c.cartVisible(10)) { found = true; break; }
    assert.equal(h.c.BELT.step(), true);
  }
  assert.equal(found, true); assert.equal(h.G.geo.iw, size); assert.equal(h.G.used, 0); assert.equal(h.G.hist.length, 0); assert.equal(JSON.stringify(h.G.sh), initial);
});

test('las vistas de pistas de cinco pliegos cubren todos los pares en 320, 344 y 390 px sin mover la rotativa', () => {
  for (const width of [320, 344, 390]) {
    const h = geometry(width), frames = h.c.views();
    assert.equal(h.G.off,0); assert.equal(h.G.used,0);
    for (let a = 9; a < 14; a++) for (let b = a + 1; b < 14; b++) for (let sa = 0; sa < 3; sa++) for (let sb = 0; sb < 3; sb++)
      assert.ok(frames.some(frame => frame[a][sa] && frame[b][sb]), `${width}px: ${a}/${sa} y ${b}/${sb}`);
  }
});

test('Rotativa deja aire bajo la cinta y conserva espacio para el rótulo en un tablero bajo', () => {
  const h = geometry(344), label = h.nodes.get('beltlabel');
  const panel = h.nodes.get('board'); panel.clientHeight = 300;
  label.offsetHeight = 22; h.c.layout();
  const end = parseFloat(h.nodes.get('beltbar').style.top) + 18;
  assert.ok(parseFloat(label.style.top) - end >= 6);
  assert.ok(parseFloat(label.style.top) + label.offsetHeight <= panel.clientHeight);
  const shelfH = h.G.geo.shelfH;
  label.offsetHeight = 0; h.c.layout(); assert.ok(h.G.geo.shelfH > shelfH);
});

test('la cinta automática avanza un pliego cada 1,8 s y mantiene actualizado el destino bajo el dedo', () => {
  for (const width of [320, 390, 800]) {
    const h = geometry(width), { c, G } = h;
    c.Z = 1;
    c.requestAnimationFrame = () => 1;
    vm.runInContext(board.slice(board.indexOf('let lastT ='), board.indexOf('function backgroundWork()')), c);
    G.sel = { shelf: 0, it: { id: 1 } };
    c.point = { x:width / 2, y:G.geo.beltY + G.geo.shelfH / 2 };
    vm.runInContext('drag = { moved:true, owner:G, point }', c);
    const marked = () => G.shelfEls.findIndex(el => el.classList.contains('target'));
    c.tick(0); const first = marked(); assert.ok(first >= G.nReg);
    for (let t = 50; t <= 1800; t += 50) c.tick(t);
    assert.ok(Math.abs(G.off - G.geo.loop / 5) < .001);
    assert.ok(marked() >= G.nReg); assert.notEqual(marked(), first);
    assert.equal(G.used, 0);
  }
});

test('con el 3D activo la rotativa lleva la cuenta sin tocar el HTML, y lo pone al día cuando se lo piden', () => {
  const h = geometry(344), { c, G } = h;
  c.requestAnimationFrame = () => 1;
  c.document.documentElement = new h.Element(); c.document.documentElement.classList.add('g3d'); c.document.activeElement = null;
  h.Element.prototype.contains = () => false;
  vm.runInContext(board.slice(board.indexOf('let lastT ='), board.indexOf('function backgroundWork()')), c);
  const it = G.sh[11].f[0] = { id: 70, t: 'mate' };
  const sprite = Object.assign(new h.Element(), { it, onbelt: true, shelf: 11, slot: '0', layer: 0 });
  c.els.set(it.id, sprite);
  c.tick(0); const x = sprite.lx, fila = G.shelfEls[11];
  for (let t = 50; t <= 500; t += 50) c.tick(t);
  assert.ok(sprite.lx > x); assert.ok(fila.corrida != null);
  assert.equal(sprite.style.transform, undefined); assert.ok(!fila.style.transform);
  c.cintaAlDia();
  assert.equal(sprite.style.transform, `translate(${sprite.lx}px,${sprite.ly}px)`);
  assert.equal(fila.style.transform, `translateX(${fila.corrida}px)`);
  // El estante marcado como destino lleva una señal en HTML: ése sí se mueve en cada cuadro.
  fila.dataset.hueco = '1'; c.tick(550);
  assert.equal(fila.style.transform, `translateX(${fila.corrida}px)`);
});

test('en dos toques la selección viaja con el pliego y no queda una ficha invisible seleccionada', () => {
  const h = geometry(344), { c, G } = h;
  c.requestAnimationFrame = () => 1;
  vm.runInContext(board.slice(board.indexOf('let lastT ='), board.indexOf('function backgroundWork()')), c);
  const it = G.sh[11].f[0] = { id: 70, t: 'mate' };
  const sprite = Object.assign(new h.Element(), { it, onbelt: true, shelf: 11, slot: '0', layer: 0 });
  sprite.style.setProperty = () => {};
  c.els.set(it.id, sprite);
  assert.equal(c.selectProduct(sprite, 'toque'), true);
  c.tick(0); const x = sprite.lx;
  for (let t = 50; t <= 1000; t += 50) c.tick(t);
  assert.equal(G.sel, sprite); assert.ok(sprite.lx > x);
  for (let t = 1050; t <= 8000; t += 50) c.tick(t);
  assert.equal(G.sel, null); assert.equal(G.used, 0); assert.equal(G.sh[11].f[0], it);
});

test('un pliego casi fuera del área visible no ofrece huecos ni destinos a la pista', () => {
  const h = harness({belt:true}), {G,c} = h;
  G.off = 170;
  Object.assign(G.geo, { W:344, sp:172, loop:688, shelfW:166, pad:1.245, iw:54.5 });
  vm.runInContext(part(source('hint-runtime.js'), 'function viewAt(', 'function verified('), c);
  assert.equal(c.shelfRect(5).x,342);
  assert.equal(c.cartVisible(5),false);
  assert.equal(c.freeSlot(5),-1);
  const visible = c.viewAt(G.off);
  assert.deepEqual(Array.from(visible[5]),[false,false,false]);
  assert.deepEqual(Array.from(visible[4]),[false,true,true]);
});

test('un primer cuadro anterior al inicio de la rotativa conserva un desplazamiento válido para reanudar', () => {
  const { c, G } = geometry(344);
  c.requestAnimationFrame = () => 1;
  c.performance = { now: () => 120 };
  vm.runInContext(board.slice(board.indexOf('let lastT ='), board.indexOf('function backgroundWork()')), c);
  c.syncBeltFrame();
  c.tick(114);
  assert.equal(G.off, 0);
  c.tick(134);
  assert.ok(Math.abs(G.off - .014 * G.geo.beltSpeed) < .00001);
});
