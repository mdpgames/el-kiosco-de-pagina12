/* Flujo automático con movimiento normal. Chrome headless con un perfil temporal. */
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');

async function run({evaluate, wait, send, checks, output, size}) {
  const report = {version:require('../package.json').version, date:new Date().toISOString(),
    method:'Aventura, nivel 1 real. Diario de prueba con la misma composición. Jugadas del motor en DOM, sin victorias forzadas.', runs:[]};
  const capture = async name => {
    const shot = await send('Page.captureScreenshot', {format:'png', captureBeyondViewport:false});
    fs.writeFileSync(path.join(output, name + '.png'), Buffer.from(shot.data, 'base64'));
  };
  async function seed(daily = false) {
    await evaluate(daily => {
      if (__kiosco.G) { __kiosco.G.over = true; __kiosco.G.resultHandled = 'qa-reset'; }
      __kiosco.RESUME.clear(); __kiosco.VIDAS.sinCobro();
      localStorage.clear(); sessionStorage.clear();
      localStorage.setItem('kiosco-cuenta-prueba','aso');
      localStorage.setItem('kiosco-p12',JSON.stringify({best:{},open:1,tut:true,avIntro:true,vistas:{}}));
      localStorage.setItem('kiosco-sonido',JSON.stringify({sfx:false,mus:false,vs:.8,vm:.5}));
      if (daily) {
        const fecha = __kiosco.APP.hoy(), L = {...__kiosco.CAMPAIGN.get(1), fecha, ver:'v2',
          rulesVersion:'daily-score-v1',moves:5,s3:2,s2:3,pts:100};
        localStorage.setItem('kiosco-dia',JSON.stringify({fecha,jugadas:[],L}));
      }
    }, daily);
    await send('Page.reload'); await wait(() => !!window.__kiosco);
    await evaluate(() => {
      __kiosco.ACCESS.set('motion','normal');
      window.__art = {numbers:[], forbidden:[], start:performance.now()};
      window.__artObserver = new MutationObserver(() => {
        if (document.querySelector('#skipOpening,#skipCelebration,.skip-animation')) __art.forbidden.push('control de animación');
        const num = document.querySelector('#board .cierre.cuenta .num')?.textContent;
        if (num && __art.numbers.at(-1) !== num) __art.numbers.push(num);
      });
      __artObserver.observe(document.body, {childList:true, subtree:true});
    });
  }
  const ready = () => wait(() => !!__kiosco.G?.geo && !__kiosco.G.cuenta && !__kiosco.G.lock.size && document.querySelector('#modal').classList.contains('off'));
  const resultReady = () => wait(() => __kiosco.G.over && !document.querySelector('#modal').classList.contains('off') && __kiosco.G.presentation?.disposed, 6000);
  const moves = () => evaluate(() => __kiosco.CAMPAIGN.solution(1));
  async function move(m, configure = false, checkButtons = false) {
    const step = await evaluate(({m,configure,checkButtons}) => {
      const buttons = [...document.querySelectorAll('#btnRetry,#btnUndo,#btnHint')].filter(b => !b.hidden);
      const styles = () => buttons.map(b => ({
        id:b.id, filter:getComputedStyle(b).filter, opacity:getComputedStyle(b).opacity,
        color:getComputedStyle(b.querySelector('.lbl') || b).color
      }));
      const before = checkButtons && styles(), enabled = buttons.every(b => !b.disabled);
      __art.lastMove = performance.now();
      const moved = __kiosco.doMove(...m, 'tap');
      if (configure) document.querySelector('#btnCfg').click();
      return {moved, before, enabled, blocked:buttons.every(b => b.disabled), during:checkButtons && styles()};
    }, {m,configure,checkButtons});
    assert.ok(step.moved, 'Movimiento no aceptado ' + m);
    if (checkButtons) {
      assert.ok(step.before.length >= 2 && step.enabled && step.blocked);
      assert.deepEqual(step.during, step.before, 'La venta bloquea los botones sin apagar las etiquetas ni los marcos');
    }
    await wait(() => !__kiosco.G.lock.size);
  }
  const verifyOpening = async () => {
    const art = await evaluate(() => { __artObserver.disconnect(); return __art; });
    assert.deepEqual(art.forbidden, []);
    assert.deepEqual(art.numbers, ['3','2','1','¡Ya!']);
  };
  for (const mode of ['av','dia']) {
    await size(...(mode === 'av' ? [1366,768] : [390,844]));
    await seed(mode === 'dia');
    const lives = await evaluate(() => __kiosco.VIDAS.n);
    await evaluate(mode => { __art.start = performance.now(); return mode === 'dia' ? document.querySelector('#btnDia').click() : __kiosco.PROC.play(true); }, mode);
    await wait(() => __art.numbers.at(-1) === '2');
    await evaluate(() => new Promise(r => setTimeout(r,300)));
    assert.equal(await evaluate(() => __kiosco.doMove(...__kiosco.CAMPAIGN.solution(1)[0],'tap')), false);
    await capture('arte-' + mode + '-apertura');
    await ready();
    const openingMs = await evaluate(() => performance.now() - __art.start);
    assert.ok(openingMs >= 3200 && openingMs < 6000, 'Duración de apertura: ' + openingMs);
    const route = await moves();
    await move(route[0]);
    assert.equal(await evaluate(() => !!document.querySelector('#board .motiva') && !!document.querySelector('#fx .pp') &&
      !!document.querySelector('#game>.caja:not([hidden])')), true, 'Frase, partículas y caja visibles al vender');
    await capture('arte-' + mode + '-venta');
    // Retomar una venta ya resuelta conserva su caja y no vuelve a contar 3, 2, 1.
    await evaluate(async mode => {
      if (mode === 'av') {
        if (!__kiosco.RESUME.park(__kiosco.G) || !await __kiosco.RESUME.continue()) throw Error('No pudo retomar Aventura');
      } else {
        document.querySelector('#btnMap').click(); await __kiosco.DIA.play();
      }
    }, mode);
    await ready();
    assert.equal(await evaluate(() => __kiosco.G.used === 1 && document.querySelectorAll('#game>.caja .caja-items img').length === 1), true);
    for (const m of route.slice(1)) await move(m, false, true);
    await wait(() => !!document.querySelector('#board .cierre.win'));
    await evaluate(() => new Promise(r => setTimeout(r,1200)));
    const finale = await evaluate(() => {
      const box = document.querySelector('#game>.caja.final'), b = box.getBoundingClientRect();
      const board = document.querySelector('#board').getBoundingClientRect(), sign = document.querySelector('.cierre-cartel').getBoundingClientRect();
      return {products:box.querySelectorAll('.caja-items img').length, visible:document.querySelector('#modal').classList.contains('off'),
        centered:Math.abs(b.x + b.width/2 - board.x - board.width/2) < 3, fits:b.top >= sign.bottom && b.bottom <= board.bottom};
    });
    assert.deepEqual(finale,{products:2,visible:true,centered:true,fits:true});
    await capture('arte-' + mode + '-cierre');
    await resultReady();
    const result = await evaluate(() => ({elapsed:performance.now()-__art.lastMove, won:__kiosco.G.won, used:__kiosco.G.used,
      lives:__kiosco.VIDAS.n, stars:__kiosco.PROC.S.done[1], points:document.querySelector('#rScore')?.textContent,
      medal:document.querySelector('#rMedal b')?.textContent, visibleStars:document.querySelectorAll('#rStars path[fill="#f2b632"]').length,
      buttons:[...document.querySelectorAll('#modal button')].map(b => b.textContent.trim())}));
    assert.ok(result.elapsed < 5000, 'Resultado automático y completo: ' + JSON.stringify(result));
    assert.equal(result.won,true); assert.equal(result.used,2); assert.equal(result.lives,lives);
    if (mode === 'av') { assert.equal(result.stars,3); assert.equal(result.visibleStars,3); }
    else { assert.equal(result.points,'260'); assert.equal(result.medal,'Oro'); }
    await verifyOpening();
    report.runs.push({mode,openingMs,finale,result});
  }
  checks.push('Aventura y Diario muestran la cuenta, la venta y el cierre con ambas ventas dentro de la caja. El resultado llega completo y conserva las vidas.');
  checks.push('Retomar conserva la caja sin repetir el arranque. Durante una venta los botones mantienen su aspecto y quedan bloqueados.');
  await seed(); await evaluate(() => __kiosco.PROC.play(true)); await ready();
  const route = await moves();
  await move(route[0]); await move(route[1], true);
  await wait(() => __kiosco.G.won);
  await evaluate(() => new Promise(r => setTimeout(r,2150)));
  assert.equal(await evaluate(() => document.querySelector('#modal h1').textContent), 'Configuración', 'Un resultado no reemplaza el diálogo que se está leyendo');
  await evaluate(() => { __art.close = performance.now(); document.querySelector('#modal [data-a="close"]').click(); });
  await resultReady();
  const deferred = await evaluate(() => ({afterCloseMs:performance.now()-__art.close, used:__kiosco.G.used, lives:__kiosco.VIDAS.n, stars:__kiosco.PROC.S.done[1]}));
  assert.equal(deferred.used,2); assert.equal(deferred.stars,3); assert.ok(deferred.afterCloseMs < 800);
  await verifyOpening();
  report.deferred = deferred;
  checks.push('El resultado espera a que se cierre Configuración y aparece automáticamente.');
  await size(320,480); await seed(); await evaluate(() => __kiosco.PROC.play(true)); await ready();
  // Mover el mate entre dos estantes sin formar un trío hasta agotar todos los movimientos.
  const budget = await evaluate(() => __kiosco.G.L.moves);
  for (let i = 0; i < budget; i++) await move(i % 2 ? [1,2,0,0] : [0,0,1,2]);
  await wait(() => !!document.querySelector('#board .cierre:not(.cuenta)'));
  await evaluate(() => new Promise(r => setTimeout(r,1100)));
  assert.match(await evaluate(() => document.querySelector('.cierre-cartel').textContent), /Cerrado.*Sin movimientos/);
  await capture('arte-derrota');
  await resultReady(); await verifyOpening();
  checks.push('Al perder, la persiana muestra Cerrado y el motivo antes de la tarjeta de resultado.');
  fs.writeFileSync(path.join(output,'flujo-automatico-normal.json'),JSON.stringify(report,null,2));
}
module.exports = {run};
