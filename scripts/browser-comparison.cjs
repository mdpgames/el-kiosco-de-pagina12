/* Capturas comparativas solicitadas por Lutte. Original de sólo lectura y perfil headless temporal. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {handler:gameHandler}=require('./serve.cjs');
const workspace=path.resolve(__dirname,'../..'),original=path.join(workspace,'version sin mejoras');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.mp3':'audio/mpeg','.css':'text/css','.woff2':'font/woff2'};
function handler(req,res){
  let pathname;try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{res.writeHead(400);return res.end();}
  if(!pathname.startsWith('/original/'))return gameHandler(req,res);
  const rel=pathname.slice('/original/'.length)||'index.html',file=path.resolve(original,rel);
  if(!file.startsWith(original+path.sep)||rel.split(/[\\/]/).some(n=>n.startsWith('.'))||!mime[path.extname(file)]){res.writeHead(403);return res.end();}
  fs.readFile(file,(error,bytes)=>{if(error){res.writeHead(404);return res.end();}
    if(rel==='index.html')bytes=Buffer.from(bytes.toString('utf8').replace(/<link[^>]+rel="preconnect"[^>]*>/g,'').replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^"\n]+">/g,'<link rel="stylesheet" href="/juego/fonts/fonts.css">'));
    res.writeHead(200,{'Content-Type':mime[path.extname(file)],'Cache-Control':'no-store'});res.end(bytes);
  });
}
async function run({evaluate,wait,send,checks,output,url}){
  const items=[],version=require('../package.json').version;
  const fixture=await evaluate(()=>__kiosco.CAMPAIGN.get(1)),solution=await evaluate(()=>__kiosco.CAMPAIGN.solution(1));
  const dimensions=[390,844];
  const ready=()=>wait(()=>!!__kiosco.G?.geo&&!__kiosco.G.cuenta&&!__kiosco.G.lock.size&&document.querySelector('#modal').classList.contains('off'),25000);
  async function size(w=390,h=844){await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:2,mobile:true});await evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));}
  async function seed(which,options={}){
    const target=which==='antes'?url+'original/':url;await send('Page.navigate',{url:target});await wait(()=>!!window.__kiosco);
    await evaluate(options=>{if(__kiosco.G)__kiosco.G.over=true;__kiosco.RESUME?.clear();__kiosco.VIDAS.sinCobro?.();localStorage.clear();sessionStorage.clear();localStorage.setItem('kiosco-cuenta-prueba','aso');localStorage.setItem('kiosco-p12',JSON.stringify({best:{},open:1,tut:true,avIntro:true,vistas:{persiana:true,envuelto:true,rotativa:true,caja:true,caramelo:true,pedido:true}}));localStorage.setItem('kiosco-accesibilidad',JSON.stringify({motion:'reduced',vibration:false}));localStorage.setItem('kiosco-sonido',JSON.stringify({sfx:false,mus:false,vs:.8,vm:.5}));
      if(options.map){const done={};for(let n=1;n<=14;n++)done[n]=2;localStorage.setItem('kiosco-proc',JSON.stringify({n:15,done,lv:{},pending:[]}));}
      if(options.daily){const fecha=__kiosco.APP.hoy();localStorage.setItem('kiosco-dia',JSON.stringify({fecha,jugadas:[],L:{...options.daily,fecha,ver:'v2',rulesVersion:'daily-score-v1',moves:5,s3:2,s2:3,pts:100}}));}
    },options);await send('Page.reload');await wait(()=>!!window.__kiosco);await size(...dimensions);
  }
  async function capture(id,which,note,clipSelector){
    await evaluate(()=>document.fonts.ready);await evaluate(()=>new Promise(r=>setTimeout(r,250)));
    const bad=await evaluate(()=>[...document.images].filter(i=>i.getClientRects().length&&getComputedStyle(i).visibility!=='hidden'&&i.getBoundingClientRect().width>1&&i.getBoundingClientRect().height>1&&i.getAttribute('src')).filter(i=>!i.complete||!i.naturalWidth).map(i=>i.getAttribute('src')));assert.deepEqual(bad,[],'Imágenes visibles pendientes');
    const clip=clipSelector?await evaluate(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return{x:Math.max(0,r.x-16),y:Math.max(0,r.y-22),width:Math.min(innerWidth-Math.max(0,r.x-16),r.width+32),height:r.height+44,scale:1};},clipSelector):null;
    const image=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,...(clip?{clip}:{})}),bytes=Buffer.from(image.data,'base64'),name=id+'-'+which+'.png';fs.writeFileSync(path.join(output,name),bytes);
    const state=await evaluate(()=>{const g=__kiosco.G,all=g?g.sh.flatMap(s=>[...s.f,...s.b.flat()]).filter(Boolean):[];const rect=e=>{const r=e?.getBoundingClientRect();return r?{x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}:null;};return{path:location.pathname,viewport:[innerWidth,innerHeight],screen:document.querySelector('.screen:not(.off)')?.id,heading:document.querySelector('#modal:not(.off) h1')?.textContent,n:g?.n,mode:g?.mode,used:g?.used,products:all.length,types:new Set(all.map(it=>it.t)).size,lives:__kiosco.VIDAS.n,geometry:{board:rect(document.querySelector('#board')),tips:rect(document.querySelector('#game>.tips')),shelves:[...document.querySelectorAll('#board>.shelf:not(.cart)')].map(rect)}};});
    if(which==='nuevo'&&state.screen==='game'&&state.geometry.board){const b=state.geometry.board;for(const s of state.geometry.shelves)assert.ok(s.x>=b.x-1&&s.y>=b.y-1&&s.right<=b.right+1&&s.bottom<=b.bottom+1,'Estante fuera de la góndola en '+id+': '+JSON.stringify(state.geometry));}
    items.push({id,version:which,file:name,note,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length,clip:!!clip,state});console.log(JSON.stringify({event:'capture',id,version:which}));
  }
  async function moves(){for(const m of solution){await evaluate(m=>__kiosco.doMove(...m,'tap'),m.slice(0,4));await wait(()=>!__kiosco.G.lock.size);}}
  for(const which of['antes','nuevo']){
    await seed(which);await capture('C01inicio',which,'Inicio con cuenta Asociada de prueba y sin progreso; los dos modos ya existían.');
    await evaluate(()=>document.querySelector('#homeCfg').click());await capture('C03config',which,'Configuración fuera de una partida, preferencias de sonido apagadas en el perfil de prueba.');await evaluate(()=>document.querySelector('#modal [data-a="close"]').click());
    await evaluate(L=>__kiosco.startLevel(1,true,L,'av'),fixture);await ready();await evaluate(()=>new Promise(r=>setTimeout(r,1200)));await capture('C02partida',which,'Mismo tablero explícito del nivel1 actual para comparar interfaz, no el balance de composiciones.');
    await moves();await wait(()=>__kiosco.G.won&&!document.querySelector('#modal').classList.contains('off'));await evaluate(()=>new Promise(r=>setTimeout(r,1800)));await capture('C05resultadoAV',which,'Resultado obtenido con dos movimientos legales en el mismo tablero de prueba.');
    await seed(which,{daily:fixture});await evaluate(()=>__kiosco.DIA.play());await ready();await moves();await wait(()=>__kiosco.G.won&&!document.querySelector('#modal').classList.contains('off'));await evaluate(()=>new Promise(r=>setTimeout(r,1800)));await capture('C06diario',which,'Composición explícita para comparar resultado diario: dos ventas, movimientos5, usados2. No es la góndola pública de la fecha.');
    await seed(which,{map:true});await evaluate(()=>__kiosco.PROC.map());await wait(()=>!document.querySelector('#map').classList.contains('off'));await capture('C04mapa',which,'Historial de prueba: nivel15 actual y niveles1–14 con dos estrellas. No acredita victorias jugadas.');
    await evaluate(()=>__kiosco.TUT.run(()=>__kiosco.HOME.show(),true));await wait(()=>__kiosco.G?.mode==='tut'&&!!document.querySelector('.tutbox')&&!__kiosco.G.cuenta);await capture('C07tutorial',which,'Primer paso del tutorial original, 40 movimientos y puntos. En la versión final se mantienen controles seguros y texto fuera de los productos.');
    await seed(which);await evaluate(()=>__kiosco.PROC.replay(10));await ready();await capture('C08nivel10',which,'Nivel10 realmente generado por cada versión, con progreso de prueba vacío. Composiciones diferentes por el balance.');
  }
  await seed('nuevo');await evaluate(L=>__kiosco.startLevel(1,true,L,'av'),fixture);await ready();await evaluate(m=>__kiosco.doMove(...m,'tap'),solution[0].slice(0,4));await wait(()=>!__kiosco.G.lock.size&&!!__kiosco.RESUME.data());
  await send('Page.reload');await wait(()=>!!window.__kiosco);await capture('A01-home','nuevo','Añadido: el Inicio ofrece retomar el intento real de un movimiento tras recargar.');await evaluate(()=>document.querySelector('#btnAv').click());await wait(()=>!!document.querySelector('#avResumeContinue'));await capture('A01-oferta','nuevo','Añadido: Continuar o Volver; estado pendiente conservado sin cobrar vida.');
  await seed('nuevo');await evaluate(L=>__kiosco.startLevel(1,true,L,'av'),fixture);await ready();await evaluate(()=>document.querySelector('.board-cell').focus());await capture('A02teclado','nuevo','Añadido: foco real en una casilla del tablero. La captura no demuestra una prueba con lectores de pantalla.');await capture('A03barra','nuevo','Añadido: divisiones de movimientos de la barra actual; captura recortada directamente del HUD.','.bar');
  await evaluate(()=>__kiosco.DIAG.ensureSandbox());await wait(()=>!!window.__kiosco&&__kiosco.DIAG.active);await evaluate(()=>__kiosco.PROC.play(true));await ready();await size(844,640);await evaluate(()=>__kiosco.DBGUI.abrir());await capture('A04diagnostico','nuevo','Añadido técnico: panel en entorno aislado, sin cuentas ni progreso personales.');
  const manifest={date:new Date().toISOString(),finalVersion:version,webSha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(workspace,'juego/index.html'))).digest('hex'),originalCommit:'fa86f64b3ad0e8615e6a6f9a9de949fde3668a47',method:'Chrome headless con perfil temporal, capturas2x. Original de sólo lectura; su enlace de Google Fonts se sirve con las mismas familias locales para evitar red. Estados de prueba identificados. Sin controlar la PC.',items};fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
  checks.push('Ocho comparaciones Antes/Nuevo y cinco capturas de añadidos generadas desde estados identificados; original sin modificar');
}
module.exports={handler,run};
