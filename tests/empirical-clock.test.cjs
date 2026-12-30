'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const K=require('../src/engine.js'),C=require('./fixtures/nivel-chico.cjs');
const {bands,routeProfile,sampleClock,briskGoals,briskSeconds,briskSlack,estimateClock,evaluateBoard}=require('../src/generator.js');
const {fit}=require('../scripts/fit-timing.cjs');
const {check}=require('../scripts/clock-sensitivity.cjs');

test('la tabla de tiempos contiene las 16 combinaciones y no descarta las pausas largas',()=>{
 assert.equal(bands.length,16); assert.equal(bands.flat().length,868);
 assert.ok(bands.every(b=>b.length>=16 && b.every((x,i)=>x>0 && (!i||x>=b[i-1]))));
 assert.ok(Math.max(...bands.flat())>20000);
});
test('las distribuciones redondeadas reproducen las sesiones históricas si están en el espacio de trabajo',t=>{
 if(!fs.existsSync(path.join(__dirname,'../../pruebas/2026-11-24T15-04-47.jsonl')))return t.skip('Sin las sesiones fuente');
 const {report,tables}=fit();
 assert.deepEqual(tables,bands);
 assert.equal(report.raw.n,868);assert.equal(report.allPaired.gesture.n,867);
 assert.equal(report.validation.withReuse.attempts,31);
 assert.equal(report.filtered.n+report.over20,report.raw.n);
 assert(report.active.mean>report.filtered.mean && report.active.mean<report.raw.mean);
 assert(report.validation.withReuse.attemptMAE<report.validation.published.attemptMAE);
 assert(report.transfer[1].newModel>report.transfer[1].old);
});
test('la primera acción también lleva tiempo y se cuenta únicamente la parte necesaria de la animación',()=>{
 const profile=routeProfile(K,C.get(1),C.solution(1));
 assert.equal(profile.steps.length,2);assert.equal(profile.steps[0].kind,2);
 const empty={...profile,steps:[]};
 assert.equal(sampleClock(empty,83,0),0);
 const lock={...profile,steps:[{...profile.steps[1],lock:720}]};
 for(let i=0;i<150;i++) {
  const dt=sampleClock({...profile,steps:[profile.steps[1]]},i*53807,0);
  assert.equal(sampleClock(lock,i*53807,0),Math.max(.72,dt));
 }
});
test('los umbrales cubren las metas por tablero y el reloj es reproducible',()=>{
 for(const n of [1,11,20,31,47,69,71,79,80]){
  const L=C.get(n),s={cols:L.cols,rows:L.rows,sh:L.shelves,m:0,g:0,goal:L.goal};
  const runs=evaluateBoard(K,s,L.wrap,L.seed,18).successes;
  const clock=estimateClock(K,L,runs,L.seed);
  assert.deepEqual(clock,estimateClock(K,L,runs,L.seed));
  assert.equal(clock.samples,runs.length*36);
  assert(L.seconds>=briskSeconds(clock,briskSlack(n)) && L.seconds<=clock.seconds);
  const goals=briskGoals(clock,L.seconds);
  assert.deepEqual(L.rewardClock,goals);assert(goals.s3>=clock.quick && goals.s3>=clock.quickReference && goals.s3<goals.s2 && goals.s2<L.seconds);
 }
});
test('los recorridos sin solución y los que pierden por tiempo son grupos distintos',()=>{
 const r=check(C.get(47),215,12);
 assert.equal(r.found+r.unresolved,12); assert.equal(r.observed.onTime+r.observed.late,r.found*36);
 assert.equal(r.old.onTime+r.old.late,r.found*36);
});
test('el nivel 12 toma como medida la partida real de 68 segundos: tres estrellas con algo de aire',()=>{
 const {rewardClock:g,seconds}=C.get(12);
 assert.ok(68*1.3<=g.s3 && g.s3<=68*1.6);
 assert.ok(2*68<seconds && seconds<3*68);
});
test('el reloj se ajusta más a medida que avanza la campaña',()=>{
 for(let n=2;n<=80;n++) assert.ok(briskSlack(n)<briskSlack(n-1));
});
