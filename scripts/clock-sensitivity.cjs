'use strict';
// Rutas fuera de las semillas de diseño. Se conserva la misma ruta, fase y
// muestra de intervalos al contrastar los dos relojes. Esperar a la cinta
// se calcula una vez, de nuevo al cambiar el ritmo de cada escenario.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const KE=require('../src/engine.js'),campaign=require('../src/campaign.js');
const {visibleRoute,decisionSeconds,routeProfile,sampleClock,BRISK_PACE}=require('../src/generator.js');
const {replay}=require('./timed-audit.cjs');
const root=path.resolve(__dirname,'../../pruebas'),dir=path.join(root,'ritmo');
const scenarios={observed:[BRISK_PACE,0,0],longer:[1.25*BRISK_PACE,0,0],precision:[BRISK_PACE,271,25]};
const empty=()=>({onTime:0,late:0,threeStars:0,atLeastTwo:0});
const count=(r,t,base,gold,silver)=>{
  if(t>=base)r.late++;
  else {r.onTime++;if(t<=gold)r.threeStars++;if(t<=silver)r.atLeastTwo++;}
};
function check(L,previous,trials=48) {
  const s={sh:L.shelves,m:0,g:0,cols:L.cols,rows:L.rows,goal:L.goal};
  const mask=L.shelves.map(()=>[false,false,false]);
  for(const [i,d,k] of L.wrap){assert.equal(d,0);mask[i][k]=true;}
  const out={level:L.n,seconds:L.seconds,oldSeconds:previous,delta:L.seconds-previous,
    gold:L.rewardClock.s3,silver:L.rewardClock.s2,trials,found:0,unresolved:0,phases:36,
    old:empty(),observed:empty(),longer:empty(),precision:empty()};
  const durations=[];
  for(let j=0;j<trials;j++) {
    const seed=602130001+100003*L.n+1907*j;
    const run=visibleRoute(KE,s,mask,seed,{pace:decisionSeconds(s.sh.length)});
    if(!run){out.unresolved++;continue;}
    replay(L,run.path);
    out.found++;
    const profile=routeProfile(KE,L,run.path);
    for(let f=0;f<36;f++) {
      const draw=(seed^Math.imul(1+f,0x85ebca6b))>>>0;
      for(const [name,args] of Object.entries(scenarios)){
        const t=sampleClock(profile,draw,f/36,...args);
        count(out[name],t,L.seconds,out.gold,out.silver);
        if(name==='observed'){
          durations.push(t);
          count(out.old,t,previous,Math.floor(previous*.65),Math.floor(previous*.85));
        }
      }
    }
  }
  assert(out.found>0 && out.unresolved+out.found===trials);
  durations.sort((a,b)=>a-b);
  const pct=q=>durations[Math.ceil(durations.length*q)-1];
  for (const key of ['old',...Object.keys(scenarios)]) {
    const x=out[key];
    assert.equal(x.onTime+x.late,out.found*36);
    assert(x.threeStars<=x.atLeastTwo&&x.atLeastTwo<=x.onTime);
  }
  return {...out,p50:pct(.50),p80:pct(.80),p90:pct(.90),p95:pct(.95)};
}
function summary(rows) {
  const totals={levels:rows.length,trials:0,found:0,unresolved:0,old:empty(),observed:empty(),longer:empty(),precision:empty()};
  for(const r of rows) {
    for(const k of ['trials','found','unresolved'])totals[k]+=r[k];
    for(const k of ['old',...Object.keys(scenarios)])for(const field of Object.keys(totals[k]))totals[k][field]+=r[k][field];
  }
  totals.replays=totals.found*36;
  return totals;
}
function report(data) {
  const {totals,rows}=data;
  const rate=(v,d)=>((100*v/d).toFixed(1)).replace('.',',')+' %';
  const items=['# Control del reloj por nivel','',
    'Se buscaron 48 rutas adicionales por nivel con estrategias que solo leen el frente disponible. Cada ruta resuelta se reprodujo con 36 fases de la rotativa y una muestra diferente de tiempos observados por fase. El denominador de cada porcentaje son las reproducciones de rutas encontradas. Los intentos sin ruta se informan aparte. Los porcentajes describen al simulador. Se aplica el reloj anterior a las mismas rutas actuales para aislar el efecto del tiempo, incluso en los tres tableros redistribuidos.',
    '', 'En '+totals.trials+' búsquedas, el simulador encontró '+totals.found+' rutas y dejó '+totals.unresolved+' sin resolver. Se evaluaron '+totals.replays+' recorridos por escenario. Una ruta no encontrada no prueba imposibilidad.',
    '', '| Reloj y condiciones | A tiempo | Dos o más estrellas | Tres estrellas |','|---|---:|---:|---:|',
    ...Object.entries({old:'Presupuestos anteriores, mismas rutas',observed:'Nuevo, muestra histórica',longer:'Nuevo, intervalos un 25 % mayores',precision:'Nuevo, más tiempo de precisión'}).map(([k,title])=>'| '+[title,...['onTime','atLeastTwo','threeStars'].map(p=>rate(totals[k][p],totals.replays))].join(' | ')+' |'),
    '', 'El escenario de precisión suma 271 ms por intervalo, la mediana del gesto de mouse observado, más 25 ms por cada posición visible por encima de 40. Es una prueba de sensibilidad a condiciones aún sin medir. Los resultados no incluyen los segundos de ayuda por reintentos o hitos.',
    '', '| Nivel | Rutas de 48 | Antes (s) | Ahora (s) | 3 ★ (s) | 2 ★ (s) | P50 control (s) | P90 control (s) | A tiempo | Con 25 % extra por intervalo | Precisión |',
    '|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...rows.map(r=>'| '+[r.level,r.found,r.oldSeconds,r.seconds,r.gold,r.silver,r.p50.toFixed(1),r.p90.toFixed(1),...Object.keys(scenarios).map(k=>rate(r[k].onTime,r.found*36))].join(' | ')+' |'),
    '', 'Los tiempos P50 y P90 del control corresponden a trayectos completos y pueden diferir de los que se usaron durante la generación. Se mantienen las decisiones de la ruta al variar la velocidad, esperando cuando el pliego se fue. En la partida real puede cambiar también la estrategia.',''];
  return items.join('\n');
}
if(require.main===module) {
  const old=JSON.parse(fs.readFileSync(path.join(root,'cronometro/aventura.json'),'utf8')).rows;
  const rows=campaign.numbers.map(n=>check(campaign.get(n),old[n-1].seconds));
  const data={totals:summary(rows),zones:Array.from({length:8},(_,i)=>summary(rows.slice(10*i,10*i+10))),rows};
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'control.json'),JSON.stringify(data,null,2)+'\n');
  fs.writeFileSync(path.join(dir,'control.md'),report(data));
  console.log(data.totals);
  console.table(rows.slice().sort((a,b)=>a.observed.onTime/a.found-b.observed.onTime/b.found).slice(0,6)
    .map(r=>({n:r.level,found:r.found,p90:r.p90,seconds:r.seconds,late:r.observed.late,total:r.found*36})));
}
module.exports={check,summary};
