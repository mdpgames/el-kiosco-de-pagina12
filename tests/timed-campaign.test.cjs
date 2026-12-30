'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const KE = require('../src/engine.js');
const C = require('../src/campaign.js');
const { procGen, visibleRoute, decisionSeconds, BRISK_PACE, rotationWindow } = require('../src/generator.js');
const { replay, lowerBound } = require('../scripts/timed-audit.cjs');
const { spec } = require('../scripts/timed-campaign.cjs');
const { calendar } = require('../scripts/timed-daily.cjs');
const source = name => fs.readFileSync(path.join(__dirname,'..','src',name),'utf8');

test('la edición 12 y el modo de prueba comparten exactamente los 80 tableros a tiempo', () => {
  const browser = vm.runInNewContext(source('levels.js')+'\n'+source('campaign.js')+'\nCAMPAIGN');
  assert.deepEqual(C.versions,[12]);
  assert.equal(C.rulesVersion,'time-v1');
  assert.equal(C.forVersion(9),null);
  assert.equal(C.forVersion(12).version,12);
  assert.deepEqual(C.numbers,Array.from({length:80},(_,i)=>i+1));
  assert.equal(C.get(0),null);
  assert.equal(C.meta(81),null);
  assert.equal(C.solution('1'),null);
  const one = C.get(1);
  one.shelves[0].f[0] = KE.BOX;
  const route = C.solution(1);
  route[0][0] = 999;
  assert.notEqual(C.get(1).shelves[0].f[0],KE.BOX);
  assert.notEqual(C.solution(1)[0][0],999);
  for (const n of C.numbers) {
    assert.equal(JSON.stringify(C.get(n)),JSON.stringify(browser.get(n)));
    assert.equal(JSON.stringify(C.solution(n)),JSON.stringify(browser.solution(n)));
    assert.equal(C.meta(n).seconds,C.get(n).seconds);
    assert.equal(C.meta(n).objective,C.get(n).tip);
    assert.equal(C.get(n).n,n);
  }
});

test('suben las existencias y el tiempo, se conservan los hitos y siempre hay 3 columnas', () => {
  const order = ['persiana','envuelto','rotativa','caja','caramelo'];
  let goods = 0, seconds = 0;
  for (const n of C.numbers) {
    const L = C.get(n), all = L.shelves.flatMap(x=>[x.f,...x.b]).flat().filter(Boolean);
    const stock = all.filter(x=>x!==KE.BOX).length;
    assert.equal(L.shelves.length,L.rows*L.cols+L.belt);
    assert.ok(L.cols === 3 && L.rows >= 4 && L.rows + !!L.belt <= 8);
    assert.ok(L.shelves.every(x=>x.b.length <= 3));
    assert.equal(stock % 3,0);
    assert.ok(stock >= goods && L.seconds >= seconds);
    // Desde que un obstáculo se presenta, está en todos los niveles que siguen.
    assert.deepEqual(new Set(L.mechs),new Set(order.slice(0,Math.max(0,Math.min(5,Math.floor((n-1)/5))))),'Obstáculos del nivel '+n);
    const flags = [L.shelves.some(x=>x.k), !!L.wrap.length, !!L.belt, all.includes(KE.BOX), all.includes(KE.WILD)];
    assert.deepEqual(new Set(L.mechs),new Set(order.filter((_,i)=>flags[i])));
    assert.ok(!['moves','baseMoves','targetMoves','moves0'].some(key=>key in L));
    assert.equal(L.goal ?? null,null);
    goods = stock;
    seconds = L.seconds;
  }
  assert.equal(C.get(1).shelves.length,12);
  assert.equal(C.get(80).shelves.length,26);
  assert.ok(goods >= 123);
});

test('los estantes con dos filas atrás aparecen y aumentan con los barrios', () => {
  const deep = C.numbers.map(n=>C.get(n).shelves.filter(x=>x.b.length>=2).length);
  assert.ok(deep.slice(0,5).every(x=>x===0));
  assert.ok(deep.slice(20).every(x=>x>=1));
  const areas = Array.from({length:8},(_,i)=>deep.slice(i*10,i*10+10).reduce((a,b)=>a+b));
  assert.ok(areas.every((x,i)=>!i||x>areas[i-1]),areas.join(' '));
});

test('cada ruta gana con información visible y margen para tres estrellas en la cinta', () => {
  for (const n of C.numbers) {
    const L = C.get(n), route = C.solution(n);
    replay(L,route);
    assert.equal(route.length,L.par);
    assert.deepEqual(C.starSolution(n),route);
    const min = lowerBound(L);
    if (min != null) assert.ok(route.length >= min);
    const timer = rotationWindow(L,route,decisionSeconds(L.shelves.length)*BRISK_PACE);
    assert.ok(timer.slowest <= L.rewardClock.s3,'Falta margen en '+n);
  }
});

test('la semilla del nivel denso reproduce tablero, trayecto y aperturas sin cruzar dos pliegos', () => {
  const n=79, L=C.get(n), {q}=spec(n);
  const generated = procGen(KE,{ ...q, seed:L.seed, attempts:1 });
  assert.deepEqual(generated.sh,L.shelves);
  assert.deepEqual(generated.solution,C.solution(n));
  assert.ok(generated.audit.successes.length >= 15);
  assert.ok(generated.audit.openings >= 2 && generated.audit.firstSales >= 2);
  assert.equal(procGen(KE,{...q,rows:8}),null);
  assert.equal(procGen(KE,{...q,cols:4}),null);
});

test('el buscador de pistas funciona aislado, respeta la visibilidad y conserva el tablero', () => {
  const probe = vm.runInNewContext('('+visibleRoute.toString()+')');
  const L = require('./fixtures/nivel-chico.cjs').get(1), s = {sh:L.shelves,cols:2,rows:2,m:0,g:0};
  const before = JSON.stringify(s);
  const visible = s.sh.map(()=>[true,true,true]);
  visible[3].fill(false);
  const run = probe(KE,s,[],81,{visible});
  assert.ok(run && run.path[0][0] !== 3 && run.path[0][2] !== 3);
  replay(L,run.path);
  assert.equal(JSON.stringify(s),before);
  visible.forEach(row=>row.fill(false));
  assert.equal(probe(KE,s,[],81,{visible}),null);
});

test('el Diario reproduce fechas y cubre la espera de los pliegos más desfavorables', async () => {
  const daily = calendar();
  const first = await daily('2026-12-21');
  assert.deepEqual(await daily('2026-12-21'),first);
  for (const date of ['2027-05-29','2027-10-31']) {
    const day = await daily(date);
    assert.equal(day.version,'v5');
    assert.ok(day.atThreeStars && day.openings >= 2 && day.firstSales >= 2);
  }
});
