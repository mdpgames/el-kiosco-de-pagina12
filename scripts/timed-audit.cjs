'use strict';
const assert = require('node:assert/strict');
const KE = require('../src/engine.js');
const { decisionSeconds, visibleRoute, rotationWindow: rotation, routeProfile, sampleClock, BRISK_PACE } = require('../src/generator.js');
// Se controla con el mismo ritmo que fija el reloj ajustado.
const paceOf = shelves => decisionSeconds(shelves) * BRISK_PACE;
const repeats = 24, probeLimit = 9;
const round = x => +x.toFixed(2);
const initial = level => KE.clone({m:0,g:0,cols:level.cols,rows:level.rows,sh:level.shelves,goal:level.goal});
function mask(level) {
  const result = level.shelves.map(() => [false,false,false]);
  for (const [i, layer, j] of level.wrap) {
    assert.equal(layer,0);
    assert.ok(level.shelves[i].f[j]);
    result[i][j] = true;
  }
  return result;
}

// Sin caramelos una venta puede conservar como mucho dos piezas en la misma
// fila original. Dejar dos inmóviles exige un par inicial y consume ese par.
// También vale con reservas: dos filas de un estante no se juntan solas.
function lowerBound(level) {
  if (level.mechs.includes('caramelo')) return null;
  const totals = new Map(), doubles = new Map();
  for (const shelf of level.shelves) for (const row of [shelf.f,...shelf.b]) {
    const seen = new Set();
    for (const t of row) {
      if (!t || t === KE.BOX || (level.goal && t !== level.goal.t)) continue;
      if (seen.has(t)) doubles.set(t,(doubles.get(t)||0) + 1);
      totals.set(t,(totals.get(t)||0) + 1);
      seen.add(t);
    }
  }
  let bound = 0;
  for (const [type,count] of totals) {
    const needed = level.goal?.n || count / 3;
    bound += 2 * needed - Math.min(needed,doubles.get(type)||0);
  }
  return bound;
}

function replay(level, route, checkpoints = false) {
  const s = initial(level), wrapped = mask(level), regular = level.cols * level.rows;
  const phases = new Set([.25,.5,.75].map(f => Math.floor(route.length * f)));
  const probes = [];
  let manualTarget = -1;
  s.onSale = i => {
    // El vuelto de un caramelo puede cerrar un trío en otro estante.
    // resolveShelf abre esos paquetes automáticamente antes de vender.
    if(wrapped[i].some(Boolean)) {
      assert.notEqual(i,manualTarget,'No se permite adivinar un paquete en '+level.n);
      assert.ok(s.sh[i].f.includes(KE.WILD),'Venta automática sin caramelo en '+level.n);
    }
    for (const j of KE.near(s,i)) wrapped[j].fill(false);
  };
  for (let step=0;step<route.length;step++) {
    const mv = route[step], [a,k,b,slot,t] = mv;
    assert.ok(!KE.solved(s) && a !== b && ![null,undefined,KE.WILD,KE.BOX].includes(t));
    assert.ok(KE.isOpen(s,a) && KE.isOpen(s,b));
    assert.ok(a < regular || b < regular);
    assert.equal(s.sh[a].f[k],t);
    assert.equal(s.sh[b].f[slot],null);
    assert.equal(wrapped[a][k],false);
    manualTarget=b;
    assert.ok(!wrapped[b].some(Boolean));
    const everyStep = checkpoints === 'all';
    if (checkpoints && (everyStep || phases.has(step)) && KE.itemsLeft(s) > 3) {
      // No se permite cambiar sólo el hueco o elegir la otra copia de un mismo producto.
      const pace = paceOf(s.sh.length);
      const prefix = step ? rotation(level,route.slice(0,step),pace).slowest + pace : 0;
      let alternative = null;
      for (let j=0; j<(everyStep ? 18 : probeLimit) && !alternative; j++) {
        const seed = 98000003 + level.n*170003 + 997*step + j*4159;
        const run = visibleRoute(KE,s,wrapped,seed,
          {pace,avoid:mv,resume:true});
        if (run) {
          const [x,,y,,type] = run.path[0];
          assert.ok(x !== a || y !== b || t !== type);
          const total = round(prefix + rotation(level,run.path,pace).slowest);
          if (total >= level.seconds) continue;
          if(!everyStep){alternative = { seed, first:run.path[0], totalSeconds:total };continue;}
          const path=route.slice(0,step).concat(run.path);
          replay(level,path,false);
          const profile=routeProfile(KE,level,path);
          const times=Array.from({length:36},(_,f)=>sampleClock(profile,(seed^Math.imul(17431,f+1))>>>0,f/36,BRISK_PACE)).sort((a,b)=>a-b);
          const p80=times[Math.ceil(.80*times.length)-1];
          if(p80<level.seconds)alternative={seed,first:run.path[0],p80,totalSeconds:total};
        }
      }
      probes.push({step:step+1, avoided:mv, alternative});
    }
    KE.move(s,a,k,b,slot);
  }
  assert.ok(KE.solved(s),'Ruta incompleta en '+level.n);
  return probes;
}

function check(level, route) {
  const {n,cols,rows,belt,seconds} = level, s = initial(level), pace = paceOf(s.sh.length);
  assert.ok(cols <= 3 && rows + !!belt <= 8 && s.sh.length <= 26 && s.sh.length === cols*rows+belt);
  assert.ok(Number.isInteger(seconds) && seconds > 0);
  assert.equal(route.length,level.par);
  assert.ok(!('moves' in level || 'targetMoves' in level));
  const pieces = s.sh.flatMap(x => [x.f,...x.b]).flat().filter(t => t && t !== KE.BOX);
  const boxes = KE.itemsLeft(s) - pieces.length;
  const reserve = s.sh.reduce((total,x) => total + x.b.flat().filter(Boolean).length,0);
  const lower = lowerBound(level), time = rotation(level,route,pace);
  if (lower !== null) assert.ok(route.length >= lower);
  const probes = replay(level,route,true);
  const outcomes = [];
  for (let i=0;i<repeats;i++) {
    const seed = 27012027 + 42979*n + i*1879;
    const run = visibleRoute(KE,s,mask(level),seed,{pace});
    if (run) {
      replay(level,run.path);
      outcomes.push({seed, strategy:run.strategy, actions:run.path.length, seconds:round(run.seconds),
        wait:run.wait, opening:run.path[0], firstSale:run.firstSale});
    }
  }
  const inTime = outcomes.filter(r => r.seconds < seconds).length;
  const late = outcomes.length - inTime;
  const alt = probes.filter(p=>p.alternative).length;
  return { n, cols, rows, belt, shelves:s.sh.length, pieces:pieces.length, boxes, reserve, seconds, pace:round(pace),
    lower, routeActions:route.length, minimumProven:lower === route.length, time, probes, alt,
    checkTrials:repeats, solved:outcomes.length, inTime, late, outcomes };
}

if (require.main === module) {
  const catalog = require('../src/campaign.js');
  for (const n of catalog.numbers) {
    const r = check(catalog.get(n),catalog.solution(n));
    if (r.solved < 22 || r.inTime < 21 || r.alt < r.probes.length || r.time.slowest > .65*r.seconds)
      console.log([n,r.solved,r.inTime,r.alt,r.probes.length,r.time.slowest,round(.65*r.seconds)].join(' '));
  }
}
module.exports = {check, replay, lowerBound, rotation};
