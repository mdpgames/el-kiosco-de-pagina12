'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Perfiles y tableros de prueba locales. El Diario usa la misma composición en
// todos los tamaños para comparar los umbrales y ensayar un puntaje de 4 cifras.
async function run({ evaluate, wait, size, photo, checks, output }) {
  const samples = [];
  const ready = () => wait(() => __kiosco.G?.geo && !__kiosco.G.cuenta && !__kiosco.G.lock.size && document.querySelector('#modal').classList.contains('off'));
  async function inspect(label, capture) {
    const result = await evaluate(async () => {
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const screen = document.querySelector('.screen:not(.off)');
      const visible = el => el && el.offsetWidth && el.offsetHeight && getComputedStyle(el).visibility !== 'hidden';
      const elements = selector => [...screen.querySelectorAll(selector)].filter(visible);
      const errors = [], measured = {};
      const bounds = el => {
        const r = el.getBoundingClientRect();
        return [r.left,r.top,r.right,r.bottom].map(Math.round);
      };
      const overlap = (a,b) => Math.min(a[2],b[2]) > Math.max(a[0],b[0])+1 && Math.min(a[3],b[3]) > Math.max(a[1],b[1])+1;
      const blocks = elements('.modebtn,.vidabox,.stat,.bottom button,.top button,.tips>.bubble,.order,.tutbox');
      blocks.forEach((el,i) => {
        const rect = bounds(el), name = el.id || el.className;
        measured[name] = rect;
        if(rect[0]<-1 || rect[1]<-1 || rect[2]>innerWidth+1 || rect[3]>innerHeight+1) errors.push(name+' fuera de pantalla');
        for(const other of blocks.slice(i+1)) if(overlap(rect,bounds(other))) errors.push(name+' encima de '+(other.id||other.className));
        if(el.matches('.stat,.bottom button')) {
          for (const text of el.querySelectorAll('.k,.v,.lbl')) {
            const t = bounds(text);
            if(t[0]<rect[0]+3 || t[1]<rect[1]+2 || t[2]>rect[2]-3 || t[3]>rect[3]-2) errors.push(name+' sin margen para '+text.textContent);
            if(Math.abs(t[0]+t[2]-rect[0]-rect[2])>3) errors.push(name+' descentrado');
          }
        }
      });
      for (const el of elements('.shutter:not(.open) .tag')) {
        if (getComputedStyle(el).backgroundColor !== 'rgba(0, 0, 0, 0)') errors.push('Recuadro en persiana');
      }
      const medals = elements('.mk.med');
      if(medals.length) {
        const colors = medals.map(m=>getComputedStyle(m.querySelector('circle')).fill);
        if(new Set(colors).size!==3 || medals.some(m=>getComputedStyle(m.querySelector('b')).backgroundColor!=='rgba(0, 0, 0, 0)')) errors.push('Medallas sin color');
      }
      if(elements('#rachaNote,.action-cost').length) errors.push('Texto extra en botones');
      const menu=screen.querySelector('.menu');
      if(menu && bounds(menu)[3]>innerHeight-10) errors.push('Menú pegado al borde');
      // El área visible de cada producto de reserva debe quedar entera encima del frente.
      const fronts=elements('.it:not(.back,.back2,.deep)');
      const backs=elements('.it.back,.it.back2');
      for (const back of backs) {
        const nearer=[...fronts,...backs].filter(e=>e.shelf===back.shelf && e.slot===back.slot && e.layer<back.layer);
        if(nearer.some(e=>overlap(bounds(e),bounds(back))))errors.push('Reserva tapada en estante '+back.shelf);
      }
      return {width:innerWidth, height:innerHeight, errors, measured};
    });
    samples.push({label,...result});
    if(capture) await photo(label+'-'+result.width+(result.height===480?'-bajo':''));
  }
  await evaluate(() => {
    Object.assign(__kiosco.P, {tut:true,avIntro:true,vistas:{persiana:true,envuelto:true,rotativa:true,caja:true,pedido:true,caramelo:true,atras:true,reverso:true,vuelto:true}});
    __kiosco.VIDAS.poner(2);
  });
  for(const [w,h] of [[320,480],[320,568],[360,640],[390,844],[412,915],[667,375],[844,390],[1024,600],[1366,768],[1920,1080]]) {
    const capture = [320,390,667,1366].includes(w);
    await size(w,h);
    await evaluate(()=>{ if(__kiosco.G) __kiosco.G.over=true; __kiosco.HOME.show(); });
    await inspect('inicio',capture);
    for(const n of [4,8,9,41,65,80,0,-1]) {
      await evaluate(n=>{
        const api=__kiosco;
        if(n>0) api.startLevel(n,true,api.CAMPAIGN.get(n),'av');
        else {
          const board={...api.CAMPAIGN.get(n<0?32:11),moves:24,par:14,s2:21,s3:17};
          api.startLevel(1,true,board,'dia');
          api.G.score=1350;
          api.relayout();
        }
      },n);
      await ready();
      await inspect(n>0?'nivel-'+n:n<0?'diario-rotativa':'diario',capture && (w===390 || [4,41,80].includes(n)));
    }
  }
  await size(390,844);
  await evaluate(()=>__kiosco.TUT.run(()=>__kiosco.HOME.show(),false));
  await wait(()=>!!document.querySelector('.tutbox')); await ready();
  await inspect('tutorial',true);
  fs.writeFileSync(path.join(output,'medidas.json'),JSON.stringify(samples,null,2));
  const issues = samples.filter(m=>m.errors.length).map(m=>[m.label,m.width,m.errors]);
  assert.deepEqual(issues,[]);
  checks.push('Inicio, filas de reserva, vidas, controles, medallas y persianas en diez tamaños. Tutorial en vertical.');
  await evaluate(()=>{
    document.querySelector('#game .bottom button:not([hidden])').click();
    localStorage.setItem('kiosco-cuenta-prueba','free');
    __kiosco.VIDAS.sync(); __kiosco.VIDAS.poner(3);
  });
  const play=async n=>{
    await evaluate(async n=>{
      const k=__kiosco;
      k.RESUME.clear(); k.PROC.ir(n); await k.PROC.play(true);
    },n);
    await ready();
    assert.equal(await evaluate(()=>__kiosco.G.n),n);
  };
  const move=async m=>{
    assert.ok(await evaluate(m=>__kiosco.doMove(...m,'tap'),m));
    await wait(()=>!__kiosco.G.lock.size);
  };
  const result=async name=>{
    await wait(()=>__kiosco.G.over && !document.querySelector('#modal').classList.contains('off') && !!document.querySelector('#rRow'));
    await photo(name);
    return evaluate(()=>document.querySelector('#modal').innerText);
  };
  await size(320,480); await play(1);
  const moves=await evaluate(()=>__kiosco.G.L.moves);
  for(let i=0;i<moves;i++) await move(i%2?[1,2,0,0]:[0,0,1,2]);
  const loss=await result('derrota-320');
  assert.match(loss,/Perdiste una vida\. Te quedan: 2\./);
  assert.doesNotMatch(loss,/Esta no cuenta|productos para vaciar/);
  assert.equal(await evaluate(()=>__kiosco.VIDAS.n),2);
  for(const n of [5,10]){
    await size(390,844);await play(n);
    const path=await evaluate(n=>__kiosco.CAMPAIGN.starSolution(n),n);
    for(const m of path) await move(m);
    const text=await result('victoria-'+n+'-390');
    assert.match(text,n===5?/Ganaste 2 movimientos extra para el nivel 6\./:/Terminaste los 10 niveles gratuitos de Aventura\./);
    if(n===5)assert.equal(await evaluate(()=>__kiosco.PROC.S.cur.moves-__kiosco.CAMPAIGN.get(6).moves),2);
    assert.equal(await evaluate(()=>__kiosco.VIDAS.n),2);
  }
  checks.push('Cuenta gratuita pierde exactamente una vida, gana dos movimientos para el nivel 6 y llega al fin del tramo gratuito.');
}
module.exports={run};
