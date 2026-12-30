'use strict';
// Las fuentes contienen eventos de cursor. Sólo se escriben agregados y una distribución cuantizada de duraciones.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const KE=require('../src/engine.js');
const base=path.resolve(__dirname,'../../pruebas'),dir=path.join(base,'ritmo');
const sessions=['2026-11-24T15-04-47.jsonl','2026-11-24T15-51-57.jsonl'];
const sum=xs=>xs.reduce((a,v)=>a+v,0),mean=xs=>sum(xs)/xs.length;
const round=v=>Math.round(v*1000)/1000;
function quantile(values,p) {
  const x=values.slice().sort((a,b)=>a-b);
  return x[Math.max(0,Math.ceil(p*x.length)-1)];
}
function stats(xs) {
  if(!xs.length)return null;
  return {n:xs.length,mean:round(mean(xs)),median:round(quantile(xs,.5)),p80:round(quantile(xs,.8)),p90:round(quantile(xs,.9)),p95:round(quantile(xs,.95))};
}
function events() {
  const data=[],first=[],totals={moves:0,misses:0,undo:0,hints:0,success:0,loss:0};
  for(const name of sessions) {
    const rows=fs.readFileSync(path.join(base,name),'utf8').trim().split('\n').map(JSON.parse);
    let key,play,click,pick,prior,errors,helper,gaps,lastEvent;
    for(const e of rows) {
      if(!e.lv||e.lv>28)continue;
      const id=e.lv+'-'+e.at;
      if(id!==key){key=id;play=click=pick=prior=null;errors=0;helper=0;gaps=0;lastEvent=e.t;}
      gaps+=Math.max(0,e.t-lastEvent-8000);lastEvent=e.t;
      if(e.e==='jugar')play=e;
      if(e.e==='clic')click=e;
      if(e.e==='agarrar')pick={...e,down:click};
      if(e.e==='soltar_mal'){totals.misses++;errors++;pick=null;}
      if(e.e==='deshacer'){totals.undo++;helper++;}
      if(e.e==='pista'){totals.hints++;helper++;}
      if(e.e==='gana')totals.success++;
      if(e.e==='pierde')totals.loss++;
      if(e.e!=='mover')continue;
      totals.moves++;
      const s=e.estado, sh=s.sh, front=sh.filter(x=>x.k<=s.m).flatMap(x=>x.f).filter(Boolean);
      const target=sh[e.b].f.slice();target[e.sb]=e.tipo;
      const sale=!!KE.sale(target);
      const direct=sh.some((x,i)=>x.k<=s.m&&KE.cnt(x.f)===2&&x.f.filter(Boolean)[0]===x.f.filter(Boolean)[1]&&front.filter(t=>t===x.f.filter(Boolean)[0]).length>=3);
      const grab=pick&&pick.i===e.a&&+pick.s===+e.sa&&pick.t<=e.t?pick:null;
      const down=grab?.down;
      const match=down&&down.c?.startsWith('e'+e.a+'.'+e.sa+':')&&down.t<e.t&&down.t>=(prior?.t??0)&&grab.modo==='arrastre';
      if(prior) {
        const interval=(e.t-prior.t)/1000;
        const row={id,lv:e.lv,shelves:sh.length,visible:front.length,sale,direct,prev:prior.sale,
          interval,active:interval-gaps/1000,reuse:prior.b===e.a||prior.b===e.b,capped:Math.min(20,interval),errors,helper,
          selection:match?(down.t-prior.t)/1000:null,gesture:match?(e.t-down.t)/1000:null,
          drag:grab?.modo==='arrastre'?(e.t-grab.t)/1000:null};
        if(interval>0)data.push(row);
      } else if(play&&e.t>play.t)first.push((e.t-play.t)/1000);
      prior={t:e.t,b:e.b,sale};errors=helper=gaps=0;pick=null;
    }
  }
  return {data,first,totals};
}
const by=(rows,key)=>Array.from(new Set(rows.map(key))).sort((a,b)=>a-b).map(k=>[k,rows.filter(x=>key(x)===k)]);
function summarize({data,first,totals}) {
  const clean=data.filter(x=>x.interval<=20),paired=clean.filter(x=>x.gesture!==null),plain=paired.filter(x=>!x.helper&&!x.errors);
  const times=x=>stats(x.map(e=>e.interval));
  const cuts=key=>by(data,key).map(([group,rows])=>({group,...times(rows),cap:round(mean(rows.map(e=>e.capped))),filtered:times(rows.filter(e=>e.interval<=20))}));
  const split=rows=>Object.fromEntries(['selection','gesture','drag','interval'].map(k=>[k,stats(rows.map(x=>x[k]).filter(x=>x!=null))]));
  return {sources:sessions,levels:[1,28],totals,first:stats(first),raw:times(data),filtered:times(clean),capped:stats(data.map(x=>x.capped)),
    active:stats(data.map(x=>x.active)),inactivity:stats(data.filter(x=>x.interval>x.active).map(x=>x.interval-x.active)),over20:data.filter(x=>x.interval>20).length,paired:split(paired),plain:split(plain),allPaired:split(data.filter(x=>x.gesture!==null)),
    byShelves:cuts(x=>x.shelves),byVisible:cuts(x=>Math.floor((x.visible-1)/10)*10+1),
    immediate:cuts(x=>Number(x.direct)),byAction:cuts(x=>+x.sale+2*x.prev),byOpportunity:cuts(x=>+x.sale+2*x.direct),
    byLevel:cuts(x=>x.lv),byHelp:cuts(x=>+(x.errors>0)+2*(x.helper>0))};
}
const density=x=>Math.min(3,Math.floor((x.visible-1)/10));
const group=x=>density(x)*2+Number(x.sale);
const old=x=>x.shelves<=6?1.85:x.shelves===9?2.23:x.shelves===12?2.56:2.89;
function vintage(data,split=x=>x.lv) {
  const models={published:()=>0,global:()=>0,byShelves:x=>x.shelves,byDensity:density,
    opportunity:x=>2*density(x)+Number(x.direct),opportunityAndReuse:x=>4*density(x)+2*x.direct+Number(x.reuse),
    densityAndSale:group,withReuse:x=>2*group(x)+Number(x.reuse),withPrevious:x=>2*group(x)+Number(x.prev)};
  const out={};
  for(const [name,key] of Object.entries(models)) {
    const residuals=[],attempts=[];
    for(const [level,held] of by(data,split)) {
      const train=data.filter(x=>split(x)!==level);
      const lookup=new Map(by(train,key).map(([id,xs])=>[id,mean(xs.map(x=>x.active))]));
      for(const [,rows] of by(held,x=>x.id)){
        const differences=rows.map(x=>(name==='published'?old(x):lookup.get(key(x))??mean(train.map(x=>x.active)))-x.active);
        residuals.push(...differences);attempts.push(sum(differences));
      }
    }
    out[name]={perStepMAE:round(mean(residuals.map(Math.abs))),perStepRMSE:round(Math.sqrt(mean(residuals.map(x=>x*x)))),
      attemptMAE:round(mean(attempts.map(Math.abs))),attemptRMSE:round(Math.sqrt(mean(attempts.map(x=>x*x)))),
      bias:round(mean(attempts)),attempts:attempts.length};
  }
  return out;
}
function fit() {
  const sample=events(),report=summarize(sample),data=sample.data;
  report.validation=vintage(data);
  report.bySession=vintage(data,x=>x.lv<=20 ? 1 : 2);
  report.transfer=[1,2].map(session=>{
    const train=data.filter(x=>(x.lv<=20?1:2)!==session);
    const held=data.filter(x=>(x.lv<=20?1:2)===session);
    const key=x=>2*group(x)+Number(x.reuse);
    const table=new Map(by(train,key).map(([i,xs])=>[i,mean(xs.map(x=>x.active))]));
    const err=fn=>round(mean(by(held,x=>x.id).map(([,xs])=>Math.abs(sum(xs.map(x=>fn(x)-x.active))))));
    return {session,old:err(old),newModel:err(x=>table.get(key(x))??mean(train.map(x=>x.active)))};
  });
  const groups=by(data,x=>group(x)*2+Number(x.reuse));
  assert.deepEqual(groups.map(g=>g[0]),Array.from({length:16},(_,i)=>i));
  const tables=groups.map(([,rows])=>rows.map(x=>10*Math.round(x.active*100)).sort((a,b)=>a-b));
  report.groups=groups.map(([i,rows])=>({maxVisible:10*(1+Math.floor(i/4)),sale:!!(i&2),reuse:!!(i&1),...stats(rows.map(x=>x.active))}));
  return {report,tables};
}
module.exports={events,stats,mean,quantile,summarize,by,dir,round,fit};
if(require.main===module) {
 const {report,tables}=fit();
 fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(path.join(dir,'observaciones.json'),JSON.stringify(report,null,2)+'\n');
 const file=path.resolve(__dirname,'../src/generator.js'),src=fs.readFileSync(file,'utf8');
 const block='/* MUESTRA INICIO */\nconst INTERVALS_MS = [\n'+tables.map(t=>'  '+JSON.stringify(t)).join(',\n')+'\n];\n/* MUESTRA FIN */';
 if(process.argv.includes('--write')){
   assert(src.includes('/* MUESTRA INICIO */'));
   fs.writeFileSync(file,src.replace(/\/\* MUESTRA INICIO \*\/[\s\S]*?\/\* MUESTRA FIN \*\//,()=>block));
 } else if(process.argv.includes('--check')) assert.ok(src.replace(/\r\n/g,'\n').includes(block),'Muestra desactualizada');
 console.table(report.validation);console.table(report.groups);
}
