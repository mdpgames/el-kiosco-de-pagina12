'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const C=require('./fixtures/nivel-chico.cjs'),read=n=>fs.readFileSync(path.join(__dirname,'../src',n),'utf8'),clone=v=>JSON.parse(JSON.stringify(v));
const part=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return s.slice(i,j);};
const DATE='2027-01-02',KEY='kiosco-dia:user:persona:date:'+DATE,PENDING='kiosco-dia-pendiente:user:persona:'+DATE;
function saved(){
  const L={...C.get(1),fecha:DATE,ver:'v3',generatorVersion:3,rulesVersion:'daily-time-v1',seconds:90,marker:'composición guardada'};let id=0;
  const sh=L.shelves.map(x=>({f:x.f.map(t=>t?{id:id++,t,w:false}:null),b:[],k:0,belt:false}));
  const snap={sh,used:1,elapsedMs:13456,score:200,m:0,g:0,pen:100,boardRevision:4,hintOk:true,undoOk:true,undos:1,box:['mate'],hist:[{sh:clone(sh),used:0,score:0,m:0,g:0,box:0}]};
  snap.paidHint={mv:[2,2,0,2],revision:4,key:JSON.stringify({m:0,g:0,goal:null,cols:L.cols,rows:L.rows,sh:sh.map(x=>({f:x.f.map(it=>it?.t??null),b:[],k:0}))})};
  return {fecha:DATE,L,jugadas:[{estado:'jugando'}],enCurso:{k:0,L,snap,hints:2}};
}
function harness(data=saved()){
  const storage=new Map([[KEY,JSON.stringify(data)]]),frames=[],intervals=[],boxes=[];let renders=0,ends=0;
  const c=vm.createContext({APP:{app:true,userId:'persona',fecha:DATE,hoy:()=>DATE},P12:{asociado:true,prueba:false},TEST:null,G:null,
    Date,Math,Map,Set,JSON,URLSearchParams,AbortSignal,console,performance:{now:()=>0},AD:{on:false},$:k=>({classList:{contains:()=>k==='#modal'}}),
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    document:{hidden:false,addEventListener(){}},addEventListener(){},setInterval:(fn,ms)=>{intervals.push({fn,ms});return intervals.length;},setTimeout:()=>0,clearTimeout(){},
    fetch:async()=>{throw Error('La restauración no usa red');},requestAnimationFrame:fn=>frames.push(fn),
    PROC:{makeFija(){throw Error('Debe conservar la definición guardada');}},HOME:{show(){}},ADS:false,
    startLevel(n,_quiet,L,mode){let id=0;const g={n,L,mode,sh:L.shelves.map(x=>({f:x.f.map(t=>t?{id:id++,t,w:false}:null),b:[],k:0})),used:0,elapsedMs:0,score:0,m:0,g:0,goal:L.goal||null,pen:0,hints:3,undos:3,hist:[],boardRevision:0,lock:new Set(),over:false};c.G=g;frames.push(()=>{if(c.G===g)g.box=[];});},
    CAJA:{items:()=>boxes.push(clone(c.G.box))},CIERRE:{cancelCuenta:()=>{c.G.cuenta=false;}},render:()=>renders++,scheduleEnd:()=>ends++,
    LOG(){},modal(){},hud(){}});
  vm.runInContext(read('engine.js')+'\n'+read('state.js')+'\n'+part(read('flow.js'),'const cloneIt =','function snap()')+
    part(read('effects.js'),'function compact()','function checkEnd()')+
    read('clock.js')+read('daily-save.js')+read('daily.js')+'\nglobalThis.day=DIA;',c);
  return {c,day:c.day,storage,frames,intervals,boxes,frame(){for(const fn of frames.splice(0))fn();},renders:()=>renders,ends:()=>ends};
}
test('una fecha sin partida previa genera el Diario con reloj y lo conserva al comenzar',async()=>{
  const h=harness({fecha:DATE,jugadas:[]}),calls=[];
  h.c.PROC={generationLoading(){},makeFija(day){calls.push(day);return saved().L;}};
  h.c.DAILY_CALENDAR=new Proxy({},{get(){throw Error('No corresponde activar un calendario');}});
  await h.day.play();
  assert.deepEqual(calls,[DATE]);assert.equal(h.c.G.mode,'dia');assert.equal(h.c.G.L.ver,'v3');
  h.day.begin();
  const active=JSON.parse(h.storage.get(KEY));
  assert.equal(active.L.ver,'v3');assert.deepEqual(active.enCurso.L,active.L);
});
test('diaria reanudada conserva versión guardada, pista pagada, Deshacer, historial y caja después del RAF',async()=>{
  const h=harness(),p=h.day.play();h.frame();await p;
  assert.equal(h.c.G.L.ver,'v3');assert.equal(h.c.G.L.marker,'composición guardada');assert.equal(h.c.G.elapsedMs,13456);
  assert.equal(h.c.G.hints,2);assert.equal(h.c.G.undos,1);assert.equal(h.c.G.hist.length,1);assert.equal(h.c.G.boardRevision,4);
  assert.deepEqual(clone(h.c.G.box),['mate']);assert.deepEqual(h.boxes,[['mate']]);
  assert.deepEqual(clone(h.c.G.paidHint),saved().enCurso.snap.paidHint);
  assert.equal(h.c.G.paidHint.key,JSON.stringify(h.c.compact()));
  assert.equal(h.c.G.pen,100);assert.equal(h.c.G.used,1);assert.equal(h.c.G.score,200);
  h.c.G.sh[0].f[0]=null;h.intervals.find(x=>x.ms===15000).fn();
  assert.equal(JSON.parse(h.storage.get(PENDING)).dia.enCurso.snap.sh[0].f[0].t,'mate','la cola sigue usando el checkpoint estable, no G mutable');
});
test('snapshot antiguo no inventa caja, pista ni historial y un RAF viejo no toca otro G',async()=>{
  const data=saved();for(const key of ['box','paidHint','boardRevision','hist','undos'])delete data.enCurso.snap[key];
  const old=harness(data),p=old.day.play();old.frame();await p;
  assert.deepEqual(clone(old.c.G.box),[]);assert.equal(old.c.G.paidHint,null);assert.equal(old.c.G.hist.length,0);assert.equal(old.c.G.undos,3);
  const h=harness(),late=h.day.play(),next={box:['radio'],marker:'otro juego'};h.c.G=next;h.frame();await late;
  assert.equal(h.c.G,next);assert.deepEqual(next.box,['radio']);assert.equal(h.renders(),0);assert.deepEqual(h.boxes,[]);
});
test('el cierre de una resolución vecina guarda el checkpoint diario incluso en background',async()=>{
  const h=harness(),p=h.day.play();h.frame();await p;
  vm.runInContext(part(read('board.js'),'function scheduleEnd()','async function resolveShelf('),h.c);
  h.c.G.lock.add(1);h.c.G.score=500;h.c.scheduleEnd();assert.equal(JSON.parse(h.storage.get(KEY)).enCurso.snap.score,200);
  h.c.G.lock.clear();h.c.G.m=2;h.c.G.sh.forEach(x=>{x.f=[null,null,null];});h.c.document.hidden=true;h.c.scheduleEnd();
  const snap=JSON.parse(h.storage.get(KEY)).enCurso.snap;assert.equal(snap.score,500);assert.equal(snap.m,2);assert.ok(snap.paidHint);assert.deepEqual(snap.box,['mate']);
});
test('un checkpoint terminal reanudado pide su resultado en vez de quedar sin acciones',async()=>{
  const data=saved();data.enCurso.snap.sh.forEach(x=>{x.f=[null,null,null];x.b=[];});data.enCurso.snap.m=2;
  const h=harness(data),p=h.day.play();h.frame();await p;assert.equal(h.ends(),1);assert.equal(h.c.G.cuenta,false);
});
test('retomar a cero pide el cierre aunque todavía queden productos',async()=>{
  const data=saved();data.enCurso.snap.elapsedMs=data.L.seconds*1000;
  const h=harness(data),p=h.day.play();h.frame();await p;
  assert.equal(h.ends(),1);assert.equal(h.c.G.elapsedMs,90000);assert.equal(h.c.G.cuenta,false);
});
test('actualizar el reloj sin jugadas no captura un tablero aún en animación',async()=>{
  const h=harness(),p=h.day.play();h.frame();await p;
  h.c.G.lock.add(0);h.c.G.sh[0].f[0]=null;
  h.c.performance.now=()=>5000;h.intervals.find(x=>x.ms===5000).fn();
  const snap=JSON.parse(h.storage.get(KEY)).enCurso.snap;
  assert.equal(snap.elapsedMs,18456);assert.equal(snap.sh[0].f[0].t,'mate');
  assert.equal(JSON.parse(h.storage.get(PENDING)).dia.enCurso.snap.elapsedMs,18456);
});
