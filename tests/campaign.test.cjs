'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/campaign.js');
const E = require('../src/engine.js');

function replay(n, stars = false) {
  const level = C.get(n), path = stars ? C.starSolution(n) : C.solution(n);
  const state = {m:0,g:0,goal:level.goal,cols:level.cols,rows:level.rows,sh:level.shelves};
  const regular = level.cols * level.rows;
  const wraps = state.sh.map(() => [false,false,false]);
  for (const [i, layer, slot] of level.wrap) { assert.equal(layer, 0, 'Estos testigos revelan paquetes del frente'); wraps[i][slot] = true; }
  const flags = { beltMoves:0, beltBack:0, wildSales:0, vuelto:0, revealed:0, lockedAccess:0, boxSales:0 };
  const originalSale = E.sale, originalVuelto = E.vuelto;
  E.sale = row => {
    const t = originalSale(row);
    if (t) {
      const i = state.sh.findIndex(x => x.f === row);
      assert.ok(i >= 0);
      assert.ok(!wraps[i].some(Boolean), `Nivel ${n}: la venta no necesita adivinar qué contiene un paquete`);
      if (row.includes(E.WILD)) flags.wildSales++;
      const near = E.near(state, i);
      if (near.some(j => state.sh[j].f.includes(E.BOX))) flags.boxSales++;
      for (const j of near) { flags.revealed += wraps[j].filter(Boolean).length; wraps[j].fill(false); }
    }
    return t;
  };
  E.vuelto = (s, t) => {
    const count = () => s.sh.reduce((sum,x) => sum + x.f.filter(u => u === E.WILD).length + x.b.flat().filter(u => u === E.WILD).length, 0);
    const before = count(), changed = originalVuelto(s,t);
    flags.vuelto += count() - before;
    return changed;
  };
  try {
    path.forEach(([a,sa,b,sb], turn) => {
      const context = `Nivel ${n}, movimiento ${turn+1}`;
      assert.ok(!E.solved(state), `${context}: la ruta termina apenas se cumple el objetivo`);
      assert.notEqual(a,b,context);
      assert.ok(state.sh[a] && state.sh[b],context);
      assert.ok(E.isOpen(state,a) && E.isOpen(state,b), `${context}: persianas abiertas`);
      const t = state.sh[a].f[sa];
      assert.ok(t && t !== E.BOX && t !== E.WILD, `${context}: producto movible`);
      assert.equal(state.sh[b].f[sb],null,`${context}: destino libre`);
      assert.equal(wraps[a][sa],false,`${context}: identidad visible antes de elegir`);
      if (!stars) assert.ok(a < regular || b < regular, `${context}: la pista no exige ver dos pliegos a la vez`);
      if (a >= regular || b >= regular) flags.beltMoves++;
      if (level.shelves[a].k || level.shelves[b].k) flags.lockedAccess++;
      const back = state.sh.slice(regular).reduce((v,x) => v+x.b.length,0);
      E.move(state,a,sa,b,sb);
      flags.beltBack += back - state.sh.slice(regular).reduce((v,x) => v+x.b.length,0);
    });
    assert.ok(E.solved(state), `Nivel ${n}: el testigo cumple la regla real de victoria`);
    assert.equal(path.length,level.par,'el objetivo coincide con la ruta verificada');
    assert.ok(level.seconds >= 40 && level.moves === undefined);
    return { level, state, flags };
  } finally { E.sale = originalSale; E.vuelto = originalVuelto; }
}


for(const n of C.numbers) test('Aventura '+n+' tiene una ruta visible y válida con reloj',()=>{
  const {level}=replay(n);
  assert.ok(level.cols===3 && level.rows+!!level.belt<=8);
  assert.equal(C.meta(n).minimumProven,false);
  assert.equal(level.rulesVersion,'time-v1');
  assert.equal(level.campaignVersion,12);
  assert.deepEqual(C.starSolution(n),C.solution(n));
});
test('el catálogo aumenta el trabajo sin achicar el reloj base',()=>{
  assert.equal(C.numbers.length,80);
  let previous=0, products=0;
  for(const n of C.numbers){
    const L=C.get(n), count=L.shelves.flatMap(x=>[x.f,...x.b].flat()).filter(t=>t&&t!==E.BOX).length;
    assert.ok(count>=products && L.seconds>=previous,'Nivel '+n);
    previous=L.seconds;products=count;
  }
  assert.equal(C.get(1).shelves.length,12);assert.equal(C.get(80).shelves.length,26);
  assert.ok(products>=123);
});
test('las mecánicas se estrenan una cada cinco niveles y nunca antes',()=>{
  ['persiana','envuelto','rotativa','caja','caramelo'].forEach((m,i)=>{
    const n=C.numbers.find(n=>C.get(n).mechs.includes(m));
    assert.equal(n,6+5*i);
  });
});
