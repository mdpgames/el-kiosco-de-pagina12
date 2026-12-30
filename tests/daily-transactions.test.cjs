'use strict';
const {test} = require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const CAMPAIGN=require('./fixtures/nivel-chico.cjs'),KE=require('../src/engine');
const source=name=>fs.readFileSync(path.join(__dirname,'../src',name+'.js'),'utf8');
const api=vm.runInNewContext(source('daily-save')+'\nDAILY_SAVE',{KE});
const clone=x=>JSON.parse(JSON.stringify(x));
const date='2026-12-17';
const timed=(n,fecha)=>({...CAMPAIGN.get(n),fecha,ver:'v3',generatorVersion:3,pts:100,seconds:180,rulesVersion:'daily-time-v1'});
const L=timed(1,date);
function start(L){
  let id=0;const wrapped=new Set(L.wrap.map(t=>t.join(':')));
  const sh=L.shelves.map((x,i)=>{
    const row=(r,j)=>r.map((t,k)=>t?{id:id++,t,w:wrapped.has([i,j,k].join(':'))}:null);
    return {f:row(x.f,0),b:x.b.map((r,j)=>row(r,j+1)),k:x.k,belt:!!x.belt};
  });
  return {sh,m:0,g:0,used:0,elapsedMs:0,pen:0,undos:3,boardRevision:0,hist:[],score:0,box:[]};
}
const open=(level=L,s=start(level),pending)=>({fecha:level.fecha,L:level,jugadas:[{id:'abc',estado:'jugando'}],
  enCurso:{k:0,id:'abc',hints:3,L:level,snap:s,pending}});
const closed={estado:'ganó',puntos:500,movimientos:3,medal:'silver',estrellas:2};
for(const [i,n] of [8,12,22,32,43,53,63,10,20,30,34,50,60,80].entries())test('recuperar acciones del Diario con tablero '+n,()=>{
  const day='2027-01-'+String(i+1).padStart(2,'0'),level=timed(n,day);
  const model={sh:clone(level.shelves),m:0,g:0,goal:level.goal,cols:level.cols,rows:level.rows};
  let snap=start(level);
  for(const mv of CAMPAIGN.solution(n).map(m=>m.slice(0,4))){
    snap.elapsedMs=snap.used*1100;
    const data=open(level,snap,mv),saved=JSON.stringify(data);
    assert.ok(api.day(data,day),'guardado rechazado, paso '+snap.used);
    const next=api.project(level,snap,mv);
    assert.equal(JSON.stringify(data),saved,'no se muta el punto de partida');
    assert.deepEqual(clone(next),clone(api.project(level,snap,mv)),'la misma acción no se acumula');
    KE.move(model,...mv);
    assert.equal(next.elapsedMs,snap.elapsedMs);assert.equal(next.hist.length,snap.used+1);assert.equal(next.box.length,model.m);
    assert.equal(next.boardRevision,next.used);assert.equal(next.score,model.m*level.pts);
    const types=r=>r.map(it=>it?.t??null);
    for(const [j,x] of next.sh.entries()) {
      assert.deepEqual(clone(types(x.f)),model.sh[j].f);assert.deepEqual(clone(x.b.map(types)),model.sh[j].b);
    }
    snap=next;
  }
  assert.ok(api.day(open(level,snap),day));assert(KE.solved(model));
});
test('rechaza coordenadas, tipo de pieza, historial, fecha, versión e importes dañados',()=>{
  const data=clone(open(L,api.project(L,start(L),[2,2,0,2]),[3,0,1,0]));
  assert.ok(api.day(data,date));
  for(const change of [s=>s.enCurso.snap.used=-1,s=>s.enCurso.snap.score=-1,s=>s.enCurso.snap.m=0,
    s=>s.enCurso.snap.elapsedMs=180001,s=>s.enCurso.snap.elapsedMs=-1,s=>s.enCurso.snap.elapsedMs=3.2,s=>delete s.enCurso.snap.elapsedMs,
    s=>s.enCurso.L.seconds=3601,s=>s.enCurso.L.seconds=0,s=>s.enCurso.L.baseSeconds=0,s=>s.enCurso.L.generatorVersion=2,
    s=>s.jugadas[0]=null,s=>s.enCurso.L.fecha='2026-12-16',s=>s.enCurso.L.ver='v42',s=>s.enCurso.snap.hist[0]=null,
    s=>s.enCurso.snap.hist[0].sh[0].f[1].id=0,s=>s.enCurso.snap.sh[1].f[1].t='mate',s=>s.enCurso.snap.sh[2].f=[],
    s=>s.enCurso.hints='3',s=>s.enCurso.pending=[0,2,0,0],s=>s.enCurso.pending=[2,2,0,2],s=>s.enCurso.k=1,
    s=>s.L.rows=99,s=>s.L.mechs='no',s=>s.enCurso.L.wrap=[[2,50,1]],s=>s.enCurso.L.rulesVersion='futura']){
    const copy=clone(data);change(copy);assert.equal(api.day(copy,date),null,String(change));
  }
  assert.equal(api.day(null,date),null);assert.equal(api.day(data,'2026-12-18'),null);
  assert.deepEqual(clone(api.day({fecha:date,jugadas:[null,closed,{...closed,puntos:'4'}]},date,false).jugadas),[closed]);
});

