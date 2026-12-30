'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {harness,source,part} = require('./board-fixture.cjs');
const boardCode = source('board.js');

function scene(cols, rows, depth, belt = 0) {
  const h = harness({belt: !!belt}), {G,c,nodes,Element} = h;
  const board = nodes.get('board'), label = new Element('div', 'beltlabel');
  c.els.clear();
  G.L = {cols, rows, belt, seconds:150};
  G.nReg = rows * cols;
  G.nb = belt;
  const empty = () => [null,null,null];
  G.sh = Array.from({length:G.nReg + belt}, (_,i) =>
    ({f:empty(), b:Array.from({length:depth},empty), k:0, belt:i >= G.nReg}));
  G.shelfEls = G.sh.map(() => new Element());
  vm.runInContext(part(boardCode,'function medirBoca(', 'function shelfRect('), c);
  vm.runInContext(part(source('hint-runtime.js'),'function viewAt(', 'function verified('), c);
  const resize = (width, height, labelHeight = 0) => {
    board.clientWidth = width;
    board.clientHeight = height;
    label.offsetHeight = labelHeight;
    c.layout();
    return G.geo;
  };
  const put = (i,s) => {
    const it = G.sh[i].f[s] = {id:3*i+s,t:'mate',w:false};
    c.els.set(it.id, Object.assign(new Element(), {it,shelf:i,slot:String(s),layer:0,lx:0}));
    return it;
  };
  return {...h,board,label,resize,put};
}

test('de 2×2 a 3×8 los frentes y las reservas entran completos y cada posición apunta a su estante', () => {
  const sizes = [[282,166],[282,267],[318,330],[344,490],[390,560],[540,485],[836,838]];
  for (const [cols,rows,depth] of [[2,2,0],[2,4,1],[3,3,1],[3,4,1],[3,6,2],[3,5,1],[3,7,2],[3,8,1]]) {
    const {G,c,board,resize} = scene(cols,rows,depth);
    for (const [width,height] of sizes) {
      const g = resize(width,height);
      assert.equal(board.classList.contains('dense'), rows >= 4);
      if (g.dense) assert.ok(g.iw >= 17.5);
      for (let i=0; i<G.nReg; i++) {
        const r = c.shelfRect(i);
        assert.ok(r.x >= -.001 && r.y >= 0 && r.x+r.w <= width+.001 && r.y+r.h <= height);
        for (let s=0; s<3; s++) {
          const p = c.slotXY(i,s,0), x = p.x + g.vw/2, y = p.y + g.ih/2;
          assert.equal(c.shelfAt(x,y),i);
          assert.equal(c.freeSlot(i,x),s);
          assert.ok(p.x >= r.x && p.x + g.vw <= r.x + r.w && p.y+g.ih <= r.y+r.h);
          // Lo de atrás se ve sin pedir más alto.
          for (let layer=1; layer<=depth; layer++) {
            const q = c.slotXY(i,s,layer), top = q.y + g.ih*(1-q.sc);
            // Detrás del frente: apoyado en el fondo del estante, corrido apenas y nunca más alto.
            assert.ok(q.y < p.y && top >= p.y && top >= r.y && q.sc < 1 && q.sc > .7);
            assert.ok(q.x > p.x && q.x - p.x < g.iw*.25);
          }
          assert.ok(p.y >= r.y);
        }
      }
    }
  }
});

test('hasta 20 estantes y 5 pliegos, la rotativa conserva su período y las pistas ven cada par', () => {
  for (const cols of [3,4,5]) {
    const {G,c,nodes,resize} = scene(cols,4,1,5);
    for (const [width,height,label] of [[282,180,0],[318,340,17],[344,460,17],[600,495,17]]) {
      const g = resize(width,height,label);
      assert.equal(g.loop / g.beltSpeed,9);
      assert.ok(parseFloat(nodes.get('beltbar').style.top)+18 <= height);
      if (label) assert.ok(parseFloat(nodes.get('beltlabel').style.top)+label <= height);
      const views = c.views();
      for (let a=G.nReg; a<G.sh.length; a++) for (let b=a+1; b<G.sh.length; b++)
        assert.ok(views.some(v=>v[a].every(Boolean) && v[b].every(Boolean)), width+' px, '+a+' y '+b);
      assert.equal(G.off,0);
    }
  }
});

test('en cinco columnas tocar la madera elige el frente exacto y respeta la persiana', () => {
  const {G,c,put,resize} = scene(5,5,1);
  resize(282,260);
  const r = c.shelfRect(0);
  for (let s=0; s<3; s++) {
    const it = put(0,s), p = c.slotXY(0,s,0), x = p.x + G.geo.vw/2;
    assert.equal(c.denseFrontAt(0,{x,y:r.y+r.h}),it);
    assert.equal(c.denseFrontAt(0,{x,y:r.y-1}),null);
    G.sh[0].k = 1;
    assert.equal(c.denseFrontAt(0,{x,y:r.y+r.h}),null);
    G.sh[0].k = 0;
  }
  assert.equal(c.denseFrontAt(1,{x:c.shelfRect(1).x,y:r.y+r.h}),null);
});

test('un arrastre corto entre casillas contiguas funciona aunque sus centros disten menos de 26 px', () => {
  const {G,c,put,resize,pointer} = scene(5,5,0);
  resize(282,260);
  const it = put(0,2);
  assert.ok(c.slotXY(1,0,0).x-c.slotXY(0,2,0).x < 26);
  pointer('pointerdown',0,2);
  pointer('pointermove',1,0);
  assert.ok(G.shelfEls[1].classList.contains('target'));
  pointer('pointerup',1,0);
  assert.equal(G.sh[1].f[0],it);
  assert.equal(G.used,1);
});

test('dos productos vecinos nunca se tocan, tampoco con lo de atrás', () => {
  const fs = require('node:fs'), path = require('node:path');
  const css = fs.readFileSync(path.join(__dirname,'../src/index.template.html'),'utf8');
  const names = fs.readdirSync(path.join(__dirname,'../sprites')).map(f=>f.replace(/\..+/,'')).filter(t=>t!=='envuelto');
  for (const t of new Set(names)) assert.match(css, new RegExp('\\.it\\[data-t="'+t+'"\\] img\\{width:'), 'Falta medir '+t);
  for (const [width,height] of [[316,400],[356,478],[386,673],[640,747]]) {
    const {G,c,resize} = scene(3,8,1), g = resize(width,height), drawn = .98*g.vw;
    for (let s=0; s<2; s++) {
      const mid = (slot,layer) => c.slotXY(0,slot,layer).x + g.vw/2, back = c.slotXY(0,s,1);
      assert.ok(mid(s+1,0) - mid(s,0) - drawn >= 1.5, width+' px');
      // Lo de atrás queda dentro del ancho de su propio lugar: no tapa el aire entre dos productos.
      assert.ok(mid(s,1) + drawn*back.sc/2 <= mid(s,0) + drawn/2 + .5, width+' px, atrás');
    }
  }
});
