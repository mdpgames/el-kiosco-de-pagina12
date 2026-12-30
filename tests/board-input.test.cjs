'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=n=>fs.readFileSync(path.join(__dirname,'../src',n),'utf8');
const board=read('board.js'),flow=read('flow.js');
const section=(s,a,b)=>{const from=s.indexOf(a),to=s.indexOf(b,from+a.length);assert.ok(from>=0&&to>from,a);return s.slice(from,to);};
const settle=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
function harness(mode='av'){
  const storage=new Map(),session=new Map(),els=new Map(),timers=new Map(),rejections=[],sounds=[];let life=0,ends=0,serial=0;
  let now=0;
  const L={n:1,cols:2,rows:2,par:3,seconds:60,shelves:[
    {f:['mate','alfajor',null],b:[],k:0},{f:['mate','mate',null],b:[],k:0},
    {f:['alfajor','alfajor',null],b:[],k:0},{f:[null,null,null],b:[],k:0}]};
  let id=0;
  const classes=()=>{const values=new Set();return {add:k=>values.add(k),remove:k=>values.delete(k),contains:k=>values.has(k)};};
  const g={n:1,L,mode,proc:mode==='av',sh:L.shelves.map(x=>({f:x.f.map(t=>t?{id:id++,t,w:false}:null),b:[],k:0,belt:false})),
    m:0,g:0,used:0,elapsedMs:0,score:0,pen:0,hints:3,undos:3,box:[],hist:[],lock:new Set(),over:false,cuenta:false,
    shelfEls:L.shelves.map(()=>({classList:classes(),dataset:{},style:{}})),sel:null,geo:{vw:40,ih:60}};
  class Sprite{
    constructor(it,shelf,slot){this.it=it;this.shelf=shelf;this.slot=slot;this.layer=0;this.lx=0;this.style={};this.classList=classes();}
    get slot(){return this._slot;}set slot(value){this._slot=String(value);} // La propiedad IDL real de HTMLElement.
  }
  g.sh.forEach((s,i)=>s.f.forEach((it,slot)=>{if(it)els.set(it.id,new Sprite(it,i,slot));}));
  const modal={classList:{contains:()=>true,add(){}}},game={classList:{contains:()=>false}};
  const c=vm.createContext({G:g,APP:{app:false,userId:null},TEST:null,PROC:{S:{n:1,done:{},resetAt:0}},Date,Math,Map,Set,JSON,
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    sessionStorage:{getItem:k=>session.get(k)??null,setItem:(k,v)=>session.set(k,v)},NAMES:{mate:'Mate',alfajor:'Alfajor',caramelo:'Caramelo'},
    navigator:{},performance:{now:()=>now,getEntriesByType:()=>[{type:'navigate'}]},document:{hidden:false,addEventListener(){}},addEventListener(){},
    setInterval:()=>0,setTimeout:(fn,ms)=>{timers.set(++serial,{fn,ms});return serial;},clearTimeout:i=>timers.delete(i),
    VIDAS:{enCurso(){life++;},sinCobro(){},hay:()=>true},avLibre:()=>true,$:s=>s==='#game'?game:modal,
    els,AD:{on:false},FX:{land(){},nope:id=>rejections.push(id)},SND:{play:name=>sounds.push(name)},LOG(){},render(){},hud(){},
    clearHint(){},cartVisible:i=>g.sh[i].visible!==false,slotXY:()=>({x:0,y:0}),
    cnt:r=>r.filter(Boolean).length,resolveShelf(){throw Error('La prueba no necesita resolver una venta');},
    scheduleEnd(){ends++;},DIA:{guardar(){}},bxy:()=>({x:0,y:0}),shelfAt:()=>3,freeSlot:()=>0,drag:null,
    cancelPendingGeneration(){},modal(){},startLevel(){},cancelDrag(){c.drag=null;}});
  vm.runInContext(read('engine.js')+'\n'+read('state.js')+'\n'+read('clock.js')+'\n'+read('resume.js')+'\nglobalThis.resume=RESUME;',c);
  vm.runInContext(section(read('effects.js'),'function compact()','function checkEnd()')+
    section(board,'const isOpen =','/* ---------- entrada: arrastrar o tocar ---------- */')+section(flow,'const cloneIt =','function undo(')+
    section(board,'function clearSel()','/* ---------- movidas y resolución ---------- */')+
    section(board,'const isTrio =','function scheduleEnd(')+section(board,'function endDrag(',"$('#board').addEventListener('pointerup'"),c);
  const realShelfAt=c.shelfAt,realFreeSlot=c.freeSlot;
  c.shelfAt=()=>3;c.freeSlot=()=>0;
  return {c,g,els,storage,rejections,sounds,realShelfAt,realFreeSlot,life:()=>life,ends:()=>ends,advance:ms=>{now+=ms;}};
}

