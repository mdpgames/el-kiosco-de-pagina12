/* Validación del HTML único ya empaquetado, en el perfil headless temporal del arnés. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
async function run({evaluate,wait,send,checks,output,requests,photo}) {
  const flag=process.argv.find(a=>a.startsWith('--artifact='));assert.ok(flag,'Falta --artifact=archivo.html');
  const file=path.resolve(flag.slice('--artifact='.length)),workspace=path.resolve(__dirname,'../..'),version=require('../package.json').version;
  assert.ok(file.startsWith(workspace+path.sep)&&file.endsWith('.html'));
  const expected=require('../../fuentes/html-unico.js').buildSingle(require('./build.cjs').build()).html;
  assert.equal(fs.readFileSync(file,'utf8'),expected,'El HTML único debe corresponder exactamente a las fuentes finales');
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  const first=requests.length;await send('Page.navigate',{url:pathToFileURL(file).href});await wait(()=>location.protocol==='file:' && !!window.__kiosco);
  await evaluate(()=>document.fonts.ready);await wait(()=>[...document.images].filter(i=>i.getClientRects().length).every(i=>i.complete&&i.naturalWidth));
  assert.equal(await evaluate(v=>document.querySelector('meta[name="application-version"]').content===v&&document.fonts.check('16px "Alfa Slab One"')&&document.fonts.check('16px Oswald'),version),true);
  await photo('01-html-unico-inicio');
  await evaluate(()=>{__kiosco.P.tut=true;__kiosco.P.avIntro=true;__kiosco.ACCESS.set('motion','reduced');__kiosco.SND.set('mus',false);__kiosco.SND.set('sfx',false);return __kiosco.PROC.play(true);});
  await wait(()=>__kiosco.G?.geo&&!__kiosco.G.cuenta&&document.querySelector('#modal').classList.contains('off'));
  const lives=await evaluate(()=>__kiosco.VIDAS.n),moves=await evaluate(()=>__kiosco.CAMPAIGN.solution(1));
  const {movePoints,clickPoint}=require('./browser-native-input.cjs');
  for(const mv of moves){
    const {from,to,used}=await evaluate(movePoints,mv);
    await clickPoint(send,from);
    assert.equal(await evaluate(()=>!!__kiosco.G.sel),true);
    await clickPoint(send,to);
    await wait(()=>!__kiosco.G.lock.size);
    assert.equal(await evaluate(()=>__kiosco.G.used),used+1);
  }
  await wait(()=>__kiosco.G.won&&!document.querySelector('#modal').classList.contains('off')&&(!__kiosco.G.presentation||__kiosco.G.presentation.disposed));
  const result=await evaluate(()=>({used:__kiosco.G.used,stars:__kiosco.PROC.S.done[1],lives:__kiosco.VIDAS.n,won:__kiosco.G.won}));assert.equal(result.used,2);assert.equal(result.stars,3);assert.equal(result.lives,lives);
  assert.equal(requests.slice(first).some(u=>/^https?:/.test(u)||/^file:.*\.(?:woff2|mp3|webp|svg)(?:\?|$)/.test(u)),false);
  await photo('02-html-unico-victoria');
  fs.writeFileSync(path.join(output,'html-unico-verificado.json'),JSON.stringify({file,version,sourceMatches:true,noExternalArtFontsAudio:true,result},null,2));
  checks.push('El HTML único coincide con las fuentes, abre sin conexión y permite ganar un nivel con clics sin perder vidas.');
}
module.exports={run};
