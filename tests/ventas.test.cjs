'use strict';
const {test}=require('node:test');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const KE=require('../src/engine.js');
const source=fs.readFileSync(path.join(__dirname,'../src/board.js'),'utf8');
const section=(first,next)=>source.slice(source.indexOf(first),source.indexOf(next,source.indexOf(first)));
function scene(type) {
  const classes=new Set();
  const it={id:8,t:'mate',w:type==='package'}, empty=[null,null,null], row=[it,null,null];
  if(type==='shutter'||type==='opening')classes.add('locked');
  const hiding=type==='back',img={src:it.w?'envuelto':'mate'};
  const shelf={f:hiding?empty:row,b:hiding?[row]:[],belt:type==='belt',k:type==='shutter'?2:0};
  const game={mode:'av',m:1,sh:[shelf],lock:new Set()};
  const el={it,dataset:{t:it.w?undefined:'mate'},querySelector:()=>img,style:{setProperty(){}},classList:{
    contains:k=>classes.has(k),toggle(k,on){if(on)classes.add(k);else classes.delete(k);}
  },setAttribute(){}};
  const c=vm.createContext({KE,G:game,els:new Map([[8,el]]),cartVisible:()=>false,
    LOG(){},SPR:t=>t,nameOf:t=>t,ANIM:{},
    elFor:()=>el,slotXY:()=>({x:0,y:0,sc:1}),movable:()=>true});
  vm.runInContext(section('function vuelto(', 'function neighbors(')+section('function place(it,','// bucle de la rotativa'),c);
  return {c,game,it,el,img,shelf};
}
for(const type of ['back','package','shutter','opening','belt'])test('un vuelto oculto conserva su aspecto hasta llegar al frente visible · '+type,()=>{
  const {c,it,game,el,img,shelf}=scene(type);
  const initial=[img.src,el.dataset.t];
  c.vuelto('mate',0,game);
  assert.equal(it.t,KE.WILD);
  assert.deepEqual([img.src,el.dataset.t],initial);
  if(type==='back'||type==='shutter'||type==='package'){
    c.place(it,0,0,type==='back'?1:0,false);
    assert.deepEqual([img.src,el.dataset.t],initial);
  }
  shelf.belt=false;shelf.k=0;it.w=false;
  if(shelf.b.length)shelf.f=shelf.b.shift();
  c.place(it,0,0,0,false);
  assert.deepEqual([img.src,img.alt,el.dataset.t],[KE.WILD,KE.WILD,KE.WILD]);
});
test('dos sobrantes visibles se convierten sin repetir estante ni volver a cambiar en el siguiente vuelto',()=>{
  const {c,game,el,img,shelf}=scene('front');
  shelf.f[1]={id:9,t:'mate'};
  const second={src:'mate'};
  c.els.set(9,{...el,it:shelf.f[1],dataset:{t:'mate'},querySelector:()=>second});
  const changed=c.vuelto('mate',0,game);
  assert.deepEqual([...changed],[0]);
  for(const [index,image] of [img,second].entries()){
    const it=shelf.f[index];
    assert.equal(it.t,KE.WILD);
    assert.deepEqual([c.els.get(it.id).dataset.t,image.src,image.alt],[KE.WILD,KE.WILD,KE.WILD]);
  }
  assert.deepEqual([...c.vuelto('mate',0,game)],[]);
});
test('una venta con caja aplica la misma prioridad de vuelto que el motor de pistas',async()=>{
  const {c,game,el,shelf}=scene('front');
  const hidden={id:10,t:'mate'},box={id:11,t:'caja'};
  const front=[hidden,null,null];
  game.sh=[{f:[{id:3,t:'mate'},{id:4,t:'caramelo'},{id:5,t:'mate'}],b:[],k:0},
    {f:[box,null,null],b:[front],k:0},shelf,{f:[{id:6,t:'mate'},{id:7,t:'mate'},null],b:[],k:0}];
  game.L={cols:2,rows:2};game.score=0;game.g=0;
  const types=r=>Array.from(r,it=>it?.t??null);
  const engine={m:game.m,cols:2,rows:2,sh:game.sh.map(s=>({f:types(s.f),b:s.b.map(types),k:0}))};
  KE.resolve(engine,0);
  const layers=[],cues=[],delays=[];
  for(const it of [...game.sh[0].f,hidden,box])c.els.set(it.id,{...el,it,classList:{add(){},remove(){}},remove(){}});
  Object.assign(c,{wait:async t=>delays.push(t),SND:{sale:s=>cues.push(s),play(){}},ARTE:{venta(){}},burst(){},render(){},
    FX:{...c.FX,box(){},layer:(j,delay)=>layers.push([j,delay])},scheduleEnd(){},setTimeout(){},cnt:r=>r.filter(Boolean).length});
  vm.runInContext(section('const isTrio =','function doMove(')+section('async function resolveShelf(','function unwrap('),c);
  await c.resolveShelf(0,game);
  assert.deepEqual(game.sh.map(s=>types(s.f)),engine.sh.map(s=>s.f));
  assert.equal(hidden.t,'mate');assert.equal(shelf.f[0].t,KE.WILD);
  assert.equal(cues.length,1);assert.equal(cues[0].box,true);assert.deepEqual(delays,[190,300]);assert.deepEqual(layers,[[1,145]]);
});