test('doMove normaliza las cuatro coordenadas DOM antes del journal real de RESUME',async()=>{
  for(const how of ['tap','drag']){
    const h=harness(),it=h.g.sh[0].f[1],el=h.els.get(it.id);assert.equal(typeof el.slot,'string');
    assert.equal(h.c.doMove('0',el.slot,'3','0',how,it),true);await settle();
    assert.equal(h.g.used,1);assert.equal(h.g.sh[3].f[0],it);assert.equal(h.g.hist.length,1);assert.equal(h.life(),1);
    assert.deepEqual(JSON.parse(JSON.stringify(h.c.resume.data().pending)),[[0,1,3,0]]);
  }
});

test('endDrag de toque y arrastre usan el producto vigente y su slot IDL cadena',async()=>{
  for(const moved of [false,true]){
    const h=harness(),it=h.g.sh[0].f[1],el=h.els.get(it.id);
    h.g.sel=moved?null:el;h.c.drag={it:moved?it:null,moved,owner:h.g};
    assert.equal(h.c.endDrag({}),true);await settle();assert.equal(h.g.sh[3].f[0],it);assert.equal(h.g.used,1);assert.equal(h.life(),1);
  }
});

test('coordenadas vacías, nulas, fraccionarias o fuera del tablero no cobran ni crean una captura',()=>{
  for(const bad of ['',null,undefined,false,' 1','1 ','1.0','1e0',1.5,NaN,Infinity,-1,999,'9007199254740993'])for(const position of [0,1,2,3]){
    const h=harness(),mv=[0,1,3,0];mv[position]=bad;
    assert.equal(h.c.doMove(...mv,'tap'),false,JSON.stringify([bad,position]));
    assert.equal(h.g.used,0);assert.equal(h.g.hist.length,0);assert.equal(h.life(),0);assert.equal(h.c.resume.data(),null);
  }
});

test('origen consumido o convertido en caramelo no mueve otra pieza ni cobra en Aventura o diaria',()=>{
  for(const mode of ['av','dia'])for(const changed of ['replacement','removed','wild','locked']){
    const h=harness(mode),it=h.g.sh[0].f[1],el=h.els.get(it.id);
    if(changed==='replacement')h.g.sh[0].f[1]={id:99,t:'mate',w:false};
    if(changed==='removed'){h.g.sh[0].f[1]=null;h.els.delete(it.id);}
    if(changed==='wild')it.t='caramelo';
    if(changed==='locked')h.g.lock.add(0);
    assert.equal(h.c.doMove(0,el.slot,3,0,'tap',it),false);
    h.g.sel=el;h.c.drag={it:null,moved:false,owner:h.g};assert.equal(h.c.endDrag({}),false);
    assert.equal(h.g.used,0);assert.equal(h.g.hist.length,0);assert.equal(h.life(),0);assert.equal(h.g.sel,null);
  }
});

test('un nodo de arrastre eliminado durante una venta no lanza ni toca el producto nuevo',()=>{
  const h=harness('dia'),it=h.g.sh[0].f[1];h.c.drag={it,moved:true,owner:h.g};h.els.delete(it.id);h.g.sh[0].f[1]=null;
  assert.doesNotThrow(()=>h.c.endDrag({}));assert.equal(h.g.used,0);assert.equal(h.g.hist.length,0);
});

test('destino lleno, especial inmóvil y tiempo agotado se rechazan sin efectos',()=>{
  for(const change of [h=>h.g.sh[3].f[0]={id:99,t:'mate'},h=>h.g.sh[0].f[1].t='caja',h=>h.g.elapsedMs=h.g.L.seconds*1000,
    h=>h.g.cuenta=true,h=>h.g.over=true,h=>h.g.sh[3].k=1,h=>h.g.lock.add(3)]){
    const h=harness();change(h);const used=h.g.used;assert.equal(h.c.doMove(0,'1',3,0,'tap'),false);
    assert.equal(h.g.used,used);assert.equal(h.g.hist.length,0);assert.equal(h.life(),0);
  }
});

