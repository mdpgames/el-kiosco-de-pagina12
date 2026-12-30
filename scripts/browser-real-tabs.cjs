/* Dos pestañas del Chrome headless creado por el arnés. Nunca selecciona pestañas del usuario. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
async function run({evaluate,wait,send,checks,output,url}) {
  await evaluate(()=>{if(__kiosco.G){__kiosco.G.over=true;__kiosco.G.resultHandled='qa-reset';}__kiosco.RESUME.clear();__kiosco.VIDAS.sinCobro();localStorage.clear();sessionStorage.clear();localStorage.setItem('kiosco-cuenta-prueba','aso');localStorage.setItem('kiosco-p12',JSON.stringify({best:{},open:1,tut:true,avIntro:true,vistas:{}}));localStorage.setItem('kiosco-sonido',JSON.stringify({sfx:false,mus:false,vs:.8,vm:.5}));});
  await send('Page.reload');await wait(()=>!!window.__kiosco);
  await evaluate(()=>__kiosco.PROC.play(true));await wait(()=>__kiosco.G?.geo&&!__kiosco.G.cuenta);
  const moves=await evaluate(()=>__kiosco.CAMPAIGN.solution(1));
  await evaluate(m=>__kiosco.doMove(...m,'tap'),moves[0]);await wait(()=>!__kiosco.G.lock.size&&!!__kiosco.RESUME.data()&&!__kiosco.RESUME.data().pending.length);
  const before=await evaluate(()=>({board:JSON.stringify(__kiosco.compact()),used:__kiosco.G.used,lives:__kiosco.VIDAS.n}));
  const original=await send('Target.getTargetInfo'),target=await send('Target.createTarget',{url:'about:blank',background:true});
  let session;
  try {
    session=(await send('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId;
    await send('Runtime.enable',{},30000,session);await send('Page.enable',{},30000,session);await send('Network.enable',{},30000,session);
    await send('Page.navigate',{url},30000,session);
    const evalOther=async(fn,arg)=>{const r=await send('Runtime.evaluate',{expression:'('+fn.toString()+')('+JSON.stringify(arg??null)+')',awaitPromise:true,returnByValue:true},30000,session);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
    const waitOther=async(fn)=>{const until=Date.now()+12000;while(Date.now()<until){if(await evalOther(fn))return;await new Promise(r=>setTimeout(r,30));}throw Error('Timeout de la segunda pestaña: '+fn.toString());};
    const offerState=()=>{
      const dialog=document.querySelector('#modal');
      return{open:!dialog.classList.contains('off'),restartPresent:!!document.querySelector('#avResumeRestart'),
        actions:[...dialog.querySelectorAll('.btns button')].map(button=>({id:button.id,action:button.dataset.a||null,
          text:button.textContent.trim(),disabled:button.disabled,visible:!!button.getClientRects().length&&getComputedStyle(button).visibility!=='hidden'}))};
    };
    await waitOther(()=>!!window.__kiosco);
    await evalOther(()=>document.querySelector('#btnAv').click());
    await waitOther(()=>!!document.querySelector('#map:not(.off) .lvl[data-n="1"]'));
    assert.equal(await evalOther(()=>document.querySelector('#modal').classList.contains('off')),true);
    await evalOther(()=>document.querySelector('#map .lvl[data-n="1"]').click());
    assert.equal(await evalOther(()=>!!document.querySelector('#avResumeAgain')&&!document.querySelector('#avResumeContinue')),true,'La segunda pestaña no debe tomar una partida activa');
    const busyOffer=await evalOther(offerState);
    assert.equal(busyOffer.open,true);assert.equal(busyOffer.restartPresent,false);assert.equal(busyOffer.actions.length,2);
    assert.ok(busyOffer.actions.every(button=>button.visible&&!button.disabled));
    assert.deepEqual(busyOffer.actions.map(button=>button.id||button.action),['close','avResumeAgain']);
    assert.deepEqual(busyOffer.actions.map(button=>button.text),['Volver','Comprobar']);
    await send('Target.activateTarget',{targetId:target.targetId});await wait(()=>document.hidden&&__kiosco.RESUME.data()?.owner===''&&__kiosco.RESUME.data()?.until===0);
    await waitOther(()=>!document.hidden);
    await evalOther(()=>document.querySelector('#avResumeAgain').click());
    await waitOther(()=>__kiosco.G?.geo&&!__kiosco.G.cuenta&&!__kiosco.G.resumeReplay&&!__kiosco.G.lock.size&&document.querySelector('#modal').classList.contains('off'));
    const resumed=await evalOther(()=>({board:JSON.stringify(__kiosco.compact()),used:__kiosco.G.used,lives:__kiosco.VIDAS.n}));assert.deepEqual(resumed,before);
    await wait(()=>__kiosco.G.over&&document.querySelector('#modal').textContent.includes('otra pestaña'));
    for(const move of moves.slice(1)){
      assert.equal(await evalOther(m=>__kiosco.doMove(...m,'tap'),move),true);
      await waitOther(()=>!__kiosco.G.lock.size);
    }
    await waitOther(()=>__kiosco.G.won&&__kiosco.PROC.S.n===2);
    assert.equal(await evalOther(()=>__kiosco.VIDAS.n),before.lives);
    assert.equal(await evalOther(()=>!!__kiosco.RESUME.data()),false);
    const displaced=await evaluate(()=>({over:__kiosco.G.over,used:__kiosco.G.used,lives:__kiosco.VIDAS.n}));assert.equal(displaced.over,true);assert.equal(displaced.used,before.used);assert.equal(displaced.lives,before.lives);
    fs.writeFileSync(path.join(output,'dos-pestanas-reales.json'),JSON.stringify({method:'Dos targets del proceso headless temporal; sin navegador personal',before,busyOffer,resumed,displaced,completedInSecond:true},null,2));
    checks.push('Dos pestañas headless reales: mapa, bloqueo de partida activa y reanudación directa con Comprobar. Victoria única sin cobro de vidas.');
  } finally {await send('Target.closeTarget',{targetId:target.targetId});await send('Target.activateTarget',{targetId:original.targetInfo.targetId});}
  await send('Page.reload');await wait(()=>!!window.__kiosco&&!document.hidden);
}
module.exports={run};
