'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const J=require('../src/journey.js'), C=require('../src/campaign.js');
const read=name=>fs.readFileSync(path.join(__dirname,'../src',name),'utf8');
const copy=value=>JSON.parse(JSON.stringify(value));
const settle=async()=>{for(let i=0;i<35;i++)await Promise.resolve();};
function between(text,from,to){return text.slice(text.indexOf(from),text.indexOf(to,text.indexOf(from)));}
const setup=read('setup.js'),starContext=vm.createContext({});
vm.runInContext(between(setup,'function starLims(','const STAR ='),starContext);
const limits=(p,m)=>copy(starContext.starLims(p,m));
const original=C;
const level=(n,extra={})=>({...original.get(original.get(n)?n:1),n,levelId:`av:v12:${n}`,rulesVersion:'time-v1',...extra});
const barrios=['Boedo','Almagro','San Telmo','Barracas','La Boca','Abasto','Once','Mataderos'].map((name,i)=>({name,from:i*10+1}));

function harness({saved,app=false,remote,outbox,shared=new Map(),allowed=n=>n<=10,deferGet=false}={}){
  const key=app?'kiosco-proc:user:persona':'kiosco-proc',starts=[],posts=[],offers=[],elements=new Map(),timers=new Map();
  let serial=0,getResolve;
  if(saved)shared.set(key,JSON.stringify(saved));
  if(outbox)shared.set(app?'kiosco-proc-pendiente:user:persona':'kiosco-proc-pendiente',JSON.stringify(outbox));
  function node(id){
    if(elements.has(id))return elements.get(id);
    const classes=new Set(id==='#map'?['off']:[]);
    const el={textContent:'',style:{},dataset:{},classList:{contains:c=>classes.has(c),add:c=>classes.add(c),remove:c=>classes.delete(c)},
      innerHTML:'',querySelector(){return null;},querySelectorAll(){return [];},scrollIntoView(){},dispatchEvent(){return true;}};
    elements.set(id,el);return el;
  }
  node('#engsrc').textContent=read('engine.js');node('#gensrc').textContent=read('generator.js');
  const c=vm.createContext({PROC:null,G:null,CAMPAIGN:C,TEST:null,Date,Math,JSON,Map,Set,URLSearchParams,AbortSignal,console,
    CustomEvent:class{constructor(type,o){this.type=type;this.detail=o?.detail;}},
    APP:{app,userId:app?'persona':null,hoy:()=> '2026-12-16'},P:{vistas:{}},P12:{prueba:false,asociado:false,enviar(){}},
    localStorage:{getItem:k=>shared.get(k)??null,setItem:(k,v)=>shared.set(k,v),removeItem:k=>shared.delete(k)},
    document:{addEventListener(){}},addEventListener(){},navigator:{hardwareConcurrency:4},innerWidth:360,innerHeight:640,matchMedia:()=>({matches:false}),
    setTimeout:(fn,ms)=>{timers.set(++serial,{fn,ms});return serial;},clearTimeout:id=>timers.delete(id),setInterval:()=>0,
    performance:{now:()=>0},$:node,avLibre:allowed,exclusivo:text=>offers.push(text),AV_ASO:'asociados',
    DBG:{todos:false},VIDAS:{hay:()=>true,sinVidas(){},pintar(){}},SND:{play(){}},LOG(){},modal(){},
    show:id=>{node('#map').classList.remove('off');},
    Blob:class{constructor(parts){this.parts=parts;}},URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},
    Worker:class{postMessage({id,q}){queueMicrotask(()=>this.onmessage?.({data:{id,r:{par:1,wrap:[],belt:q.belt||0,goal:null,
      sh:Array.from({length:q.cols*q.rows+(q.belt||0)},(_,i)=>({f:i===0?['mate','mate',null]:i===1?['mate',null,null]:[null,null,null],b:[],k:0}))}}}));}terminate(){}},
    fetch:async(_url,options={})=>{
      if(options.method==='POST'){posts.push(JSON.parse(options.body));return {ok:true,json:async()=>({saved:true})};}
      if(deferGet)return new Promise(resolve=>{getResolve=resolve;});
      return {ok:true,json:async()=>remote?{found:true,state:copy(remote)}:{found:false}};
    },
    startLevel(n,quiet,L,mode){starts.push({n,quiet,L:copy(L),mode});c.G={n,L,mode,proc:true,used:0,sh:[],score:0};}
  });
  vm.runInContext(read('tutorial-content.js')+'\n'+read('levels.js'),c);
  vm.runInContext(between(setup,'const NAMES =','const COLORS =')+between(setup,'const TIPS =','/* ---------- progreso ---------- */'),c);
  vm.runInContext(read('state.js'),c);vm.runInContext(read('journey.js'),c);vm.runInContext(read('scrolling.js'),c);vm.runInContext(read('adventure.js'),c);
  return {c,proc:c.PROC,key,shared,starts,posts,offers,elements,
    win(n,used,stars,L=level(n)){c.G={n,L,mode:'av',proc:true,used,elapsedMs:used,sh:[],score:0};c.PROC.begin();c.PROC.done(true,stars);},
    resolveGet(data){getResolve({ok:true,json:async()=>data});},close(){c.PROC.cancelGeneration();}};
}

