/* Entrada real CDP en la página headless propia: mouse/arrastre/touch, nunca entrada del escritorio. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const movePoints=([a,sa,b,sb])=>{
  const g=__kiosco.G,item=g.sh[a].f[sa];
  const el=[...document.querySelectorAll('#board>.it')].find(e=>e.it===item&&e.layer===0);
  const target=g.shelfEls[b];
  if(!el||!target)throw Error('Falta producto/destino');
  const r=el.getBoundingClientRect(),t=target.getBoundingClientRect();
  // El centro de la ranura sigue la escala real de la góndola en pantalla.
  const {pad,iw,shelfW}=g.geo;
  return{from:{x:r.left+r.width/2,y:r.top+r.height/2},
    to:{x:t.left+t.width*(pad+(sb+.5)*iw)/shelfW,y:t.top+t.height/2},used:g.used};
};
async function clickPoint(send,p){await send('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',buttons:1,clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',buttons:0,clickCount:1});}
async function run({evaluate,wait,send,checks,output}) {
  const results=[];
  async function seed(){
    await evaluate(()=>{if(__kiosco.G){__kiosco.G.over=true;__kiosco.G.resultHandled='qa-reset';}__kiosco.RESUME.clear();__kiosco.VIDAS.sinCobro();localStorage.clear();sessionStorage.clear();localStorage.setItem('kiosco-cuenta-prueba','aso');localStorage.setItem('kiosco-p12',JSON.stringify({best:{},open:1,tut:true,avIntro:true,vistas:{}}));localStorage.setItem('kiosco-sonido',JSON.stringify({sfx:false,mus:false,vs:.8,vm:.5}));});
    await send('Page.reload');await wait(()=>!!window.__kiosco);await evaluate(()=>__kiosco.PROC.play(true));await wait(()=>__kiosco.G?.geo&&!__kiosco.G.cuenta&&document.querySelector('#modal').classList.contains('off'));
  }
  const mouseClick=p=>clickPoint(send,p);
  const touch=async p=>{await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y,id:1,radiusX:4,radiusY:4,force:1}]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});};
  for(const mode of ['mouse','drag','touch','touch-drag']) {
    await send('Emulation.setTouchEmulationEnabled',{enabled:mode.startsWith('touch'),maxTouchPoints:1});await seed();
    const moves=await evaluate(()=>__kiosco.CAMPAIGN.solution(1)),lives=await evaluate(()=>__kiosco.VIDAS.n);
    for(const move of moves){
      const points=await evaluate(movePoints,move);
      if(mode==='touch-drag'){
        const point=p=>[{x:p.x,y:p.y,id:1,radiusX:4,radiusY:4,force:1}];
        await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:point(points.from)});
        await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:point({x:points.from.x+20,y:points.from.y})});
        assert.equal(await evaluate(()=>!!document.querySelector('#board>.it.drag')),false,'Un temblor de 20px no debe iniciar el arrastre');
        assert.equal(await evaluate(()=>__kiosco.G.used),points.used);
        for(const k of [.3,.7,1])await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:point({x:points.from.x+(points.to.x-points.from.x)*k,y:points.from.y+(points.to.y-points.from.y)*k})});
        await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      }else if(mode==='drag'){
        await send('Input.dispatchMouseEvent',{type:'mousePressed',x:points.from.x,y:points.from.y,button:'left',buttons:1,clickCount:1});
        for(const k of [.25,.5,.75,1])await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:points.from.x+(points.to.x-points.from.x)*k,y:points.from.y+(points.to.y-points.from.y)*k,button:'left',buttons:1});
        await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:points.to.x,y:points.to.y,button:'left',buttons:0,clickCount:1});
      }else{const click=mode==='touch'?touch:mouseClick;await click(points.from);assert.equal(await evaluate(()=>!!__kiosco.G.sel),true,'Debe seleccionar con '+mode);await click(points.to);}
      await wait(()=>!__kiosco.G.lock.size);assert.equal(await evaluate(()=>__kiosco.G.used),points.used+1,'Movimiento con '+mode);
    }
    await wait(()=>__kiosco.G.won&&document.querySelector('#modal').querySelector('#rRow')&&(!__kiosco.G.presentation||__kiosco.G.presentation.disposed));
    const result=await evaluate(()=>({won:__kiosco.G.won,used:__kiosco.G.used,lives:__kiosco.VIDAS.n,done:__kiosco.PROC.S.done[1]}));assert.equal(result.used,moves.length);assert.equal(result.lives,lives);results.push({mode,...result});
  }
  await send('Emulation.setTouchEmulationEnabled',{enabled:false});
  fs.writeFileSync(path.join(output,'entrada-nativa.json'),JSON.stringify({method:'Input CDP sólo dentro del proceso headless temporal',results},null,2));
  checks.push('Mouse, arrastre, dos toques y arrastre táctil CDP completan el nivel con dos movimientos y vidas intactas; un temblor de 20px no inicia arrastre');
}
module.exports={run,movePoints,clickPoint};
