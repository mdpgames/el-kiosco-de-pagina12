'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=n=>fs.readFileSync(path.join(__dirname,'../src',n),'utf8'),flow=read('flow.js');
const part=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return s.slice(i,j);};
function harness(){
  const marks=[],timers=[],saves=[],logs=[],it={id:1,t:'mate',w:false},el={it:null,layer:0,classList:{add:k=>marks.push(k)}};el.it=it;
  const g={mode:'dia',n:1,L:{seconds:60,cols:1,rows:2},elapsedMs:2000,m:0,g:0,goal:null,sh:[{f:[it,null,null],b:[],k:0},{f:[null,null,null],b:[],k:0}],
    shelfEls:[{}, {classList:{add:k=>marks.push(k)}}],lock:new Set(),boardRevision:2,used:2,hints:3,pen:0,score:500,over:false,cuenta:false,hintOk:true};
  const nodes={'#btnHint':{},'#game':{classList:{contains:()=>false}},'#modal':{classList:{contains:()=>true}}};
  const c=vm.createContext({G:g,els:new Map([[1,el]]),KE:require('../src/engine.js'),MOTION:{reduced:()=>true},
    clearHint(){},clearSel(){},hud(){},SND:{play(){}},LOG:(...v)=>logs.push(v),floatText(){},
    $:s=>nodes[s],ADS:false,AD:{on:false},hintRequest:0,hintTimer:null,document:{hidden:false,addEventListener(){}},
    performance:{now:()=>0},setInterval(){},addEventListener(){},
    HINTS:{cancel(){},prepare(s,budget,repeat,current,done){done(repeat||[0,0,1,0]);}},HINT_UI:{clear(){},show(){},notice(){}},
    setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length;},clearTimeout(){},
    DIA:{guardar:()=>saves.push(JSON.parse(JSON.stringify(g.paidHint)))}});
  vm.runInContext(read('clock.js')+'\n'+part(read('effects.js'),'function compact()','function checkEnd()')+part(flow,'function requestMoveHint()','function clearHint()')+
    part(flow,'function showMove(','$(\'#btnHint\').onclick')+part(flow,"$('#btnHint').onclick = function pista()",'\n};')+'\n};',c);
  return {c,g,el,marks,timers,saves,logs,click:()=>nodes['#btnHint'].onclick(),finish:()=>timers.find(x=>x.ms===30).fn()};
}
test('showMove omite nodos ausentes, incorrectos o de otra partida sin lanzar ni marcar',()=>{
  for(const change of [h=>h.c.els.clear(),h=>h.g.shelfEls[1]=undefined,h=>h.el.it={id:1,t:'mate'},h=>h.el.layer=1,
    h=>h.g.over=true,h=>h.g.cuenta=true,h=>h.g.lock.add(1),h=>h.g.sh[0].f[0].t='caramelo']){
    const h=harness();change(h);assert.doesNotThrow(()=>assert.equal(h.c.showMove([0,0,1,0]),false));assert.deepEqual(h.marks,[]);
  }
  const h=harness(),old=h.g;h.c.G={...old};assert.equal(h.c.showMove([0,0,1,0],'drag',old),false);assert.deepEqual(h.marks,[]);
});
test('pista sin sprite no cobra y una pista visible se guarda una sola vez aunque se vuelva a tocar',()=>{
  const missing=harness();missing.c.els.clear();missing.click();missing.finish();
  assert.equal(missing.g.hints,3);assert.equal(missing.g.pen,0);assert.equal(missing.g.used,2);assert.equal(missing.saves.length,0);
  const h=harness();h.click();h.finish();assert.equal(h.g.hints,2);assert.equal(h.g.pen,100);assert.equal(h.saves.length,1);
  assert.deepEqual(h.saves[0].mv,[0,0,1,0]);assert.equal(h.saves[0].revision,2);assert.ok(h.g.hintShown);
  h.click();assert.equal(h.g.hints,2);assert.equal(h.g.pen,100);assert.equal(h.saves.length,1);assert.equal(h.logs.filter(x=>x[0]==='pista').length,1);
});
