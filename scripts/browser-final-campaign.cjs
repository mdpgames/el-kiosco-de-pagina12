/* Recorrido final de los 80 niveles: motor de jugadas del tablero real y rutas auditadas con KE.
   Se inicia progreso vacío en un perfil temporal. No se siembran victorias. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
async function run({evaluate,wait,send,photo,size,checks,output}) {
  const campaign = require('../src/campaign.js');
  const report = { results: campaign.numbers.map(n => ({ n, level:campaign.get(n), oracle:{solution:campaign.solution(n)} })),
    sourceHash: require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(__dirname,'../src/levels.js'))).digest('hex') };
  assert.equal(report.results.length,80);
  const opt=(key,fallback)=>{const arg=process.argv.find(a=>a.startsWith(key+'='));return arg?+arg.split('=')[1]:fallback;},from=opt('--campaign-from',1),to=opt('--campaign-to',80);
  assert.ok(Number.isInteger(from)&&Number.isInteger(to)&&from>=1&&to<=80&&from<=to);
  const full=from===1&&to===80,stem=full?'campana-80':`campana-${from}-${to}`;
  await evaluate(()=>{if(__kiosco.G){__kiosco.G.over=true;__kiosco.G.resultHandled='qa-reset';}__kiosco.RESUME.clear();__kiosco.VIDAS.sinCobro();localStorage.clear();sessionStorage.clear();localStorage.setItem('kiosco-cuenta-prueba','aso');localStorage.setItem('kiosco-p12',JSON.stringify({best:{},open:1,tut:true,avIntro:true,vistas:{}}));localStorage.setItem('kiosco-sonido',JSON.stringify({sfx:false,mus:false,vs:.8,vm:.5}));});
  if(from>1)await evaluate(n=>localStorage.setItem('kiosco-proc',JSON.stringify({n,done:{},levelVersions:{[n]:__kiosco.CAMPAIGN.version},lv:{},debugGranted:{}})),from);
  await send('Page.reload');await wait(()=>!!window.__kiosco);await size(390,844);
  // Sólo acelera las esperas de animación y presentación. El motor, la
  // gestión de vidas, performance.now y la persistencia siguen funcionando.
  if (!process.argv.includes('--normal-speed')) await evaluate(() => {
    const timeout = window.setTimeout.bind(window);
    window.setTimeout = (fn,ms,...args) => timeout(fn, ms >= 120 && ms <= 1500 ? 5 : ms, ...args);
  });
  const results=[], photos=new Set([1,10,20,30,40,50,60,70,80]);
  for(const row of report.results) {
    const n=row.n;
    if(n<from||n>to)continue;
    if(n===from)await evaluate(()=>__kiosco.PROC.play(true));
    else await evaluate(()=>document.querySelector('#modal [data-a="next"]').click());
    await wait(()=>{const m=document.querySelector('#modal'); if(!m.classList.contains('off')){const t=m.querySelector('#tutNext'); if(t)t.click();return false;}return !!__kiosco.G?.geo&&!__kiosco.G.cuenta&&!__kiosco.G.lock.size;},20000);
    assert.equal(await evaluate(()=>__kiosco.G.n),n);
    const composition=L=>JSON.stringify([L.cols,L.rows,L.shelves,L.wrap||[],L.belt||0,L.goal||null,L.seconds,L.par,L.rewardClock]);
    const L=await evaluate(()=>__kiosco.G.L);
    const bonus=n>from && (n-1)%5===0 ? 10 : 0;
    assert.equal(composition(L),composition({...row.level,seconds:row.level.seconds+bonus}),'La composición y el premio deben coincidir con lo esperado: '+n);
    assert.equal(L.baseSeconds,row.level.seconds);
    const result=await evaluate(async ({n,moves})=>{
      const api=__kiosco,g=api.G,lives=api.VIDAS.n;let beltSteps=0;
      const idle=async()=>{const until=Date.now()+12000;while(api.G===g&&g.lock.size&&Date.now()<until)await new Promise(r=>setTimeout(r,4));if(api.G!==g||g.lock.size)throw Error('No terminó la resolución: '+n);};
      const visible=(i,s)=>{const r=api.shelfRect(i),o=g.geo,left=r.x+o.pad+s*o.iw;return left>=0&&left+o.iw<=o.W&&Math.min(o.W,r.x+r.w)-Math.max(0,r.x)>=Math.min(r.w,Math.max(48,r.w*.65));};
      for(const [a,sa,b,sb] of moves) {
        await idle();if(g.over)throw Error('Final anticipado: '+n);
        const belts=[[a,sa],[b,sb]].filter(([i])=>g.sh[i].belt);
        if(belts.length){let tries=0;while(!belts.every(([i,s])=>visible(i,s))){if(!api.BELT.step()||++tries>g.nb*3+3)throw Error('No aparece el conjunto de pliegos: '+JSON.stringify({n,move:[a,sa,b,sb],used:g.used,off:g.off,geo:g.geo,source:g.sh[a],target:g.sh[b]}));beltSteps++;}}
        const used=g.used; if(api.doMove(a,sa,b,sb,'tap')===false||g.used!==used+1)throw Error('Movimiento inválido: '+[n,used,a,sa,b,sb]);await idle();
      }
      const until=Date.now()+7000;while((!g.won||document.querySelector('#modal').classList.contains('off')||g.presentation&&!g.presentation.disposed)&&Date.now()<until)await new Promise(r=>setTimeout(r,20));
      if(!g.won||api.PROC.S.n!==n+1)throw Error('La ruta no ganó/avanzó: '+n);
      if(api.VIDAS.n!==lives)throw Error('Victoria cambió vidas: '+n);
      if(api.RESUME.data())throw Error('Victoria dejó checkpoint en curso: '+n);
      return {n,used:g.used,seconds:g.L.seconds,elapsedMs:g.elapsedMs,won:g.won,next:api.PROC.S.n,lives:api.VIDAS.n,beltSteps,stars:api.PROC.S.done[n]};
    },{n,moves:row.oracle.solution});
    assert.ok(result.elapsedMs<result.seconds*1000);assert.equal(result.stars,3);results.push(result);
    if(photos.has(n)&&process.argv.includes('--photos'))await photo('30-campana-cierre-'+String(n).padStart(2,'0'));
    fs.writeFileSync(path.join(output,stem+'-progreso.json'),JSON.stringify({completed:results.length,from,to,fixtureStart:!full,results},null,2));
    console.log(JSON.stringify({event:'campaign-final',n,moves:result.used,stars:result.stars,beltSteps:result.beltSteps}));
  }
  const final=await evaluate(()=>({won:__kiosco.PROC.journey().won,stars:__kiosco.PROC.journey().stars,n:__kiosco.PROC.S.n,text:document.querySelector('#modal').textContent}));
  assert.equal(final.n,to+1);
  if(full){assert.equal(final.won,80);assert.match(final.text,/recorrido/i);}
  fs.writeFileSync(path.join(output,stem+'-resultados.json'),JSON.stringify({auditSourceHash:report.sourceHash,results,final,from,to,method:full?'Inicio vacío y 80 victorias consecutivas con el motor del juego. Se aceleran animaciones y se adelanta la rotativa para probar la lógica. Los tiempos de esta prueba no miden dificultad.':'Muestra de diagnóstico con nivel inicial sembrado; no acredita victorias anteriores.'},null,2));
  checks.push(full?'80/80 niveles generados y ganados consecutivamente con jugadas del motor desde progreso vacío con animaciones aceleradas, vidas intactas y sin partidas pendientes':`Muestra de diagnóstico ${from}–${to} ganada con jugadas del motor, con nivel inicial fixture`);
  if(full)checks.push('Ocho cierres de barrio y final de campaña.');
}
module.exports={run};
