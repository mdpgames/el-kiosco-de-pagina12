'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {verify} = require('../scripts/shortest.cjs');
const KE = require('../src/engine.js');
const campaign = require('../src/campaign.js');

const levelOf = (...rows) => ({cols:rows.length,rows:1,shelves:rows.map(([f,...b])=>({f,b,k:0}))});
const initial = level => KE.clone({m:0,cols:level.cols,rows:level.rows,sh:level.shelves});

// Oráculo para los tableros más chicos. BFS sin cota inferior ni permutación
// de estantes. Se enumeran incluso las casillas equivalentes de un frente.
function bfs(start) {
  const queue = [[start,0]], seen = new Set([KE.key(start)]);
  for (let i=0; i<queue.length; i++) {
    const [s,d] = queue[i];
    if (KE.solved(s)) return d;
    s.sh.forEach((x,a)=>x.f.forEach((t,sa)=>{
      if (!t) return;
      s.sh.forEach((y,b)=>y.f.forEach((u,sb)=>{
        if (a===b || u!==null) return;
        const next=KE.move(KE.clone(s),a,sa,b,sb), k=KE.key(next);
        if (seen.has(k)) return;
        seen.add(k);
        queue.push([next,d+1]);
      }));
    }));
  }
  return Infinity;
}

test('la búsqueda certifica los tres primeros niveles y el motor acepta cada testigo',()=>{
  for (let n=1;n<=3;n++) {
    const level=campaign.get(n), before=JSON.stringify(level);
    const r=verify(level,{maxMs:10000});
    assert.equal(r.estado,'certificado','nivel '+n);
    assert.equal(r.minimo,r.ruta.length);
    assert.ok(r.cotaInferior<=r.minimo && r.minimo<=campaign.solution(n).length);
    const s=initial(level);
    for (const [a,sa,b,sb] of r.ruta) {
      assert.ok(!KE.solved(s) && a!==b && s.sh[a].f[sa] && s.sh[b].f[sb]===null);
      KE.move(s,a,sa,b,sb);
    }
    assert.ok(KE.solved(s));
    assert.ok(r.aperturasOptimas>=1 && r.aperturasConMargen<=r.aperturasLegales);
    assert.equal(r.aperturasConMargen,r.aperturasOptimas+r.aperturasUnaExtra);
    assert.equal(JSON.stringify(level),before);
  }
});

test('la búsqueda en anchura obtiene los mismos mínimos y clasifica cada apertura',()=>{
  const empty=[null,null,null], one=['mate',null,null], pair=['mate','mate',null];
  const blocked=levelOf([pair,one],[empty]), hidden=levelOf([one,pair],[empty]);
  assert.equal(verify(blocked).minimo,3);
  assert.equal(verify(hidden).minimo,2);
  // Tableros chicos: el oráculo recorre cada estado, y uno de 12 estantes tiene millones.
  const _=null, plain=levelOf([['mate','mate',_]],[[_,'alfajor','alfajor']],[[_,_,'mate']],[['alfajor',_,_]]);
  const back=levelOf([['mate','mate',_],['sifon',_,'sifon']],[[_,'alfajor','alfajor']],[['mate',_,'sifon']],[[_,'alfajor',_]]);
  for (const level of [plain,back,blocked,hidden]) {
    const r=verify(level), s=initial(level);
    assert.equal(r.minimo,bfs(s));
    const first = new Map();
    s.sh.forEach((x,a)=>x.f.forEach((t,sa)=>{
      if (!t) return;
      s.sh.forEach((y,b)=>{
        const sb=y.f.indexOf(null);
        if (a===b || sb<0) return;
        const delta=1+bfs(KE.move(KE.clone(s),a,sa,b,sb))-r.minimo;
        first.set([a,t,b].join(','),delta<=1?delta:null);
      });
    }));
    const actual=new Map(r.aperturas.map(a=>[[a.origen,a.producto,a.destino].join(','),a.extra]));
    assert.deepEqual(actual,first);
    assert.equal(actual.size,r.aperturasLegales);
  }
});

test('copias y huecos idénticos no multiplican las aperturas, pero dos estantes distintos sí',()=>{
  const empty=[null,null,null];
  const r=verify(levelOf([['mate','mate',null]],[[null,'mate',null]],[empty],[empty]));
  assert.equal(r.minimo,1);
  assert.equal(r.aperturasLegales,6);
  assert.equal(r.aperturasOptimas,1);
  assert.equal(r.aperturasUnaExtra,3);
  assert.equal(r.aperturasConMargen,4);
});

test('un tablero lleno sin ventas ni huecos es imposible aunque los productos sumen tríos',()=>{
  const full=levelOf([['mate','mate','alfajor']],[['mate','alfajor','alfajor']]);
  assert.equal(bfs(initial(full)),Infinity);
  assert.equal(verify(full).estado,'imposible');
  assert.equal(verify(full).aperturasLegales,0);
});

test('una búsqueda cortada o una mecánica ajena a Boedo queda sin certificar',()=>{
  const level=campaign.get(1);
  for (const limit of [{maxMs:0},{maxDepth:1},{maxStates:0},{maxStates:2}])
    assert.equal(verify(level,limit).estado,'sin certificar');
  for (const change of [{wrap:[[0,0,1]]},{belt:1},{goal:{t:'mate',n:1}}])
    assert.equal(verify({...level,...change}).estado,'sin certificar');
});