test('manda el tiempo al soltar, incluso con muchas jugadas o sin un repintado reciente',()=>{
  for (const mode of ['av','dia']) {
    const h=harness(mode);
    h.advance(90000);
    for(let i=0;i<20;i++){
      assert.equal(h.c.doMove(...(i%2 ? [3,0,0,1] : [0,1,3,0]),'tap'),true);
      assert.equal(h.g.elapsedMs,i*1000);
      h.advance(1000);
    }
    if(mode==='av')assert.equal(h.c.resume.data().snap.elapsedMs,19000);
    h.advance(40000);
    assert.equal(h.c.doMove(0,1,3,0,'drag'),false);
    assert.equal(h.g.elapsedMs,60000);
    assert.equal(h.g.used,20);
  }
});

test('la reejecución de un pendiente admite un pliego fuera de vista, sin abrir ese acceso al puntero',async()=>{
  const h=harness();h.g.sh[0].belt=true;h.g.sh[0].visible=false;
  assert.equal(h.c.doMove(0,'1',3,0,'tap'),false);assert.equal(h.g.used,0);
  h.g.resumeReplay=true;assert.equal(h.c.doMove(0,'1',3,0,'resume'),true);await settle();assert.equal(h.g.used,1);
});

test('navegar invalida también una reanudación pendiente antes de preparar otro destino',()=>{
  const calls=[],c=vm.createContext({RESUME:{cancelPending:()=>calls.push('resume')},DIA:{cancelPending:()=>calls.push('daily')},PROC:{cancelGeneration:()=>calls.push('worker')}});
  vm.runInContext(section(board,'function cancelPendingGeneration()','function goMap()'),c);c.cancelPendingGeneration();
  assert.deepEqual(calls,['resume','daily','worker']);
});

function pointerHarness(scale=1,type='touch') {
  const h=harness(),handlers=new Map(),node={getBoundingClientRect:()=>({left:0,top:0}),setPointerCapture(){},addEventListener:(name,fn)=>handlers.set(name,fn)};
  const off={classList:{contains:()=>true}},it=h.g.sh[0].f[1],el=h.els.get(it.id);
  h.c.$=selector=>selector==='#board'?node:off;h.c.Z=scale;
  el.dataset??={};
  h.g.geo={vw:40,ih:60};
  vm.runInContext(section(board,'let cintaAtrasada =','// bucle de la rotativa')+section(board,'function bxy(', 'function endDrag('),h.c);
  const event=(x,id=1)=>({clientX:x,clientY:0,pointerType:type,pointerId:id,button:0,target:{closest:selector=>selector==='.it'?el:null}});
  handlers.get('pointerdown')(event(0));
  return {...h,move:(x,id=1)=>handlers.get('pointermove')(event(x,id)),up:(x,id=1)=>h.c.endDrag(event(x,id))};
}

test('el temblor táctil de menos de 26 píxeles visibles sólo selecciona: no mueve, cobra ni crea journal con ningún zoom',()=>{
  for(const scale of [1,2,2.5]) {
    const h=pointerHarness(scale);h.move(25.9);assert.equal(h.c.drag.moved,false);
    h.up(25.9);assert.ok(h.g.sel);assert.equal(h.g.used,0);assert.equal(h.life(),0);assert.equal(h.c.resume.data(),null);
  }
});

test('a 26 píxeles táctiles o 7 de mouse empieza el arrastre, independiente de Z, y cobra exactamente una vez',async()=>{
  for(const type of ['touch','mouse'])for(const scale of [1,2,2.5]) {
    const h=pointerHarness(scale,type),threshold=type==='touch'?26:7;
    h.move(threshold-.1);assert.equal(h.c.drag.moved,false);
    h.move(threshold);assert.equal(h.c.drag.moved,true);assert.equal(h.up(threshold),true);await settle();
    assert.equal(h.g.used,1);assert.equal(h.life(),1);assert.equal(h.g.hist.length,1);
    assert.deepEqual(JSON.parse(JSON.stringify(h.c.resume.data().pending)),[[0,1,3,0]]);
  }
});