test('tiempo adicional mantiene las metas originales al milisegundo',()=>{
  const L=level(1,{seconds:90,baseSeconds:50});
  for(const [ms,stars,target] of [[32000,3,null],[32001,2,32000],[42000,2,32000],[42001,1,42000],[89999,1,42000]]){
    const S={done:{1:stars},levelVersions:{1:12},bestAttempts:J.recordAttempt({},L,ms)};
    const goal=J.goal(S,1,L,limits);
    assert.equal(goal.bestMs,ms);assert.equal(goal.stars,stars);assert.equal(goal.targetMs,target);
    assert.equal(goal.msToSave,target ? ms-target : null);
  }
});

test('estrellas antiguas nunca se convierten en segundos ficticios',()=>{
  const S={n:2,done:{1:0},levelVersions:{1:0},levelRecords:{'1@0':0}};
  const absent=J.goal(S,1,null,limits);
  assert.equal(absent.bestMs,null);assert.equal(absent.targetMs,null);assert.equal(absent.msToSave,null);
  const current=J.goal(S,1,level(1),limits);
  assert.equal(current.bestMs,null);assert.equal(current.targetMs,level(1).seconds*1000);
  assert.equal(current.historicalStars,0);
});

test('cambio de tablero, base, versión o reglas nunca reutiliza un récord incompatible',()=>{
  const L=level(1),S={done:{1:3},levelVersions:{1:12},levelRecords:{'1@12':3},bestAttempts:J.recordAttempt({},L,2)};
  for(const other of [level(1,{seconds:70,baseSeconds:70}),level(1,{campaignVersion:2}),level(1,{rulesVersion:'av-stars-v2'}),
    level(1,{shelves:[...L.shelves.slice(1),L.shelves[0]]})]){
    const goal=J.goal(S,1,other,limits);assert.equal(goal.bestMs,null);assert.equal(goal.msToSave,null);
    if(other.rulesVersion==='av-stars-v2')assert.equal(goal.targetMs,null);
  }
});

test('registros mezclan el menor uso por variante y conservan las otras variantes',()=>{
  const a=level(1),b=level(1,{seconds:70,baseSeconds:70});
  const first=J.recordAttempt(J.recordAttempt({},a,5),b,6);
  const next=J.mergeRecords(first,J.recordAttempt({},a,3));
  assert.equal(Object.keys(next['1@12'].variants).length,2);
  assert.equal(J.goal({bestAttempts:next},1,a,limits).bestMs,3);
  assert.equal(J.goal({bestAttempts:next},1,b,limits).bestMs,6);
  assert.deepEqual(J.records({'81@1':first['1@12'],'1@12':{bestMs:-1}}),{});
});

