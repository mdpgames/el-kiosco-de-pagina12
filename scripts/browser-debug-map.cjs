'use strict';
const assert = require('node:assert/strict');
const C = require('../src/campaign.js');

async function run({ evaluate, wait, size, photo, checks }) {
  // Perfil temporal de la prueba. Una victoria previa otorga diez segundos al 6.
  await evaluate(() => {
    localStorage.setItem('kiosco-p12', JSON.stringify({open:6,tut:true,avIntro:true,vistas:{}}));
    localStorage.setItem('kiosco-proc', JSON.stringify({n:6,done:{1:3,2:2,3:1,4:3,5:3},D:.99,effP:1.85,recent:[60,63],fails:3}));
    localStorage.setItem('kiosco-debug-v1:kiosco-proc', JSON.stringify({n:78,done:{77:3},D:.01}));
    location.reload();
  });
  await wait(()=>window.__kiosco?.proc.n===6 && !__kiosco.DBG.mapa);
  const click = sel => evaluate(s=>document.querySelector(s).click(),sel);
  const ready = async n => {
    await wait(()=>{
      if(!window.__kiosco)return false;
      const tip=document.querySelector('#tutNext');
      if(!document.querySelector('#modal').classList.contains('off') && tip){tip.click();return false;}
      const g=__kiosco.G;
      return !!g?.geo && !g.cuenta && !g.over && !g.lock.size && !document.querySelector('#game').classList.contains('off');
    },18000);
    assert.equal(await evaluate(()=>__kiosco.G.n),n);
  };
  const map = () => wait(()=>window.__kiosco && !document.querySelector('#map').classList.contains('off'));
  // Con el reloj en marcha, salir pide confirmación aunque no haya jugadas.
  const leave = async () => {
    await click('#btnMap');
    await wait(()=>!!document.querySelector('#salirOk') || !document.querySelector('#map').classList.contains('off'));
    await evaluate(()=>document.querySelector('#salirOk')?.click());
    await map();
  };
  const data=()=>evaluate(()=>['kiosco-proc','kiosco-av-continuar','kiosco-debug-v1:kiosco-proc'].map(k=>localStorage.getItem(k)));
  await click('#btnAv');await map();
  assert.equal(await evaluate(()=>document.querySelector('#mapDebug').getBoundingClientRect().height>0 && document.querySelector('[data-n="80"]').disabled),true);
  await photo('01-aventura');
  await click('#mapScroll [data-n="6"]');await ready(6);
  assert.equal(await evaluate(()=>__kiosco.G.L.seconds),C.get(6).seconds+10);
  await evaluate(m=>__kiosco.doMove(...m,'tap'),C.solution(6)[0].slice(0,4));
  await wait(()=>!!__kiosco.RESUME.data() && !__kiosco.G.lock.size);
  await evaluate(()=>location.reload());
  await wait(()=>!!window.__kiosco?.RESUME.data() && !__kiosco.G);
  await click('#btnAv');await map();
  const before=await data();
  assert.ok(before.every(Boolean));
  const lives=await evaluate(()=>__kiosco.VIDAS.n);
  await click('#mapDebug');
  await wait(()=>window.__kiosco?.DBG.mapa===true);await map();
  const clocks=await evaluate(()=>Array.from(document.querySelectorAll('#mapScroll .lvl:enabled'),b=>b.querySelector('.play-label').textContent));
  assert.deepEqual(clocks,C.numbers.map(n=>{const s=C.get(n).seconds;return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}));
  assert.deepEqual(await evaluate(()=>[__kiosco.proc.n,__kiosco.proc.D,__kiosco.RESUME.data(),__kiosco.PROC.journey().won]),[1,.45,null,0]);
  checks.push('Los 80 niveles están disponibles y muestran sus relojes base, sin importar el avance normal ni las pruebas guardadas.');
  for(const [w,h] of [[320,568],[844,390],[1366,768],[390,844]]){
    await size(w,h);await photo('02-debug-'+w);
    const inView=await evaluate(()=>['#debugLevel','#debugLevelForm button','#exitMapDebug'].every(s=>{
      const b=document.querySelector(s).getBoundingClientRect();return b.left>=0 && b.right<=innerWidth+1 && b.height>0;
    }));
    assert.ok(inView,'Controles visibles a '+w);
  }
  const jump = n=>evaluate(k=>{const el=document.querySelector('#debugLevel');el.value=k;el.form.requestSubmit();},n);
  for(const k of [0,81,1.1,'']){await jump(k);assert.equal(await evaluate(()=>!!__kiosco.G),false);}
  const selected=await evaluate(()=>{
    const el=document.querySelector('#debugLevel');
    el.value=80;el.dispatchEvent(new Event('input'));
    return document.querySelector('#debugNote').textContent;
  });
  assert.equal(selected,'26 estantes · 123 productos · 6:25');
  await photo('02-eleccion-80');
  await jump(80);await ready(80);
  assert.deepEqual(await evaluate(()=>[__kiosco.G.L.seconds,__kiosco.G.L.rewardClock,__kiosco.G.L.shelves.length,__kiosco.G.elapsedMs<2000]),[385,C.get(80).rewardClock,26,true]);
  await photo('03-nivel-80');
  await leave();
  await click('#mapScroll [data-n="5"]');await ready(5);
  await evaluate(async moves=>{
    for(const m of moves) {
      if(__kiosco.doMove(...m,'tap')===false)throw Error('Fallo en jugada de prueba');
      while(__kiosco.G.lock.size)await new Promise(r=>setTimeout(r,10));
    }
  },C.solution(5).map(m=>m.slice(0,4)));
  await wait(()=>!!document.querySelector('#modal [data-a="next"]'));
  assert.match(await evaluate(()=>document.querySelector('#modal').textContent),/Nivel de prueba. El resultado no se guarda/);
  await click('#modal [data-a="next"]');await ready(6);
  assert.equal(await evaluate(()=>__kiosco.G.L.seconds),C.get(6).seconds);
  await evaluate(()=>{const g=__kiosco.G;g.used=1;g.elapsedMs=g.L.seconds*1000;__kiosco.CLOCK.pulse();});
  await wait(()=>!!document.querySelector('#modal [data-a="retry"]'));
  await click('#modal [data-a="retry"]');await ready(6);
  assert.deepEqual(await evaluate(()=>[__kiosco.G.L.seconds,__kiosco.proc.fails,__kiosco.PROC.journey().won]),[C.get(6).seconds,0,0]);
  checks.push('Ingreso numérico, límites, nivel 80, victoria del 5, avance al 6 y reintento sin aumentos del reloj.');
  await leave();
  assert.deepEqual(await data(),before);
  await click('#exitMapDebug');
  await wait(()=>window.__kiosco?.DBG.mapa===false && __kiosco.proc.n===6);await map();
  assert.deepEqual(await data(),before);
  assert.deepEqual(await evaluate(()=>[__kiosco.VIDAS.n,__kiosco.RESUME.data()?.n,document.querySelector('[data-n="80"]').disabled]),[lives,6,true]);
  await photo('04-regreso');
  checks.push('La salida conserva el nivel 6 en curso, vidas, estrellas, candados y datos anteriores del panel de pruebas.');
}
module.exports={run};
