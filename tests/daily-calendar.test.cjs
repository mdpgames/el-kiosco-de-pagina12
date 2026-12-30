'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const E = require('../src/engine.js');
const {calendar} = require('./fixtures/daily-calendar');
const verOf = date => date<'2026-12-24' ? 'v3' : date<'2026-12-25' ? 'v4' : 'v5';
const dates = ['2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-31','2027-01-01','2027-01-02','2027-01-03','2027-01-04',
  '2027-01-05','2027-01-06','2027-01-07','2027-01-08','2027-01-15','2028-02-29'];
const mechanics=['caramelo','caja','envuelto','rotativa','persiana'];
function fresh(level) {
  let id=0;
  const wrapped = new Set(level.wrap.map(m=>m.join(':')));
  const sh=level.shelves.map((s,i)=>{
    const row=(r,layer)=>r.map((t,k)=>t?{id:id++,t,w:wrapped.has([i,layer,k].join(':'))}:null);
    return {f:row(s.f,0),b:s.b.map((r,j)=>row(r,j+1)),k:s.k,belt:!!s.belt};
  });
  return {sh,used:0,m:0,g:0,elapsedMs:0,score:0,hist:[],box:[]};
}
function attempt(L,snap,pending) {
  return {fecha:L.fecha,L,jugadas:[{id:'prueba',estado:'jugando'}],
    enCurso:{id:'prueba',k:0,L,snap,hints:3,...(pending?{pending}:{})}};
}

test('la misma fecha da igual tablero, tiempo y puntos con distinto dispositivo, perfil y tutorial',async t=>{
  const a=calendar(),b=calendar({narrow:true,seen:Object.fromEntries(mechanics.map(m=>[m,true])),
    profile:{n:80,D:.99,diaN:120,done:{1:3},recent:[350,360,370]}});
  t.after(()=>{a.close();b.close();});
  const boards = new Set();
  for(const date of dates){
    const first=await a.make(date), other=await b.make(date);
    const {tip,...L}=first.level,{tip:seenTip,...next}=other.level;
    assert.equal(seenTip,null);assert.ok(L.ver==='v5' ? tip===null : tip || !L.mechs.length);
    assert.deepEqual(L,next,date);
    assert.equal(L.fecha,date);assert.equal(L.n,1);assert.equal(L.ver,verOf(date));
    assert.equal(L.generatorVersion,3);assert.equal(L.rulesVersion,'daily-time-v1');
    assert.equal(L.seconds,first.generated.seconds);assert.equal(L.seed,first.generated.seed);
    assert.deepEqual(first.generated.solution,other.generated.solution);
    for(const key of ['moves','baseMoves','moves0','targetMoves','solution','campaignVersion'])assert.ok(!Object.hasOwn(L,key),key);
    const contents=JSON.stringify(L.shelves);
    assert.ok(!boards.has(contents),'tablero repetido el '+date);boards.add(contents);
  }
});

test('el resultado devuelto por makeFija no comparte estado con el intento siguiente',async t=>{
  const d=calendar();t.after(d.close);
  const {level}=await d.make(dates[0]);const original=structuredClone(level);
  level.shelves[0].f.fill(null);level.wrap.push([1,1,0]);level.mechs.push('pedido');level.seconds++;
  assert.deepEqual((await d.make(dates[0])).level,original);
});