test('resumen cuenta ganado con cero, faltante y sintético de Debug por separado',()=>{
  const view=J.summary({n:11,done:{1:0,3:2,10:3},debugGranted:{10:true}},barrios,{allowed:n=>n<=10,limitsFor:limits});
  assert.equal(view.won,2);assert.equal(view.stars,2);assert.equal(view.barrios[0].won,2);
  assert.equal(view.levels[0].state,'won');assert.equal(view.levels[0].stars,0);
  assert.equal(view.levels[1].state,'available');assert.equal(view.levels[9].won,false);
  assert.equal(view.levels[10].state,'current');assert.equal(view.levels[11].state,'closed');
  assert.equal(view.barrios[1].current,true);
});

test('mejoras sugeridas respetan los diez niveles gratuitos',()=>{
  const S={n:15,done:{1:3,11:0,12:1},levelVersions:{},levelRecords:{}};
  const view=J.summary(S,barrios,{allowed:n=>n<=10,limitsFor:limits});
  assert.equal(view.improve,null);assert.equal(view.barrios[1].improve,null);
});

test('mejor histórico de otra versión se distingue del objetivo del tablero actual',()=>{
  const L=level(1),S={n:2,done:{1:3},levelVersions:{1:12},levelRecords:{'1@0':3,'1@12':1},bestAttempts:J.recordAttempt({},L,38000)};
  const goal=J.goal(S,1,L,limits);
  assert.equal(goal.stars,1);assert.equal(goal.historicalStars,3);assert.equal(goal.nextStars,2);
  assert.match(goal.text,/Mejor histórico: 3 estrellas/);assert.match(goal.text,/Este tablero: 1 estrella/);
});

test('objetivo actual no retrocede a un registro antiguo ausente del mismo barrio',()=>{
  const view=J.summary({n:15,done:{11:1}},barrios,{objective:n=>`Objetivo ${n}`});
  assert.equal(view.barrios[1].nextN,15);assert.equal(view.barrios[1].objective,'Objetivo 15');
});

test('fuente real guarda bestMs, mejora al repetir y no sustituye el mejor por uno peor',async()=>{
  const L=level(1,{seconds:90,baseSeconds:50});
  const h=harness({saved:{n:1,cur:L,done:{},lv:{},levelVersions:{1:12}}});
  try{
    h.win(1,80000,1,L);await settle();assert.equal(h.proc.replayGoal(1).bestMs,80000);assert.equal(h.proc.replayGoal(1).targetMs,42000);
    h.win(1,40000,2,L);await settle();assert.equal(h.proc.replayGoal(1).bestMs,40000);assert.equal(h.proc.replayGoal(1).targetMs,32000);
    assert.deepEqual(Object.keys(h.proc.resultJourney(1)).sort(),['completedBarrio','completedCampaign','html']);
    assert.equal(h.proc.resultJourney(1).html,'','mejorar un registro no agrega otra meta al resultado');
    h.win(1,50000,1,L);await settle();assert.equal(h.proc.replayGoal(1).bestMs,40000);assert.equal(h.proc.S.done[1],2);
    assert.equal(h.proc.resultJourney(1).html,'');
    const stored=JSON.parse(h.shared.get(h.key));assert.ok(stored.bestAttempts['1@12']);
  }finally{h.close();}
});

test('cada cinco niveles ganados se suman diez segundos al siguiente sin duplicar el premio ni cambiar la meta',async()=>{
  const L=C.get(5),next=C.get(6),h=harness({saved:{n:5,cur:L,done:{1:1,2:1,3:2,4:2}}});
  try{
    h.win(5,20000,3,L);await settle();
    assert.match(h.proc.resultJourney(5).reward,/10 segundos extra para el nivel 6/);
    assert.equal(h.proc.S.cur.seconds,next.seconds+10);
    assert.equal(h.proc.S.cur.baseSeconds,next.seconds);
    assert.equal(h.proc.S.cur.baseSeconds,next.seconds);
    h.win(5,20000,3,L);await settle();
    assert.equal(h.proc.resultJourney(5).reward,undefined);
    assert.equal(h.proc.S.cur.seconds,next.seconds+10);
    const reload=harness({shared:h.shared});
    try{await reload.proc.play();assert.equal(reload.starts[0].L.seconds,next.seconds+10);}finally{reload.close();}
  }finally{h.close();}
});

