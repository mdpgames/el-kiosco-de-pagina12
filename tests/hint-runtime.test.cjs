'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const KE = require('../src/engine.js'), searchHint = require('../src/hint-search.js');
const runtime = fs.readFileSync(path.join(__dirname,'../src/hint-runtime.js'),'utf8');
const from = [1,0,0,2], win = [from];

function sandbox({blocked=false,reference=null}={}) {
  const state = {g:0,m:0,cols:1,rows:2,goal:null,sh:[
    {f:['mate','mate',null],k:0,b:[]},{f:['mate',null,null],k:0,b:[]}
  ]};
  const workers=[],released=[],done=[],reasons=[],timers=new Map();
  let serial=0,valid=true;
  const piece={t:'mate',id:3};
  const rect=(x,y,w,h)=>({width:w,height:h,left:x,top:y,right:x+w,bottom:y+h});
  const board={clientHeight:200,getBoundingClientRect:()=>rect(0,0,150,200)};
  const origin={isConnected:true,it:piece,shelf:1,slot:'0',layer:0,getBoundingClientRect:()=>rect(1,135,48,50)};
  const G={mode:'av',n:1,nb:0,off:0,L:{campaignVersion:1},geo:{W:150,clip:0,pad:0,iw:50,ih:50,plank:16},
    sh:[{f:[{t:'mate'},{t:'mate'},null]},{f:[piece,null,null]}],
    shelfEls:[0,1].map(i=>({isConnected:true}))};
  class Worker {
    constructor(){if(blocked)throw Error('Worker no disponible');workers.push(this);}
    postMessage(msg){this.request=msg;}
    terminate(){this.closed=true;}
    answer(data){this.onmessage({data});}
  }
  const ctx={G,KE,Worker,Blob,searchHint,innerWidth:150,innerHeight:200,Z:1,els:new Map([[3,origin]]),
    $:s=>s==='#board'?board:{textContent:''},isOpen:()=>true,HINT_UI:{notice(){}},
    shelfRect:i=>({x:0,y:i*100,w:150,h:100}),CAMPAIGN:{version:2,forVersion:v=>v===1?{solution:()=>reference}:null},
    URL:{createObjectURL:()=>String(++serial),revokeObjectURL:url=>released.push(url)},
    setTimeout:(fn,ms)=>{timers.set(++serial,{fn,ms});return serial;},clearTimeout:id=>timers.delete(id)};
  ctx.cintaAlDia ??= () => {};
  const api=vm.runInNewContext(runtime+'\nHINTS;',ctx);
  const request=(budget=1,repeat=null)=>api.prepare(state,budget,repeat,()=>valid,(mv,reason)=>{done.push(mv);reasons.push(reason);});
  return {api,workers,released,origin,done,reasons,timers,G,request,stale(){valid=false;}};
}

test('cancelar una pista termina el Worker e ignora su respuesta tardía aun con otro pedido activo',()=>{
  const h=sandbox();h.request();h.api.cancel();h.request();
  h.workers[0].answer(win);assert.deepEqual(h.done,[]);
  h.workers[1].answer(win);h.workers[1].answer(win);
  assert.deepEqual(h.done,[from]);assert(h.workers.every(w=>w.closed));assert.equal(h.released.length,2);assert.equal(h.timers.size,0);
});
test('una respuesta que no gana, ilegal, vencida o más larga que el presupuesto se descarta',()=>{
  for(const candidate of [null,[],[[0,0,1,1]],[[1,0,0,1]],[from,from],[[0,0,99,0]],[[0,'0',1,2]]]){
    const h=sandbox();h.request();h.workers[0].answer(candidate);assert.deepEqual(h.done,[null]);
  }
  const h=sandbox();h.request();h.stale();h.workers[0].answer(win);assert.deepEqual(h.done,[null]);
});
test('si el Worker está bloqueado o vence sólo sirve una ruta conocida y comprobada',()=>{
  for(const blocked of [true,false])for(const reference of [win,null,[[1,0,1,2]]]){
    const h=sandbox({blocked,reference});h.request();
    if(!blocked)[...h.timers.values()].find(x=>x.ms===5000).fn();
    assert.deepEqual(h.done,[reference===win?from:null]);assert.equal(h.released.length,1);assert.equal(h.timers.size,0);
  }
  const hidden=sandbox({blocked:true,reference:win});hidden.G.sh[1].f[0].w=true;hidden.request();assert.deepEqual(hidden.done,[null]);
});
test('un sprite caído fuera del tablero o un hueco oculto no habilitan un cobro al terminar la búsqueda',()=>{
  for(const breakView of [h=>h.origin.isConnected=false,h=>h.origin.getBoundingClientRect=()=>({width:48,height:50,left:-80,right:-32,top:135,bottom:185}),h=>h.G.shelfEls[0].isConnected=false,h=>h.G.geo.W=148]){
    const h=sandbox();h.request();breakView(h);h.workers[0].answer(win);
    for(let i=0;i<15&&h.timers.size;i++)[...h.timers.values()][0].fn();
    assert.deepEqual(h.done,[null]);assert.equal(h.timers.size,0);
  }
});
test('repetir verifica nuevamente la presentación, sin abrir otro Worker',()=>{
  const h=sandbox();h.request(1,from);assert.deepEqual(h.done,[from]);assert.equal(h.workers.length,0);
});

test('distingue margen, búsqueda vacía, ruta inválida, Worker bloqueado, timeout y posición obsoleta',()=>{
  const empty=sandbox();empty.request(0);assert.deepEqual(empty.reasons,['budget']);
  const none=sandbox();none.request();none.workers[0].answer(null);assert.deepEqual(none.reasons,['no-route']);
  const bad=sandbox();bad.request();bad.workers[0].answer([[0,0,1,1]]);assert.deepEqual(bad.reasons,['invalid-route']);
  const blocked=sandbox({blocked:true});blocked.request();assert.deepEqual(blocked.reasons,['worker-unavailable']);
  const late=sandbox();late.request();[...late.timers.values()].find(x=>x.ms===5000).fn();assert.deepEqual(late.reasons,['worker-timeout']);
  const shifted=sandbox();shifted.request();shifted.stale();shifted.workers[0].answer(win);assert.deepEqual(shifted.reasons,['stale']);
});