test('se puede resolver cada muestra con la ruta del Worker y recuperar sus acciones sin adivinar',async t=>{
  const d=calendar();t.after(d.close);
  const seen=new Set();
  for (const date of dates) {
    const {level:L, generated:g}=await d.make(date);
    assert.ok(L.cols===3 && L.rows==={v3:3,v4:5,v5:7}[L.ver] && L.shelves.length<=26);
    assert.ok(Number.isInteger(L.seconds) && L.seconds>=40 && L.seconds<=3600);
    assert.ok(L.seconds>(date<'2026-12-24'?g.p80:1.4*g.timing.quick),'se conserva margen sobre la partida simulada');
    assert.deepEqual(L.rewardClock,g.rewardClock);
    assert.ok(L.rewardClock.s3<L.rewardClock.s2 && L.rewardClock.s2<L.seconds);
    const limits=d.limits(L.seconds);
    assert.equal(limits.s3,Math.floor(L.seconds*.65));assert.equal(limits.s2,Math.floor(L.seconds*.85));
    assert.equal(L.par,g.solution.length);assert.equal(L.goal,null);
    L.mechs.forEach(m=>seen.add(m));
    assert.equal(L.pts,L.ver==='v5' ? 100 : 100+30*L.mechs.length);
    if(L.ver==='v5') {
      assert.deepEqual([...L.mechs].sort(),mechanics.slice().sort(),'los cinco obstáculos el '+date);
      assert.equal(L.shelves.length,26);
      const all=L.shelves.flatMap(x=>[x.f,...x.b].flat()).filter(Boolean);
      assert.equal(all.filter(t=>t!=='caja').length,84);
    }
    const state={m:0,g:0,goal:L.goal,cols:L.cols,rows:L.rows,sh:structuredClone(L.shelves)};
    const maxScore=Math.ceil(E.itemsLeft(state)/3)*L.pts+2*L.seconds;
    assert.ok(maxScore<5000,'los puntos no pueden cambiar la medalla de la App');
    let snap=fresh(L);
    for(const step of g.solution) {
      assert.ok(!E.solved(state));
      const [a,sa,b,sb]=step,mv=[a,sa,b,sb];
      assert.ok(a<L.cols*L.rows || b<L.cols*L.rows,'no se exige esperar dos pliegos al mismo tiempo');
      assert.equal(snap.sh[a].f[sa].w,false,'no se elige un producto envuelto');
      assert.ok(d.save.day(attempt(L,snap,mv),date),'acción pendiente válida el '+date);
      snap=d.save.project(L,snap,mv);
      E.move(state,...mv);
      assert.equal(snap.m,state.m);assert.equal(snap.score,state.m*L.pts);
      assert.equal(snap.elapsedMs,(snap.used-1)*1000);
      snap.elapsedMs+=1000;
    }
    assert.ok(E.solved(state),date);assert.ok(d.save.day(attempt(L,snap),date));
    assert.ok(snap.elapsedMs<=limits.s3*1000);
  }
  assert.deepEqual([...seen].sort(),mechanics.slice().sort());
});

test('el proxy de Página/12 conserva el reloj, la versión y el contrato de resultado al guardar y cargar', async t=>{
  const d=calendar();t.after(d.close);
  const date='2027-01-01',userId='calendar-test',config=require('../runtime-config.json');
  const {level:L,generated}=await d.make(date);
  const snap=structuredClone(d.save.project(L,fresh(L),generated.solution[0].slice(0,4)));snap.elapsedMs=4532;
  const pending={schemaVersion:1,partida_finalizada:false,fecha:date,dia:attempt(L,snap),result:null};
  const result={medal:'gold',score:11200,points:1200,moves:generated.solution.length};
  const closed={schemaVersion:1,partida_finalizada:true,fecha:date,dia:{fecha:date,L,jugadas:[
    {estado:'ganó',medal:'gold',puntos:1200,movimientos:result.moves,estrellas:3,elapsedMs:31000}
  ]},result};
  let forwarded;
  const ctx=vm.createContext({module:{exports:{}},require(name){
    if(name==='node:crypto')return crypto;
    if(name==='../runtime-config.json')return config;
    throw Error(name);
  },process:{env:{DAILY_PASSWORD_API_JWT_SECRET:'calendar-unit-test-key',P12_API_BASE_URL:'https://calendar-test.invalid'}},
    Buffer,URL,URLSearchParams,AbortSignal,Date,
    fetch:async(_url,options)=>{
      if(options.method==='POST')forwarded=JSON.parse(options.body);
      return {status:200,headers:{get:()=>'application/json'},json:async()=>({...forwarded,savedAt:'2027-01-01T00:00:00Z'})};
    }});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../api/game-state.js'),'utf8'),ctx);
  async function request(req,expected=200){
    let body;
    const res={setHeader(){},end(text){body=JSON.parse(text);}};
    await ctx.module.exports(req,res);assert.equal(res.statusCode,expected);return body;
  }
  for(const state of [pending,closed]) {
    assert.ok(d.save.day(state.dia,date));
    const response=await request({method:'POST',headers:{'content-type':'application/json'},body:{date,userId,state}});
    assert.equal(response.saved,true);assert.equal(forwarded.gameId,'p12kiosco');
    assert.ok(Buffer.byteLength(JSON.stringify(forwarded),'utf8')<65536);
    const loaded=await request({method:'GET',url:'/api/game-state?'+new URLSearchParams({date,userId})});
    assert.equal(loaded.found,true);assert.deepEqual(loaded.state,state);
  }
  const bad=await request({method:'GET',url:'/api/game-state?date=2027-02-29&userId=calendar-test'},400);
  assert.equal(bad.kind,'invalid');
});