test('barrio se celebra al completar los diez ganados, también con cero estrellas, una sola vez',async()=>{
  const done=Object.fromEntries(Array.from({length:9},(_,i)=>[i+1,0])),h=harness({saved:{n:10,cur:level(10),done,lv:{}}});
  try{
    h.win(10,level(10).seconds,0);await settle();
    let result=h.proc.resultJourney(10);assert.equal(result.completedBarrio,true);assert.match(result.html,/Completaste Boedo/);
    assert.equal((result.html.match(/<p\b/g)||[]).length,1);assert.doesNotMatch(result.html,/estrella|meta|mejor/i);
    h.win(10,level(10).seconds,0);await settle();result=h.proc.resultJourney(10);
    assert.equal(result.completedBarrio,false);assert.doesNotMatch(result.html,/Completaste Boedo/);
  }finally{h.close();}
});

test('Debug saltar al 10 no fabrica una celebración ni reemplaza un ganado0 real',async()=>{
  const h=harness({saved:{n:2,done:{1:0},lv:{}}});
  try{
    h.proc.ir(10);await settle();assert.equal(h.proc.S.done[1],0);assert.equal(h.proc.S.debugGranted[2],true);
    h.win(10,level(10).seconds,0);await settle();
    assert.equal(h.proc.journey().won,2);assert.equal(h.proc.resultJourney(10).completedBarrio,false);
    h.win(2,level(2).seconds,0);await settle();
    assert.equal(h.proc.S.done[2],0);assert.equal(h.proc.S.debugGranted[2],false);assert.equal(h.proc.journey().won,3);
  }finally{h.close();}
});

test('final80 informa el progreso real en una sola línea, sin metas ni botones nuevos',async()=>{
  const done=Object.fromEntries(Array.from({length:79},(_,i)=>[i+1,i%4]));
  const h=harness({saved:{n:80,cur:level(80),done,lv:{}},allowed:()=>true});
  try{
    h.win(80,level(80).seconds,0);await settle();const result=h.proc.resultJourney(80);
    assert.equal(result.completedCampaign,true);assert.match(result.html,/80\/80 niveles ganados/);
    assert.equal((result.html.match(/<p\b/g)||[]).length,1);
    assert.doesNotMatch(result.html,/estrella|meta|mejor|<button|<h[1-6]/i);
    assert.equal(result.buttons,undefined);assert.equal(result.improveN,undefined);
  }finally{h.close();}
  const partial=harness({saved:{n:1,done:{},lv:{}},allowed:()=>true});
  try{
    partial.win(80,level(80).seconds,0);await settle();const result=partial.proc.resultJourney(80);
    assert.equal(result.completedCampaign,false);assert.equal(result.completedBarrio,false);assert.match(result.html,/1\/80/);
    assert.doesNotMatch(result.html,/Completaste|meta|mejor|<button/i);
  }finally{partial.close();}
});