test('un segundo dedo no inicia ni termina el arrastre del primero',()=>{
  const h=pointerHarness();h.move(100,2);assert.equal(h.c.drag.moved,false);assert.equal(h.up(100,2),false);
  assert.ok(h.c.drag);assert.equal(h.g.used,0);assert.equal(h.life(),0);h.up(0,1);assert.ok(h.g.sel);assert.equal(h.g.used,0);
});

test('una pieza ya arrastrada llega a destino aunque su pliego haya salido de la vista',async()=>{
  const h=pointerHarness(),it=h.g.sh[0].f[1];
  h.g.sh[0].belt=true;Object.assign(h.g.geo,{pad:0,iw:40,W:200,clip:0});h.c.shelfRect=()=>({x:0});
  h.move(30);assert.equal(h.g.sel.it,it);
  h.g.sh[0].visible=false;h.move(45);
  assert.equal(h.c.drag.moved,true);assert.equal(h.up(45),true);await settle();
  assert.equal(h.g.sh[3].f[0],it);assert.equal(h.g.used,1);assert.equal(h.life(),1);
});

test('arrastrar no habilita un pliego de destino fuera de vista ni permite sacar un producto oculto',()=>{
  const h=pointerHarness(),it=h.g.sh[0].f[1];
  h.g.sh[3].belt=true;h.g.sh[3].visible=false;
  h.move(30);assert.equal(h.up(30),false);assert.equal(h.g.used,0);
  h.c.clearSel();h.g.sh[0].belt=true;h.g.sh[0].visible=false;
  assert.equal(h.c.doMove(0,1,2,2,'drag',it),false);assert.equal(h.g.used,0);assert.equal(h.life(),0);
});

test('zonas compartidas priorizan el interior y después el centro más cercano',()=>{
  const {c,g,realShelfAt}=harness();c.Z=1;g.geo={gx:6,gy:20};
  const rects=[{x:0,y:0,w:100,h:80},{x:0,y:90,w:100,h:40},{x:300,y:0,w:100,h:80},{x:300,y:90,w:100,h:40}];
  c.shelfRect=i=>rects[i];
  assert.equal(realShelfAt(50,79),0,'El interior vale aun si el centro del vecino queda más cerca');
  assert.equal(realShelfAt(50,85),1,'En las dos franjas exteriores vale el centro más cercano');
  rects[0].h=60;rects[1].y=70;rects[1].h=60;
  assert.equal(realShelfAt(50,65),-2,'En el empate no se elige un estante');
  assert.equal(realShelfAt(50,67),1);
});

test('un toque ambiguo conserva selección y turno y la vista previa marca un solo estante',async()=>{
  const h=harness(),{c,g,els}=h,it=g.sh[0].f[1],el=els.get(it.id);
  c.selectProduct(el,'toque');c.shelfAt=()=>-2;
  c.drag={it:null,moved:false,owner:g};
  assert.equal(c.endDrag({}),false);assert.equal(g.sel,el);assert.equal(g.used,0);
  assert.deepEqual(h.rejections,[]);assert.equal(h.life(),0);
  c.previewDestination(2,2);c.previewDestination(3,0);c.previewDestination(3,2);
  assert.deepEqual(g.shelfEls.map(d=>d.classList.contains('target')),[false,false,false,true]);
  c.shelfAt=()=>3;c.freeSlot=()=>2;c.drag={it:null,moved:false,owner:g};
  assert.equal(c.endDrag({}),true);await settle();assert.equal(g.sel,null);assert.equal(g.sh[3].f[2],it);
  assert.equal(g.used,1);assert.ok(g.shelfEls.every(d=>!d.classList.contains('target')));
});

