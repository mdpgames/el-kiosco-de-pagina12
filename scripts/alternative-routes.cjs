'use strict';
const {replay}=require('./timed-audit.cjs');
const fs=require('node:fs'),path=require('node:path');
const campaign=require('../src/campaign.js');
const rows=campaign.numbers.map(n=>{
 const L=campaign.get(n),solution=campaign.solution(n),checks=replay(L,solution,'all');
 const failed=checks.filter(q=>!q.alternative).map(q=>q.step);
 return {n,actions:solution.length,probed:checks.length,alternatives:checks.length-failed.length,failed,checks};
});
const total=k=>rows.reduce((s,r)=>s+r[k],0);
const result={actions:total('actions'),tested:total('probed'),alternatives:total('alternatives'),rows};
const dir=path.resolve(__dirname,'../../pruebas/ritmo');
fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(path.join(dir,'alternativas.json'),JSON.stringify(result,null,2)+'\n');
console.log(result.actions,result.tested,result.alternatives);
console.log(rows.filter(r=>r.failed.length).map(r=>[r.n,r.failed]));
