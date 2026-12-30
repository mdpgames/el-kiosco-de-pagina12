'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));

async function run({evaluate, wait, send, size, photo, checks}) {
  if (process.argv.includes('--cms-clock')) {
    await size(1200,600);
    await evaluate(async () => {
      const scene = document.createElement('div');
      scene.style.cssText = 'position:fixed;inset:0;z-index:99999;background:radial-gradient(#192859,#0e1633);color:#f6e7c4;text-align:center';
      scene.innerHTML = '<h1 style="font:800 72px/1.1 Playfair Display;margin:43px 0 50px;text-shadow:0 3px 2px #060917">Tiempo restante</h1>' +
        '<div style="margin:auto;width:600px;height:284px;background:url(skin/img/hud/contador-movimientos.webp) center/contain no-repeat;padding:39px 0">' +
        '<div style="font:800 39px/1 Playfair Display">TIEMPO</div><div style="font:135px/1.18 Alfa Slab One;background:linear-gradient(#fff5c4 20%,#ffc765 65%,#b6761b);color:transparent;background-clip:text">1:30</div></div>';
      document.body.appendChild(scene);
      await document.fonts.ready;
      await new Promise(r=>setTimeout(r,500));
    });
    const shot = await send('Page.captureScreenshot',{format:'jpeg',quality:90,captureBeyondViewport:false});
    const data=Buffer.from(shot.data,'base64');
    assert.ok(data.length<=150*1024);
    fs.writeFileSync(path.join(__dirname,'../../PARA EL CMS/tutorial/paso-4.jpg'), data);
    checks.push('Paso del reloj CMS generado con las fuentes y el contador del kiosco.');
    await send('Page.reload');await wait(()=>!!window.__kiosco);
  }
  const ready = async () => wait(() => {
    const m=document.querySelector('#modal');
    if(!m.classList.contains('off')){m.querySelector('#tutNext')?.click();return false;}
    const g=__kiosco.G;
    return !!g?.geo && !g.cuenta && !g.resumeReplay && !g.lock.size;
  });
  await size(390,844);
  await evaluate(()=>__kiosco.PROC.play(true));
  await ready();
  await photo('01-inicio');
  const baseline=await evaluate(()=>__kiosco.G.L.seconds);
  await wait(()=>__kiosco.G.elapsedMs>600);
  assert.equal(await evaluate(()=>__kiosco.G.used),0);
  assert.ok(await evaluate(()=>__kiosco.doMove(...__kiosco.CAMPAIGN.solution(1)[0].slice(0,4),'tap')));
  await ready();
  await wait(()=>__kiosco.G.elapsedMs>1150);
  await evaluate(()=>document.querySelector('#btnCfg').click());
  const frozen=await evaluate(()=>__kiosco.G.elapsedMs);
  await sleep(450);
  assert.equal(await evaluate(()=>__kiosco.G.elapsedMs),frozen);
  await evaluate(()=>document.querySelector('#modal [data-a="close"]').click());
  await wait(()=>__kiosco.G.elapsedMs>1700);
  checks.push('El reloj corre sin esperar la primera jugada, se detiene en Configuración y avanza al volver.');
  await send('Page.reload');await wait(()=>!!window.__kiosco);
  await evaluate(()=>__kiosco.RESUME.continue());
  await ready();
  assert.ok(await evaluate(t=>__kiosco.G.used===1 && __kiosco.G.elapsedMs>=t,frozen));
  await evaluate(()=>{__kiosco.G.undoOk=true;__kiosco.undo();});
  assert.ok(await evaluate(t=>__kiosco.G.m===0 && __kiosco.G.elapsedMs>=t,frozen));
  checks.push('Recargar y deshacer conservan el tiempo transcurrido.');
  await evaluate(()=>{ const g=__kiosco.G; g.elapsedMs=g.L.seconds*1000-400; g.tickAt=Math.floor(performance.now()); });
  await wait(()=>__kiosco.G.resultHandled==='time' && !!document.querySelector('#rTime'));
  assert.equal(await evaluate(()=>document.querySelector('#rTime').textContent),'0:00');
  await photo('02-tiempo');
  await evaluate(()=>document.querySelector('#modal [data-a="retry"]').click());
  await ready();
  assert.ok(await evaluate(s=>__kiosco.G.L.seconds>s && __kiosco.G.elapsedMs<1500,baseline));
  const steps = await evaluate(()=>__kiosco.CAMPAIGN.solution(1).length);
  for (let i=0; i<steps-1; i++) {
    assert.ok(await evaluate(i=>__kiosco.doMove(...__kiosco.CAMPAIGN.solution(1)[i].slice(0,4),'tap'),i));
    await ready();
  }
  assert.ok(await evaluate(()=>{
    const g=__kiosco.G;
    g.elapsedMs=g.L.seconds*1000-160; g.tickAt=Math.floor(performance.now());
    return __kiosco.doMove(...__kiosco.CAMPAIGN.solution(1).at(-1).slice(0,4),'tap');
  }));
  await wait(()=>__kiosco.G.won && !!document.querySelector('#rStars'));
  assert.equal(await evaluate(()=>__kiosco.PROC.S.done[1]),1);
  checks.push('Cero vence sin nueva acción. La venta aceptada antes de cero gana aunque siga animándose.');
  await evaluate(()=>{document.querySelector('#modal').classList.add('off'); return __kiosco.DIA.play();});
  await ready();
  assert.ok(await evaluate(()=>__kiosco.G.L.ver===(__kiosco.G.L.fecha<'2026-12-24'?'v3':__kiosco.G.L.fecha<'2026-12-25'?'v4':'v5')));
  await photo('03-diario');
  assert.ok(await evaluate(()=>{
    const api=__kiosco;
    return KE.moves(api.compact()).some(([a,sa,b,sb])=>api.doMove(a,sa,b,sb,'tap'));
  }));
  await ready(); await wait(()=>__kiosco.G.elapsedMs>1250);
  await evaluate(()=>document.querySelector('#btnMap').click());
  await evaluate(()=>__kiosco.DIA.play());await ready();
  assert.ok(await evaluate(()=>__kiosco.G.elapsedMs>=1200 && __kiosco.G.used===1));
  await evaluate(()=>{const g=__kiosco.G; g.elapsedMs=g.L.seconds*1000-180; g.tickAt=Math.floor(performance.now());});
  await wait(()=>__kiosco.G.resultHandled==='time' && !!document.querySelector('#rRow'));
  assert.equal(await evaluate(()=>__kiosco.DIA.resultData().attempt.medal),'bronze');
  checks.push('El Diario recupera el tiempo y registra bronce al vencer.');
  await require('./browser-start.cjs').member({evaluate,wait,send});
  await evaluate(()=>{
    document.querySelector('#modal').classList.add('off');
    __kiosco.startLevel(80,true,__kiosco.CAMPAIGN.get(80),'av');
  });
  await ready();
  for(const [w,h] of [[320,568],[360,640],[390,844],[768,1024],[844,390],[1366,768]]) {
    await size(w,h);
    await photo('04-nivel-80-'+w);
    const metrics=await evaluate(()=>{
      const game=__kiosco.G, box=document.querySelector('#hTimeBox').closest('.hud').getBoundingClientRect();
      const r=document.querySelector('#hTime').getBoundingClientRect();
      const board=document.querySelector('#board').getBoundingClientRect();
      return {count:game.sh.length,clock:r.width>0 && r.left>=box.left-2 && r.right<=box.right+2,
        board:board.width>0 && board.top>=-1 && board.bottom<=innerHeight+1,images:[...document.querySelectorAll('#board img')].every(i=>i.naturalWidth>0)};
    });
    assert.deepEqual(metrics,{count:26,clock:true,board:true,images:true},'Pantalla '+w+' '+JSON.stringify(metrics));
  }
  await size(390,844);
  await evaluate(()=>{__kiosco.G.hintOk=true;document.querySelector('#btnHint').click();});
  await wait(()=>__kiosco.G.hintShown,7000);
  assert.ok(await evaluate(()=>!__kiosco.G.used));
  checks.push('Tablero de 26 estantes en seis tamaños. Pista de apertura verificada sin descuento.');
}
module.exports={run};
