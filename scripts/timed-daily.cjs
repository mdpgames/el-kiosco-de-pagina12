'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const KE = require('../src/engine.js');
const { procGen, estimateClock } = require('../src/generator.js');
const { replay, rotation } = require('./timed-audit.cjs');
const { decisionSeconds, BRISK_PACE } = require('../src/generator.js');

// Ejecutar las rutinas originales de fecha y dificultad. Sólo se reemplaza el
// transporte del Worker para que Node pueda observar la ruta antes de guardarla.
function calendar() {
  const read = name => fs.readFileSync(path.join(__dirname,'..','src',name),'utf8');
  const setup = read('setup.js'), game = read('adventure.js');
  function part(text,from,to) {
    const i = text.indexOf(from), j = text.indexOf(to,i+from.length);
    assert.ok(i >= 0 && j > i,'Revisar la función original del Diario. Falta '+from+' o '+to);
    return text.slice(i,j);
  }
  const code = [
    part(setup,'const NAMES =','const ANIM ='),
    part(setup,'const HEADS =','const TITLES ='),
    'const '+part(game,'GENERATOR_VER =',',')+';',
    part(game,'const ORDER =','const BARRIOS ='),
    part(game,'function mechQ(','function params('),
    part(game,'const timeFor =','async function makeDia('),
    part(game,'const DIA_VER =','function learnDia('),
    'const P = { vistas:Object.fromEntries(ORDER.map(m => [m,true])) };',
    'makeFija'
  ].join('\n');
  let generated;
  const makeFija = vm.runInNewContext(code, {
    gen: q => generated = procGen(KE,{ ...q, pool:Array.from(q.pool), audit:true }),
    estimateClock
  });
  return async date => {
    generated = null;
    const level = await makeFija(date);
    assert.ok(generated);
    assert.equal(level.fecha,date);
    assert.equal(level.seed,generated.seed);
    assert.equal(level.seconds,generated.seconds);
    const {solution,audit} = generated;
    replay(level,solution);
    assert.ok(audit.openings >= 2 && audit.firstSales >= 2);
    const time = rotation(level,solution,decisionSeconds(level.shelves.length) * (level.ver === 'v3' ? 1 : BRISK_PACE));
    const seconds = level.seconds;
    assert.ok(time.slowest < seconds,'Tiempo diario insuficiente '+date);
    return { date, seed:level.seed, version:level.ver, mechanic:level.mechs[0] || null,
      seconds, routeActions:solution.length, p80:+audit.p80.toFixed(2),
      openings:audit.openings, firstSales:audit.firstSales,
      threeStars:level.rewardClock.s3, twoStars:level.rewardClock.s2, atThreeStars:time.slowest <= level.rewardClock.s3, time };
  };
}
async function runCalendar(days = 365) {
  const daily = calendar(), records = [];
  for (let i=0;i<days;i++) {
    const date = new Date(Date.UTC(2026,11,21+i)).toISOString().slice(0,10);
    records.push(await daily(date));
  }
  return records;
}
if (require.main === module) runCalendar().then(days => {
  const mix = {};
  for (const day of days) mix[day.mechanic] = (mix[day.mechanic]||0)+1;
  console.log(days.length,mix,days.filter(x=>!x.atThreeStars));
});
module.exports = { calendar, runCalendar };