test('toque y arrastre conservan la pieza y sólo la persiana produce el sonido de bloqueo',()=>{
  for(const obstacle of ['full','shutter']) {
    for(const moved of [false,true]) {
      const h=harness(),{c,g,els}=h,it=g.sh[0].f[1],el=els.get(it.id);
      c.selectProduct(el,moved?'arrastre':'toque');c.freeSlot=h.realFreeSlot;c.shelfAt=()=>3;
      if(obstacle==='full')g.sh[3].f.fill({id:90,t:'mate'});else g.sh[3].k=2;
      c.drag={it:moved?it:null,moved,owner:g};assert.equal(c.endDrag({}),false);
      assert.equal(g.sel,el);assert.equal(g.used,0);assert.equal(h.life(),0);
      assert.deepEqual(h.rejections,[it.id]);assert.equal(g.sh[0].f[1],it);
      assert.deepEqual(h.sounds,obstacle==='full'?['agarrar']:['agarrar','persiana-toque']);
    }
  }
});

test('si el destino se bloquea durante el arrastre se borra la marca y se conserva la selección',()=>{
  const h=pointerHarness(1),it=h.g.sh[0].f[1];
  h.move(30);assert.ok(h.g.shelfEls[3].classList.contains('target'));
  h.g.sh[3].k=1;
  assert.equal(h.up(30),false);assert.equal(h.g.sel.it,it);assert.equal(h.g.used,0);assert.equal(h.life(),0);
  assert.equal(h.sounds.at(-1),'persiana-toque');assert.deepEqual(h.rejections,[it.id]);
  assert.ok(h.g.shelfEls.every(d=>!d.classList.contains('target')));
});

test('un hueco recortado de la rotativa no se previsualiza ni se elige al tocar',()=>{
  const h=harness(),{c,g,realFreeSlot}=h;
  g.sh[3].belt=true;g.sh[3].f[2]={id:99,t:'mate'};
  g.geo={pad:0,iw:40,W:180,vw:38,clip:0};c.shelfRect=()=>({x:-20,w:120});c.slotXY=(_,s)=>({x:-20+40*s,y:0});
  assert.equal(realFreeSlot(3,1),1);
  g.sh[3].f[1]={id:98,t:'alfajor'};c.freeSlot=realFreeSlot;
  assert.equal(realFreeSlot(3,1),-1);assert.equal(c.destinationWhy(3,0),'pliego_fuera');
  const clipped={id:97,t:'mate'};g.sh[3].f[0]=clipped;
  assert.equal(c.liveFrontItem({shelf:3,slot:'0',layer:0,it:clipped}),false);
});

test('sólo los productos del frente desbloqueado se pueden seleccionar al cambiar de capa',()=>{
  const {c,g,els}=harness(),it=g.sh[0].f[0],el=els.get(it.id);
  const toggle=(name,on)=>on?el.classList.add(name):el.classList.remove(name);
  el.classList.toggle=toggle;el.setAttribute=()=>{};el.style.setProperty=()=>{};el.dataset={t:it.t};
  c.showProduct=(node,item)=>{node.dataset.t=item.t;};
  c.elFor=item=>els.get(item.id);c.slotXY=(_,s,layer)=>({x:30*s,y:5,sc:[1,.84,.72][layer]});
  vm.runInContext(section(board,'function place(it,','// bucle de la rotativa'),c);
  c.place(it,0,0,1,true);
  assert.equal(c.liveFrontItem(el),false);assert.equal(el.classList.contains('back'),true);
  c.place(it,0,0,2,true);
  assert.equal(el.classList.contains('back'),true);assert.equal(c.liveFrontItem(el),false);
  c.place(it,0,0,0,true);
  assert.equal(c.liveFrontItem(el),true);assert.equal(el.classList.contains('back'),false);
  g.sh[0].k=1;c.place(it,0,0,0,true);assert.equal(c.liveFrontItem(el),false);
  g.sh[0].k=0;it.t='caramelo';c.place(it,0,0,0,true);assert.equal(c.liveFrontItem(el),false);
});

test('cancelar una selección limpia la marca del producto y del estante sin gastar movimiento',()=>{
  const {c,g,els}=harness(),it=g.sh[0].f[1];
  c.selectProduct(els.get(it.id),'toque');c.previewDestination(3,1);
  assert.equal(g.shelfEls[3].classList.contains('target'),true);
  assert.equal(els.get(it.id).classList.contains('sel'),true);
  c.clearSel();
  assert.equal(g.sel,null);assert.equal(g.used,0);
  assert.equal(g.shelfEls[3].classList.contains('target'),false);
  assert.equal(els.get(it.id).classList.contains('sel'),false);
});
