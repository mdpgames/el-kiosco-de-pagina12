/* El Diario conserva los costos y movimientos al volver a abrir la partida. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
async function run({evaluate,wait,send,checks,output}) {
  await evaluate(()=>{if(__kiosco.G){__kiosco.G.over=true;__kiosco.G.resultHandled='qa-reset';}__kiosco.RESUME.clear();__kiosco.VIDAS.sinCobro();localStorage.clear();sessionStorage.clear();const fecha=__kiosco.APP.hoy(),L={...__kiosco.CAMPAIGN.get(1),n:1,fecha,ver:'v2',rulesVersion:'daily-score-v1',moves:5,s3:2,s2:3,pts:100};localStorage.setItem('kiosco-dia',JSON.stringify({fecha,jugadas:[],L}));localStorage.setItem('kiosco-cuenta-prueba','aso');localStorage.setItem('kiosco-p12',JSON.stringify({best:{},open:1,tut:true,avIntro:true,vistas:{}}));localStorage.setItem('kiosco-sonido',JSON.stringify({sfx:false,mus:false,vs:.8,vm:.5}));});
  const ready=()=>wait(()=>!!__kiosco.G?.geo&&!__kiosco.G.cuenta&&!__kiosco.G.lock.size&&document.querySelector('#modal').classList.contains('off'));
  const reload=async()=>{await send('Page.reload');await wait(()=>!!window.__kiosco);await evaluate(()=>document.querySelector('#btnDia').click());await ready();};
  const state=()=>evaluate(()=>({board:JSON.stringify(__kiosco.compact()),used:__kiosco.G.used,score:__kiosco.G.score,pen:__kiosco.G.pen,hints:__kiosco.G.hints,undos:__kiosco.G.undos,hist:JSON.stringify(__kiosco.G.hist),box:JSON.stringify(__kiosco.G.box||[]),paid:JSON.stringify(__kiosco.G.paidHint||null),revision:__kiosco.G.boardRevision,lives:__kiosco.VIDAS.n,version:__kiosco.G.L.ver}));
  await reload();
  const confirm = async (id, action, explanation) => {
    const before = await state();
    for (const choice of ['close', action]) {
      await evaluate(id => document.querySelector(id).click(), id);
      await wait(() => !document.querySelector('#modal').classList.contains('off'));
      assert.match(await evaluate(() => document.querySelector('#modal p').textContent), explanation);
      assert.deepEqual(await state(), before, 'Abrir la confirmación conserva la partida');
      await evaluate(choice => document.querySelector('#modal [data-a="' + choice + '"]').click(), choice);
      if (choice === 'close') assert.deepEqual(await state(), before, 'Cancelar conserva la partida');
    }
  };
  const initial = await state();
  await confirm('#btnHint', 'pistaok', /cuesta 100 puntos/);
  await wait(()=>__kiosco.G.pen===100&&!__kiosco.G.hintPending&&!!__kiosco.G.paidHint);
  const paid=await state();
  assert.equal(paid.hints,initial.hints-1);
  assert.equal(paid.used,initial.used);
  assert.equal(JSON.parse(paid.paid).mv.length,4);
  await reload();
  assert.deepEqual(await state(),paid,'Recargar conserva la pista, su costo y los contadores');
  assert.doesNotMatch(await evaluate(()=>document.querySelector('#btnHint').textContent),/Repetir pista/i);
  const move=async m=>{
    assert.equal(await evaluate(m=>__kiosco.doMove(...m,'tap'),m),true);
    await wait(()=>!__kiosco.G.lock.size);
  };
  const moves=await evaluate(()=>__kiosco.CAMPAIGN.solution(1));await move(moves[0]);const moved=await state();assert.equal(moved.used,1);await reload();assert.deepEqual(await state(),moved,'Un movimiento y la caja/historial deben persistir');
  await confirm('#btnUndo', 'undook', /y recuperás el movimiento/);
  const undone=await state();assert.equal(undone.used,0);assert.equal(undone.undos,paid.undos);assert.equal(undone.pen,100);await reload();assert.deepEqual(await state(),undone,'Deshacer en Diario conserva el historial y el estado al recargar');
  for(const m of moves)await move(m);
  await wait(()=>__kiosco.G.won&&!document.querySelector('#modal').classList.contains('off')&&(!__kiosco.G.presentation||__kiosco.G.presentation.disposed));
  const result=await evaluate(()=>__kiosco.DIA.resultData());assert.equal(result.attempt.points,160);assert.equal(result.attempt.medal,'gold');assert.equal(await evaluate(()=>__kiosco.VIDAS.n),paid.lives);
  fs.writeFileSync(path.join(output,'diario-reanudacion-real.json'),JSON.stringify({fixture:'Fecha actual, composición explícita del nivel1 para probar guardado; no es la góndola pública de esa fecha.',paid,moved,undone,result},null,2));
  checks.push('El Diario confirma Pista y Deshacer. Cancelar conserva la partida, la pista descuenta 100 puntos y Deshacer recupera el movimiento. Recargar conserva caja, historial y puntos.');
}
module.exports={run};