function harness(store=new Map(),app=false,initialDate=date) {
  const sent=[],actions={},key=app?'kiosco-dia:user:qa:date:'+date:'kiosco-dia';
  const c=vm.createContext({APP:{fecha:initialDate,hoy:()=>c.today,userId:'qa',app},P12:{asociado:false,prueba:false},
    today:initialDate,TEST:null,ADS:false,G:null,Date,Math,Set,JSON,KE,URLSearchParams,AbortSignal,console,
    performance:{now:()=>0},AD:{on:false},$:key=>({classList:{contains:()=>key==='#modal'}}),
    localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
    addEventListener(type,fn){const prev=actions[type];actions[type]=()=>{prev?.();fn();};},
    document:{hidden:false,addEventListener(type,fn){const prev=actions[type];actions[type]=()=>{prev?.();fn();};}},
    setInterval(){},clearTimeout(){},setTimeout:()=>0,modal:t=>{c.modalHTML=t;},HOME:{show(){c.home=true;}},
    PROC:{makeFija:async()=>L,generationLoading(){},generationError(){throw Error('falló el inicio');}},
    cloneIt:x=>clone(x),startLevel(n,q,level,mode){c.G={...start(level),mode,n,L:level,hints:3,lock:new Set()};if(!q)c.day.begin();},
    fetch:async(url,opts)=>{if(opts.method==='POST')sent.push(JSON.parse(opts.body));return {ok:true,json:async()=>opts.method==='POST'?{saved:true}:c.response};}});
  c.STAR=()=>'<svg></svg>';vm.runInContext((s => s.slice(s.indexOf('const IMPRENTA = (() => {'), s.indexOf('const ASOC = {')) + '\nglobalThis.IMPRENTA=IMPRENTA;')(source('lives')),c);
  vm.runInContext(['state','clock','daily-save','daily'].map(source).join('\n')+'\nglobalThis.day=DIA;',c);
  return {store,c,day:c.day,key,sent,actions,read:()=>JSON.parse(store.get(key))};
}
test('el dueño atrasado cede ante un resultado definitivo y no vuelve a crear el intento',async()=>{
  const a=harness(),b=harness(a.store);await a.day.play();await b.day.play();
  assert.equal(b.c.G,null);assert.match(b.c.modalHTML,/otra pestaña/);
  a.actions.pagehide();await b.day.play();
  b.c.G.score=500;b.c.G.used=3;assert.equal(b.day.done(true,2),'silver');
  const end=clone(b.read());assert.equal(end.jugadas.length,1);
  a.c.G.score=999;a.day.guardar();assert.equal(a.day.done(true,3),null);assert.equal(a.day.guard(a.c.G),false);
  assert.deepEqual(a.read(),end);assert.match(a.c.modalHTML,/500/);assert.equal(b.day.done(true,3),null);
});
test('un cambio de fecha local invalida el intento anterior sin pisar el día siguiente',async()=>{
  const a=harness();await a.day.play();
  a.c.today='2026-12-18';const b=harness(a.store,false,a.c.today);b.c.PROC.makeFija=async()=>({...L,fecha:a.c.today});
  await b.day.play();const current=b.read();assert.equal(current.fecha,a.c.today);
  assert.equal(a.day.beforeMove(a.c.G,[2,2,0,2]),false);assert.deepEqual(a.read(),current);assert.equal(a.c.home,true);
});
test('respaldo local conserva acción pendiente y la recupera una sola vez ante JSON roto',async()=>{
  const a=harness();await a.day.play();
  assert.equal(a.day.beforeMove(a.c.G,[2,2,0,2]),true);a.actions.pagehide();a.store.set(a.key,'{');
  const b=harness(a.store);await b.day.play();assert.equal(b.c.G.score,100);assert.equal(b.c.G.used,1);
  assert.equal(b.read().enCurso.pending,undefined);b.actions.pagehide();
  const c=harness(a.store);await c.day.play();assert.equal(c.c.G.score,100);assert.equal(c.c.G.used,1);assert.equal(c.c.G.hist.length,1);
});
test('salir durante una venta y volver conserva el cronómetro y la última jugada',async()=>{
  const h=harness();await h.day.play();const g=h.c.G;
  g.elapsedMs=3210;g.used=1500;g.tickAt=0;
  assert.ok(h.day.beforeMove(g,[2,2,0,2]));g.lock.add(0);
  h.c.performance.now=()=>347;h.c.document.hidden=true;h.actions.visibilitychange();h.actions.pagehide();
  const b=harness(h.store);await b.day.play();
  assert.equal(b.c.G.elapsedMs,3557);assert.equal(b.c.G.used,1501);assert.equal(b.c.G.m,1);
});
test('volver al mapa guarda el tiempo antes del siguiente latido y libera la partida',async()=>{
  const h=harness();await h.day.play();const g=h.c.G;
  assert.ok(h.day.beforeMove(g,[2,2,0,2]));g.lock.add(0);g.used=1;g.tickAt=0;
  h.c.performance.now=()=>1432;h.day.cancelPending();
  assert.equal(h.read().enCurso.snap.elapsedMs,1432);assert.ok(g.over);
  const b=harness(h.store);await b.day.play();assert.equal(b.c.G.elapsedMs,1432);assert.equal(b.c.G.m,1);
});
test('tablero anterior al reloj libera el intento y conserva los resultados cerrados',async()=>{
  const old={...L,moves:7,ver:'v2',generatorVersion:2,rulesVersion:'daily-score-v1'};
  delete old.seconds;const previous=open(old);delete previous.enCurso.snap.elapsedMs;
  const h=harness(new Map([['kiosco-dia',JSON.stringify(previous)]]));
  assert.equal(h.day.homeStatus(),'play');await h.day.play();assert.equal(h.c.G.L.ver,'v3');
  assert.equal(h.read().jugadas.length,1);assert.equal(h.c.G.elapsedMs,0);
  const result={...closed,breakdown:{salesPoints:480,movesBonus:20,penalty:0}};
  previous.jugadas.unshift(result);previous.enCurso.k++;
  const b=harness(new Map([['kiosco-dia',JSON.stringify(previous)]]));
  assert.equal(b.day.homeStatus(),'result');assert.deepEqual(clone(b.day.jugadas()),[result]);
});
test('la cuota de guardado no limita Deshacer al jugar en la misma sesión',async()=>{
  const h=harness();await h.day.play();const g=h.c.G;
  for(let i=0;i<40;i++){
    const mv=i%2?[2,0,0,0]:[0,0,2,0];
    assert.ok(h.day.beforeMove(g,mv));
    const [a,sa,b,sb]=mv;
    g.sh[b].f[sb]=g.sh[a].f[sa];g.sh[a].f[sa]=null;g.used++;g.boardRevision++;
    h.day.guardar();
  }
  assert.equal(g.hist.length,40);assert.equal(h.read().enCurso.snap.hist.length,12);
});
test('una copia remota posterior con tablero inválido no tapa una jugada local',async()=>{
  const a=harness(new Map(),true);const local=open();a.store.set(a.key,JSON.stringify(local));
  const bad=clone(local);bad.updatedAt=999;bad.enCurso.snap.sh[0].f=[null];
  a.c.response={found:true,state:{schemaVersion:1,dia:bad}};await a.day.cargar();
  assert.deepEqual(a.read(),clone(local));assert.equal(a.sent.length,0);assert.equal(a.day.loading,false);
});
test('cola manipulada no viaja ni reemplaza un resultado local',async()=>{
  const saved={fecha:date,jugadas:[closed],updatedAt:12};
  const queue='kiosco-dia-pendiente:user:qa:'+date;
  const store=new Map([[queue,JSON.stringify({schemaVersion:1,partida_finalizada:true,dia:saved,result:{medal:'gold',score:9000}})]]);
  const a=harness(store,true);a.c.response={found:false};await a.day.cargar();
  assert.equal(a.sent.length,0);assert.equal(a.day.jugadas().length,0);
});