test('mapa real lista los ocho barrios y señala la ficha actual sin marcar ausentes como ganados',async()=>{
  const h=harness({saved:{n:11,cur:level(11),done:{1:0,10:3},lv:{1:level(1),10:level(10)}},allowed:n=>n<=10});
  try{
    h.c.MASTERY={readGoal(){throw Error('el mapa no consulta metas voluntarias');}};
    const exclusive={dataset:{n:'11'}},box=h.c.$('#mapScroll');
    box.querySelectorAll=selector=>selector==='.lvl.aso'?[exclusive]:[];
    h.proc.map();await settle();const html=h.elements.get('#mapScroll').innerHTML;
    assert.equal((html.match(/class="journey-barrio"/g)||[]).length,8);
    assert.equal((html.match(/<h2\b[^>]*class="journey-summary"/g)||[]).length,8);
    assert.equal((html.match(/data-state="/g)||[]).length,80);
    assert.match(html,/<[^>]+data-barrio="1"[^>]+data-current/);
    assert.equal(h.proc.journey().barrios[0].won,2);
    assert.match(html,/data-n="1" data-state="won"[^>]*Ganado con 0 estrellas/);
    assert.match(html,/data-n="2" data-state="available"/);assert.match(html,/data-n="12" data-state="closed" disabled/);
    assert.equal((html.match(/aria-current="step"/g)||[]).length,1);
    assert.match(html,/data-n="11" data-state="current"[^>]*aria-current="step"[^>]*Para Asociados de Página\/12/);
    assert.doesNotMatch(html,/<(?:details|summary)\b|journey-overview|journeyContinue/);
    assert.doesNotMatch(html,/journey-objective|journey-goal|mastery-goal|data-journey-improve|Probar sin pistas|mejor registro|Próximo objetivo|240 estrellas/i);
    exclusive.onclick();assert.deepEqual(h.offers,['asociados']);assert.equal(h.starts.length,0);
  }finally{h.close();}
});

test('mapa conserva rejugar por casilla ganada sin agregar otra acción de mejora',async()=>{
  const L=level(1),h=harness({saved:{n:2,cur:level(2),done:{1:0},lv:{1:L}}});
  try{
    const wonTile={dataset:{n:'1'}},box=h.c.$('#mapScroll');
    box.querySelectorAll=selector=>selector==='.lvl.done, .lvl.available, .lvl.dbgopen'?[wonTile]:[];
    h.proc.map();wonTile.onclick();await settle();
    assert.equal(h.starts.length,1);assert.equal(h.starts[0].n,1);assert.equal(h.starts[0].mode,'av');
    assert.equal(h.proc.S.done[1],0);assert.equal(h.proc.S.n,2);
    assert.doesNotMatch(box.innerHTML,/data-journey-improve|Probar sin pistas|Mejorar nivel/);
  }finally{h.close();}
});

test('dos pestañas conservan el menor registro del mismo tablero y otras versiones',async()=>{
  const shared=new Map(),saved={n:2,done:{1:0},lv:{1:level(1)},levelVersions:{1:12}};
  const a=harness({shared,saved}),b=harness({shared});
  try{
    a.win(1,3,2);await settle();b.win(1,5,0);await settle();
    assert.equal(b.proc.replayGoal(1).bestMs,3);assert.equal(b.proc.S.done[1],2);
    b.win(1,4,1,level(1,{campaignVersion:2}));await settle();
    assert.ok(b.proc.S.bestAttempts['1@12']);assert.ok(b.proc.S.bestAttempts['1@2']);
  }finally{a.close();b.close();}
});

test('nube mezcla récords por variante, conserva campos antiguos y no envía tableros',async()=>{
  const L=level(1),local=J.recordAttempt({},L,5),other=J.recordAttempt({},L,3);
  const h=harness({app:true,saved:{n:2,done:{1:0},lv:{1:L},levelVersions:{1:12},bestAttempts:local,custom:'conservar'},
    remote:{schemaVersion:1,partida_finalizada:false,updatedAt:1000,adventure:{n:2,done:{1:2},levelVersions:{1:12},bestAttempts:other,resetAt:0}}});
  try{
    await settle();assert.equal(h.proc.replayGoal(1).bestMs,3);assert.equal(h.proc.S.custom,'conservar');
    assert.ok(h.posts.some(p=>p.state.adventure.bestAttempts['1@12']));
    assert.ok(h.posts.every(p=>!JSON.stringify(p.state.adventure).includes('"shelves"')));
  }finally{h.close();}
});

test('cola pendiente recupera récord real aunque el GET de un cliente viejo no lo tenga',async()=>{
  const L=level(1),bestAttempts=J.recordAttempt({},L,3);
  const h=harness({app:true,saved:{n:1,done:{},lv:{}},outbox:{schemaVersion:1,partida_finalizada:false,updatedAt:500,revision:3,
    adventure:{n:2,done:{1:2},levelVersions:{1:12},bestAttempts,resetAt:0}},
    remote:{schemaVersion:1,partida_finalizada:false,updatedAt:100,adventure:{n:2,done:{1:2},resetAt:0}}});
  try{
    await settle();assert.ok(h.proc.S.bestAttempts['1@12']);assert.equal(h.proc.replayGoal(1,L).bestMs,3);
    assert.ok(h.posts.some(p=>p.state.adventure.bestAttempts['1@12']));
  }finally{h.close();}
});

test('reset limpia intentos y celebraciones y un GET anterior no los resucita',async()=>{
  const L=level(1),bestAttempts=J.recordAttempt({},L,3);
  const h=harness({app:true,deferGet:true,saved:{n:2,done:{1:2},lv:{1:L},levelVersions:{1:12},bestAttempts}});
  try{
    h.proc.reset();h.resolveGet({found:true,state:{schemaVersion:1,partida_finalizada:false,updatedAt:100,
      adventure:{n:2,done:{1:2},levelVersions:{1:12},bestAttempts,resetAt:0}}});await settle();
    assert.equal(JSON.stringify(h.proc.S.bestAttempts),'{}');assert.equal(h.proc.journey().won,0);
    assert.equal(h.proc.resultJourney(1).completedBarrio,false);assert.equal(h.proc.resultJourney(80).html,'');
  }finally{h.close();}
});

test('derrota no crea un récord de tiempo y el reset remoto nuevo borra todos los registros',async()=>{
  const L=level(1),first=harness({saved:{n:1,cur:L,done:{},lv:{}}});
  try{
    first.c.G={n:1,L,used:1,mode:'av',proc:true};first.proc.begin();first.proc.done(false,0);await settle();
    assert.equal(JSON.stringify(first.proc.S.bestAttempts),'{}');
  }finally{first.close();}
  const h=harness({app:true,saved:{n:2,done:{1:2},lv:{1:L},resetAt:100,bestAttempts:J.recordAttempt({},L,3),debugGranted:{2:true}},
    remote:{schemaVersion:1,partida_finalizada:false,updatedAt:500,adventure:{n:1,done:{},resetAt:200}}});
  try{
    await settle();assert.equal(h.proc.S.n,1);assert.equal(JSON.stringify(h.proc.S.bestAttempts),'{}');
    assert.equal(JSON.stringify(h.proc.S.debugGranted),'{}');assert.equal(h.proc.journey().won,0);
  }finally{h.close();}
});

for (const route of ['local','GET','outbox']) test(`merge ${route}: victoria real reemplaza Debug sin convertir estrellas sintéticas en reales`,async()=>{
  async function merge(saved,incoming){
    const envelope={schemaVersion:1,partida_finalizada:false,updatedAt:500,revision:3,adventure:{resetAt:0,...incoming}};
    const h=harness({saved:{n:2,lv:{},...saved},app:route!=='local',
      ...(route==='GET'?{remote:envelope}:route==='outbox'?{outbox:envelope}:{})});
    if(route==='local'){h.shared.set(h.key,JSON.stringify({n:2,lv:{},resetAt:0,...incoming}));h.proc.map();}
    await settle();return h;
  }
  const synthetic={done:{1:3},debugGranted:{1:true},levelVersions:{1:0},levelRecords:{'1@0':3}};
  const actualZero={n:2,done:{1:0},debugGranted:{1:false},levelVersions:{1:12},levelRecords:{'1@12':0}};
  const real=await merge(synthetic,actualZero);
  try{
    assert.equal(real.proc.S.done[1],0);assert.equal(real.proc.S.debugGranted[1],false);
    assert.equal(real.proc.journey().won,1);assert.equal(real.proc.journey().stars,0);
    assert.equal(real.proc.S.levelRecords['1@0'],undefined);assert.equal(real.proc.S.levelRecords['1@12'],0);
    assert.equal(real.proc.S.levelVersions[1],12);
  }finally{real.close();}
  const protectedZero=await merge({...actualZero,debugGranted:undefined},synthetic);
  try{
    assert.equal(protectedZero.proc.S.done[1],0);assert.equal(protectedZero.proc.S.debugGranted[1],false);
    assert.equal(protectedZero.proc.journey().won,1);assert.equal(protectedZero.proc.journey().stars,0);
    assert.equal(protectedZero.proc.S.levelVersions[1],12);
  }finally{protectedZero.close();}
  const bothReal=await merge({...actualZero,done:{1:1},levelRecords:{'1@12':1}},
    {...actualZero,done:{1:2},levelRecords:{'1@12':2}});
  try{assert.equal(bothReal.proc.S.done[1],2);assert.equal(bothReal.proc.journey().stars,2);}
  finally{bothReal.close();}
});
