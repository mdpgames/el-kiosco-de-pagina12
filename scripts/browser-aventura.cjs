// Controles e indicaciones sobre tableros reales en el motor web del juego.
'use strict';
const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
async function run({evaluate,wait,size,send,checks,output}) {
  await evaluate(()=>{if(__kiosco.G){__kiosco.G.over=true;__kiosco.G.resultHandled='fixture';} __kiosco.RESUME.clear();__kiosco.VIDAS.sinCobro();localStorage.clear();sessionStorage.clear();localStorage.setItem('kiosco-cuenta-prueba','aso');localStorage.setItem('kiosco-p12',JSON.stringify({best:{},tut:true,avIntro:true,vistas:{atras:true,reverso:true,vuelto:true,rotativa:true,caja:true,envuelto:true,persiana:true,pedido:true,caramelo:true}}))});
  await send('Page.reload');await wait(()=>!!window.__kiosco);
  const samples=[];
  for(const [w,h,n] of [[320,480,1],[390,844,32],[360,640,58],[844,390,61],[1366,768,79],[390,844,80]]){
    await size(w,h);
    await evaluate(async n=>{const k=__kiosco;if(k.G){k.G.over=true;k.G.resultHandled='fixture';}k.RESUME.clear();k.VIDAS.sinCobro();k.PROC.ir(n);await k.PROC.play();await document.fonts.ready},n);
    await wait(()=>!!__kiosco.G?.geo&&!__kiosco.G.cuenta&&!__kiosco.G.lock.size&&document.querySelector('#modal').classList.contains('off'));
    await evaluate(()=>new Promise(r=>setTimeout(r,320)));
    const screen=await evaluate(()=>{
      const g=__kiosco.G, $=s=>document.querySelector(s),bar=$('#board').getBoundingClientRect();
      const buttons=[...document.querySelectorAll('#game .bottom button:not([hidden])')].map(e=>{const r=e.getBoundingClientRect(),t=e.querySelector('.lbl').getBoundingClientRect();return {id:e.id,w:r.width,h:r.height,fit:t.width<r.width&&t.left>=0&&t.right<=innerWidth&&r.bottom<=innerHeight+1&&r.top>=0,overlap:Math.min(r.right,bar.right)>Math.max(r.left,bar.left)&&Math.min(r.bottom,bar.bottom)>Math.max(r.top,bar.top)}});
      return {n:g.n,buttons,used:g.used,hints:g.hints,lives:__kiosco.VIDAS.n,order:$('#hOrder').hidden?null:$('#hOrderN').textContent,goal:g.goal?.n||0,belt:g.nb};
    });
    fs.writeFileSync(path.join(output,'av-'+n+'-'+w+'.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
    assert.equal(screen.n,n);assert.deepEqual(screen.buttons.map(b=>b.id),['btnRetry','btnUndo','btnHint']);
    assert.ok(screen.buttons.every(b=>b.fit&&!b.overlap&&b.h>=43.9),JSON.stringify(screen));
    if(screen.goal)assert.equal(screen.order.replace(/\s/g,''),'0/'+screen.goal);
    await evaluate(()=>document.querySelector('#btnHint').click());
    await wait(()=>!!document.querySelector('[data-a="pistaok"]'));
    await evaluate(()=>document.querySelector('[data-a="pistaok"]').click());
    await wait(()=>!__kiosco.G.hintPending,12000);
    const after=await evaluate(()=>{const k=__kiosco,g=k.G;document.querySelector('#btnHint').click();return {shown:g.hintShown,used:g.used,hints:g.hints,mv:g.paidHint?.mv,lives:k.VIDAS.n,marked:document.querySelectorAll('#board .it.hint').length,dest:document.querySelectorAll('#board .shelf.hintdest').length,pending:g.hintPending}});
    assert.ok(after.shown&&!after.pending&&after.marked===1&&after.dest===1,JSON.stringify({n,after}));
    assert.equal(after.used,screen.used+1);assert.equal(after.hints,screen.hints-1);assert.equal(after.lives,screen.lives);
    samples.push({w,h,screen,after});
  }
  fs.writeFileSync(path.join(output,'pistas.json'),JSON.stringify(samples,null,2));
  checks.push('Seis tableros con pista válida, coste único, controles íntegros y vidas intactas, incluidos 58, 79 y 80.');
}
module.exports={run};
