'use strict';
/* Busca, en paralelo, la primera semilla de cada nivel que pasa los controles de
   timed-audit.cjs y la guarda en campaign-seeds.json. Uso: node scripts/find-seeds.cjs [desde-hasta o lista con comas] [semillas a saltear]
   Cada nivel busca hasta 45 segundos. Para seguir donde quedó, saltear las ya probadas. */
const { Worker, isMainThread, parentPort } = require('node:worker_threads');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const file = path.join(__dirname,'campaign-seeds.json');
if (isMainThread) {
  const arg = process.argv[2] || '4-80', skip = +process.argv[3] || 0, [from,to] = arg.split('-').map(Number);
  const queue = arg.includes(',') ? arg.split(',').map(Number) : Array.from({length:(to||from)-from+1},(_,i)=>from+i).reverse(), found = JSON.parse(fs.readFileSync(file,'utf8')), bad = [];
  let live = 0;
  for (let i=0;i<Math.max(1,os.cpus().length-3);i++) {
    const w = new Worker(__filename), next = () => { const n=queue.shift(); if(n)w.postMessage([n,skip]); else {w.terminate(); if(!--live)end();} };
    live++;
    w.on('message',r=>{ if(r.seed)found[r.n]=r.seed; else {bad.push(r.n);delete found[r.n];} console.log(JSON.stringify(r)); next(); });
    w.on('error',e=>{throw e;});
    next();
  }
  function end(){ fs.writeFileSync(file,JSON.stringify(found,null,1)+'\n'); console.log('Sin semilla:',bad.sort((a,b)=>a-b).join(' ')||'ninguno'); }
} else {
  const KE = require('../src/engine.js'), { procGen, briskSlack, briskSeconds, briskGoals } = require('../src/generator.js');
  const { spec } = require('./timed-campaign.cjs'), { check } = require('./timed-audit.cjs');
  parentPort.on('message', ([n,skip]) => {
    const { q, mechs } = spec(n), t0 = Date.now(), why = {};
    let seed = 712000 + n*100003 + skip*7919;
    while (Date.now()-t0 < 45000) {
      const g = procGen(KE,{...q,seed,attempts:1});
      seed += 7919;
      if (!g) { why.gen=(why.gen||0)+1; continue; }
      const L = {n,cols:q.cols,rows:q.rows,mechs,seed:g.seed,shelves:g.sh,goal:null,belt:g.belt,wrap:g.wrap,par:g.par,seconds:briskSeconds(g.timing,briskSlack(n))}, goals = briskGoals(g.timing,L.seconds);
      let r; try { r = check(L,g.solution); } catch(e) { why.check=(why.check||0)+1; continue; }
      if (r.inTime < 17 || r.solved < 21 || r.alt < r.probes.length || r.time.slowest > goals.s3) { why.audit=(why.audit||0)+1; continue; }
      return parentPort.postMessage({n,seed:g.seed,sec:L.seconds,p80:g.timing.p80,pieces:r.pieces,back:r.reserve,par:g.par,ok:r.inTime,ms:Date.now()-t0,why});
    }
    parentPort.postMessage({n,why});
  });
}
