/* Recorrido de la interfaz simplificada, sólo en el Chrome headless del arnés. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
async function run({evaluate,wait,size,send,checks,output}) {
  async function seed(){
    await evaluate(()=>{if(__kiosco.G){__kiosco.G.over=true;__kiosco.G.resultHandled='qa-reset';}__kiosco.RESUME.clear();__kiosco.VIDAS.sinCobro();localStorage.clear();sessionStorage.clear();localStorage.setItem('kiosco-cuenta-prueba','aso');localStorage.setItem('kiosco-p12',JSON.stringify({best:{},open:1,tut:true,avIntro:true,vistas:{persiana:true,envuelto:true,atras:true,reverso:true,rotativa:true,caja:true,caramelo:true,pedido:true,vuelto:true}}));localStorage.setItem('kiosco-sonido',JSON.stringify({sfx:false,mus:false,vs:.35,vm:.45}));});
    await send('Page.reload');await wait(()=>!!window.__kiosco);
  }
  const ready=()=>wait(()=>!!__kiosco.G?.geo&&!__kiosco.G.cuenta&&!__kiosco.G.lock.size&&document.querySelector('#modal').classList.contains('off'));
  const snapshot=()=>evaluate(()=>({board:JSON.stringify(__kiosco.compact()),used:__kiosco.G.used,lives:__kiosco.VIDAS.n,hints:__kiosco.G.hints,undos:__kiosco.G.undos}));
  const measure=()=>evaluate(()=>{
    const modal=document.querySelector('#modal'),root=modal.classList.contains('off')?document.querySelector('.screen:not(.off)'):modal;
    const rect=e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height};};
    const visible=e=>{const r=rect(e),s=getComputedStyle(e);return!e.closest('[hidden],.off,[inert]')&&s.display!=='none'&&s.visibility!=='hidden'&&r.w>0&&r.h>0;};
    const buttons=[...root.querySelectorAll('button')].filter(e=>visible(e)&&!e.classList.contains('board-cell')).map(e=>({id:e.id,label:e.innerText.trim(),clipped:e.scrollWidth>e.clientWidth+1,...rect(e)}));
    const switches=[...root.querySelectorAll('input[role="switch"]')].map(e=>({id:e.id,...rect(e.closest('label'))}));
    const volumes=[...root.querySelectorAll('input[type="range"]')].map(e=>({id:e.id,value:e.value,...rect(e)}));
    const card=root.querySelector('.card'),text=[...root.querySelectorAll('.action-cost,.note,.rule-copy')].filter(visible).map(e=>({text:e.innerText,font:parseFloat(getComputedStyle(e).fontSize)}));
    return{viewport:[innerWidth,innerHeight],screen:root.id,buttons,switches,volumes,text,scroll:card?{client:card.clientHeight,height:card.scrollHeight}:null,barInteractive:!!root.querySelector('.bar[role="button"],.bar[tabindex]')};
  });
  const samples=[];
  const fit=(m)=>{for(const b of [...m.buttons,...m.switches,...m.volumes]){assert.ok(b.h>=43.5,'Alto de control: '+JSON.stringify(b));assert.ok(!b.clipped,'Texto recortado: '+JSON.stringify(b));assert.ok(b.x>=-1&&b.x+b.w<=m.viewport[0]+1&&b.y>=-1&&b.y+b.h<=m.viewport[1]+1,'Control fuera del cuadro: '+JSON.stringify(b));}if(m.scroll)assert.ok(m.scroll.height<=m.scroll.client+1,'Configuración no debe exigir scroll: '+JSON.stringify(m));};
  const fitSettings = m => {
    assert.deepEqual(m.switches.map(s=>s.id),['sfxOn','musOn']);
    assert.deepEqual(m.volumes.map(v=>[v.id,v.value]),[['sfxVol','35'],['musVol','45']]);
    assert.deepEqual(m.buttons.map(b=>b.id),['cfgTut','cfgTutAv','cfgDbg','']);
    fit(m);
  };
  await seed();
  for(const [w,h]of[[360,640],[375,667],[390,844],[412,915],[844,390],[1366,768]]){
    await size(w,h);await evaluate(()=>{if(__kiosco.G){__kiosco.G.over=true;__kiosco.G.resultHandled='fixture-layout';}__kiosco.HOME.show();});
    let m=await measure();assert.equal(m.buttons.length,3);fit(m);samples.push({view:'Inicio',...m});
    assert.equal(await evaluate(()=>!!document.querySelector('#dbgTab')&&!document.querySelector('#dbgTab').hidden),false,'Debug permanece fuera de la interfaz de juego');
    await evaluate(()=>document.querySelector('#homeCfg').click());m=await measure();fitSettings(m);samples.push({view:'Configuración inicio',...m});
    assert.equal(await evaluate(()=>!!document.querySelector('#cfgRules,#cfgPractice,#cfgCollection,#cfgKnown,#cfgMotion,#cfgTextLarge,#cfgRestart,#cfgReset,#btnPractice,#btnCollection')),false);
    await evaluate(()=>document.querySelector('#modal [data-a="close"]').click());
    await evaluate(()=>__kiosco.startLevel(1,true,__kiosco.CAMPAIGN.get(1),'av'));await ready();m=await measure();
    assert.deepEqual(m.buttons.map(b=>b.id),['btnMap','btnCfg','btnRetry','btnUndo','btnHint']);
    assert.equal(m.barInteractive,false);fit(m);samples.push({view:'Partida',...m});
    const before=await snapshot();await evaluate(()=>document.querySelector('#btnCfg').click());m=await measure();fitSettings(m);samples.push({view:'Configuración partida',...m});
    await evaluate(()=>document.querySelector('#cfgTut').click());assert.equal(await evaluate(()=>!!document.querySelector('#tutHelpTopic,#masteryPracticeHub,.stock-grid')),false);await evaluate(()=>document.querySelector('#tutHelpClose').click());assert.deepEqual(await snapshot(),before);
    await evaluate(()=>__kiosco.startLevel(38,true,__kiosco.CAMPAIGN.get(38) || __kiosco.CAMPAIGN.forVersion(2).get(38),'av'));await ready();m=await measure();
    assert.equal(m.buttons.some(b=>b.id==='btnBeltStep'),false);
    assert.equal(await evaluate(()=>__kiosco.G.nb>0),true);fit(m);samples.push({view:'Rotativa',...m});
  }
  checks.push('Seis tamaños con tres accesos en Inicio y tres acciones bajo el tablero. Configuración incluye los dos volúmenes y no requiere desplazamiento.');
  await size(390,844);await seed();await evaluate(()=>__kiosco.PROC.play(true));await ready();
  const moves=await evaluate(()=>__kiosco.CAMPAIGN.solution(1));
  const move=async m=>{
    const accepted = await evaluate(([a,sa,b,sb])=>{
      const before=__kiosco.G.used;
      __kiosco.doMove(a,sa,b,sb,'tap');
      return __kiosco.G.used===before+1;
    },m);
    assert.ok(accepted,'Se acepta exactamente un movimiento');await wait(()=>!__kiosco.G.lock.size);
  };
  await move(moves[0]);const before=await snapshot();await send('Page.reload');await wait(()=>!!window.__kiosco);
  await evaluate(()=>document.querySelector('#btnAv').click());
  await wait(()=>!!document.querySelector('#map:not(.off) .lvl[data-n="1"]'));
  await evaluate(()=>document.querySelector('#mapScroll .lvl[data-n="1"]').click());await ready();
  await wait(()=>!__kiosco.G.resumeReplay);assert.deepEqual(await snapshot(),before);
  await evaluate(()=>document.querySelector('#btnRetry').click());assert.equal(await evaluate(()=>!!document.querySelector('[data-a="restart"]')&&/1 vida/.test(document.querySelector('#modal').textContent)),true);await evaluate(()=>document.querySelector('#modal [data-a="close"]').click());assert.deepEqual(await snapshot(),before);
  await evaluate(()=>document.querySelector('#btnRetry').click());await evaluate(()=>document.querySelector('[data-a="restart"]').click());await ready();assert.equal(await evaluate(()=>__kiosco.VIDAS.n),before.lives-1);assert.equal(await evaluate(()=>__kiosco.G.used),0);
  for(const m of moves)await move(m);await wait(()=>__kiosco.G.won&&(!__kiosco.G.presentation||__kiosco.G.presentation.disposed)&&!document.querySelector('#modal').classList.contains('off'));
  assert.equal(await evaluate(()=>!!document.querySelector('.mastery-result,.journey-goal,[data-a="improve"]')),false);assert.equal(await evaluate(()=>document.querySelectorAll('#modal [data-a]').length),2);
  await evaluate(()=>document.querySelector('#modal [data-a="map"]').click());
  const map = await evaluate(() => {
    const panel = document.querySelector('#mapScroll');
    return { groups: panel.querySelectorAll('.journey-barrio[data-barrio]').length, headings: panel.querySelectorAll('h2.journey-summary').length,
      levels: panel.querySelectorAll('.lvl').length, current: [...panel.querySelectorAll('.lvl[aria-current="step"]')].map(e => +e.dataset.n),
      redundant: !!panel.querySelector('details,summary,.journey-overview,#journeyContinue,.mastery-goal,.journey-goal,.journey-objective,[data-journey-improve]') };
  });
  assert.deepEqual(map, { groups: 8, headings: 8, levels: 80, current: [2], redundant: false });
  await evaluate(()=>document.querySelector('#mapScroll .lvl[data-n="1"]').click());await ready();assert.equal(await evaluate(()=>__kiosco.G.n),1);
  checks.push('La ficha de nivel retoma el estado guardado. Reiniciar se cancela sin costo o cobra una vida al confirmar. El resultado abre el mapa y permite repetir un nivel.');
  await evaluate(()=>document.querySelector('#btnCfg').click());
  const volumes=()=>evaluate(()=>({vs:__kiosco.SND.C.vs,vm:__kiosco.SND.C.vm}));
  const original=await volumes();
  await evaluate(()=>{document.querySelector('#sfxOn').click();document.querySelector('#sfxOn').click();});
  assert.deepEqual(await volumes(),original);
  await evaluate(()=>{const v=document.querySelector('#musVol');v.value='60';v.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.equal(await evaluate(()=>document.querySelector('#musOn').checked),true);
  await evaluate(()=>document.querySelector('#modal [data-a="close"]').click());await send('Page.reload');await wait(()=>!!window.__kiosco);
  assert.deepEqual(await volumes(),{vs:original.vs,vm:.6});
  checks.push('Los volúmenes se conservan al silenciar y se actualizan al mover el control, incluso al recargar. La ayuda conserva la partida.');
  fs.writeFileSync(path.join(output,'simplificacion-mediciones.json'),JSON.stringify({date:new Date().toISOString(),version:require('../package.json').version,method:'DOM y eventos en perfil temporal; fixtures para presentación; sin capturas ni entrada del escritorio',samples},null,2));
}
module.exports={run};
