/* Quinta tanda: extensión del arnés headless con perfil temporal. No lanza Chrome.
   Composiciones, historia y reloj simulados quedan identificados en fifth-extra.json. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function run({ evaluate, wait, send, photo, size, checks, output, url }) {
  assert.match(url, /^http:\/\/(?:127\.0\.0\.1|localhost):\d+\//, 'Los fixtures sólo se ejecutan en el servidor local del arnés.');
  const results = { date: new Date().toISOString(), mode: 'Chrome headless; perfil temporal', fixtures: [], resume: {}, practice: {}, stock: {}, chain: {}, calendar: {} };
  const captures = [];
  const capture = async name => { await photo(name); captures.push(name + '.png'); };
  const reload = async () => { await send('Page.reload'); await wait(() => !!window.__kiosco?.RESUME && !!window.__kiosco?.STOCK && !!window.__kiosco?.MASTERY); };
  const ready = async () => {
    await wait(() => !!__kiosco.G?.geo && !__kiosco.G.cuenta && !__kiosco.G.lock.size && !__kiosco.G.resumeReplay && document.querySelector('#modal').classList.contains('off'));
  };
  const resultReady = async () => {
    await wait(() => !!__kiosco.G?.resultHandled && !document.querySelector('#modal').classList.contains('off') && !!document.querySelector('#rRow'));
    await wait(() => !__kiosco.G.presentation || __kiosco.G.presentation.disposed);
  };
  async function seed({ progress, motion = 'reduced', account = 'free' } = {}) {
    await evaluate(({ progress, motion, account }) => {
      if (__kiosco.DIAG.active) throw Error('El fixture requiere el perfil local, fuera del sandbox Debug.');
      // Descartar sólo el intento del fixture anterior antes de limpiar el perfil temporal.
      if (__kiosco.G) { __kiosco.G.presentation?.cancel?.(); __kiosco.G.over = true; __kiosco.G.resultHandled = 'fixture-reset'; clearTimeout(__kiosco.G.endT); }
      __kiosco.RESUME.clear(); __kiosco.VIDAS.sinCobro();
      localStorage.clear(); sessionStorage.clear();
      localStorage.setItem('kiosco-cuenta-prueba', account);
      localStorage.setItem('kiosco-p12', JSON.stringify({ best: {}, open: 1, tut: true, avIntro: true,
        vistas: { persiana: true, envuelto: true, rotativa: true, caja: true, caramelo: true, pedido: true, vuelto: true } }));
      localStorage.setItem('kiosco-accesibilidad', JSON.stringify({ motion, textLarge: false, vibration: false, beltSteps: true, sameProducts: false }));
      localStorage.setItem('kiosco-sonido', JSON.stringify({ sfx: false, mus: false, vs: .8, vm: .5 }));
      if (progress) localStorage.setItem('kiosco-proc', JSON.stringify(progress));
    }, { progress, motion, account });
    await reload();
    assert.equal(await evaluate(() => __kiosco.DIAG.active), false);
  }
  async function route(moves, how = 'tap') {
    return evaluate(async ({ moves, how }) => {
      const api = __kiosco, owner = api.G, initial = owner.used;
      async function idle() {
        const until = Date.now() + 10000;
        while (owner.lock.size && api.G === owner && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 20));
        if (api.G !== owner || owner.lock.size) throw Error('La resolución cambió de partida o no terminó.');
      }
      for (const [a, sa, b, sb] of moves) {
        await idle(); if (owner.over) throw Error('La ruta continuó después de terminar.');
        const belt = owner.sh[a].belt ? [a, sa] : owner.sh[b].belt ? [b, sb] : null;
        if (owner.sh[a].belt && owner.sh[b].belt && a !== b) throw Error('El fixture necesita dos pliegos simultáneos.');
        if (belt) {
          let tries = 0;
          while (!api.A11Y.candidates().some(p => p.i === belt[0] && p.s === belt[1]))
            if (!api.BELT.step() || ++tries > owner.nb * 3 + 3) throw Error('No apareció el pliego necesario.');
        }
        const item = owner.sh[a].f[sa];
        if (!item || item.t === KE.BOX || item.t === KE.WILD || owner.sh[b].f[sb] !== null || owner.sh[a].k > owner.m || owner.sh[b].k > owner.m)
          throw Error('Movimiento de fixture ilegal.');
        const before = owner.used; api.doMove(a, sa, b, sb, how);
        if (owner.used !== before + 1) throw Error('La colocación no cobró exactamente un movimiento.');
        await idle();
      }
      return { count: moves.length, spent: owner.used - initial, used: owner.used };
    }, { moves, how });
  }
  const state = async () => evaluate(() => {
    const a = __kiosco, g = a.G;
    const live = new Map(g.sh.flatMap(s => [s.f, ...s.b]).flat().filter(Boolean).map(it => [it.id, it]));
    return { board: JSON.stringify(a.compact()), used: g.used, hints: g.hints, undos: g.undos, hist: JSON.stringify(g.hist),
      paidHint: JSON.stringify(g.paidHint || null), lives: a.VIDAS.n, score: g.score,
      spriteReferences: [...document.querySelectorAll('#board>.it')].filter(el => !el.classList.contains('pop')).every(el => el.it && live.get(el.it.id) === el.it) };
  });
  async function resumeFromHome() {
    assert.equal(await evaluate(() => !document.querySelector('#home').classList.contains('off')), true);
    await evaluate(() => document.querySelector('#btnAv').click());
    await wait(() => !!document.querySelector('#avResumeContinue'));
    await evaluate(() => document.querySelector('#avResumeContinue').click()); await ready();
  }
  async function overflow(selector) {
    const data = await evaluate(selector => {
      const frame = document.querySelector(selector); if (!frame) return { missing: selector };
      const rect = frame.getBoundingClientRect(), left = Math.max(0, rect.left), right = Math.min(innerWidth, rect.right);
      const outside = [...frame.querySelectorAll('button,p,summary,h1,h2,h3,li,.home-extras')].filter(el => el.getClientRects().length).filter(el => {
        const r = el.getBoundingClientRect(); return r.width > 0 && (r.left < left - 2 || r.right > right + 2);
      }).map(el => ({ tag: el.tagName, text: el.textContent.trim().slice(0, 60) }));
      return { width: innerWidth, height: innerHeight, documentWidth: document.documentElement.scrollWidth, left: rect.left, right: rect.right, outside };
    }, selector);
    assert.equal(data.missing, undefined, JSON.stringify(data)); assert.ok(data.left >= -2 && data.right <= data.width + 2, JSON.stringify(data));
    assert.ok(data.documentWidth <= data.width + 2, JSON.stringify(data)); assert.deepEqual(data.outside, [], JSON.stringify(data)); return data;
  }

  await seed(); await size(320, 480);
  results.fixtures.push('Reanudación: nivel1 del catálogo vigente, jugado con sus dos movimientos reales; sin historial artificial de victorias.');
  const firstRoute = await evaluate(() => __kiosco.CAMPAIGN.solution(1)); assert.equal(firstRoute.length, 2);
  await evaluate(() => __kiosco.ACCESS.set('textLarge', true));
  results.home = { compact: await overflow('#home') };
  assert.equal(await evaluate(()=>[...document.querySelectorAll('#home button')].every(b=>{const r=b.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;})),true,'Todos los botones del inicio deben quedar visibles a320×480');
  await capture('50-inicio-practica-coleccion-320');
  await size(844, 390); results.home.landscape = await overflow('#home');
  assert.equal(await evaluate(()=>[...document.querySelectorAll('#home button')].every(b=>{const r=b.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;})),true,'Todos los botones del inicio deben quedar visibles a844×390');
  await capture('50b-inicio-nuevo-horizontal');
  await size(360, 640); await evaluate(() => { __kiosco.ACCESS.set('textLarge', false); return __kiosco.PROC.play(true); }); await ready();
  await route(firstRoute.slice(0, 1));
  const checkpoint = await state();
  assert.equal(checkpoint.used, 1); assert.equal(await evaluate(() => __kiosco.RESUME.data()?.pending.length), 0);
  await reload(); assert.equal(await evaluate(() => __kiosco.VIDAS.n), checkpoint.lives);
  await resumeFromHome(); const restored = await state();
  for (const key of ['board', 'used', 'hints', 'undos', 'hist', 'paidHint', 'lives', 'score']) assert.deepEqual(restored[key], checkpoint[key], key);
  assert.equal(restored.spriteReferences, true); assert.equal(await evaluate(() => document.querySelector('#btnUndo').disabled), false);
  await capture('51-aventura-retomada-primer-movimiento');
  await route(firstRoute.slice(1)); await resultReady();
  results.resume.checkpoint = { before: checkpoint, after: restored, final: await evaluate(() => ({ won: __kiosco.G.won, used: __kiosco.G.used, lives: __kiosco.VIDAS.n,
    paused: !!__kiosco.RESUME.data(), optional: __kiosco.MASTERY.readGoal(1, __kiosco.G.L) })) };
  assert.equal(results.resume.checkpoint.final.won, true); assert.equal(results.resume.checkpoint.final.used, 2);
  assert.equal(results.resume.checkpoint.final.lives, checkpoint.lives); assert.equal(results.resume.checkpoint.final.paused, false);
  assert.equal(results.resume.checkpoint.final.optional?.noHints, true);
  checks.push('Aventura: recargar y continuar conserva tablero, historial, ayudas y vidas; la ruta real termina en dos movimientos');

  // La pista pagada no cambia la composición y debe seguir siendo repetible sin otro coste.
  await seed(); await evaluate(() => __kiosco.PROC.play(true)); await ready();
  await evaluate(() => document.querySelector('#btnHint').click());
  await wait(() => !!document.querySelector('[data-a="pistaok"]') || __kiosco.G.used === 1);
  await evaluate(() => document.querySelector('[data-a="pistaok"]')?.click());
  await wait(() => __kiosco.G.used === 1 && !__kiosco.G.hintPending && !!__kiosco.G.paidHint && !!__kiosco.RESUME.data());
  const paid = await state(); assert.notEqual(paid.paidHint, 'null');
  await reload(); await resumeFromHome(); const paidRestored = await state();
  for (const key of ['board', 'used', 'hints', 'undos', 'hist', 'paidHint', 'lives']) assert.deepEqual(paidRestored[key], paid[key], key);
  assert.equal(await evaluate(() => document.querySelector('#btnHint').textContent.includes('Repetir pista')), true);
  await evaluate(() => document.querySelector('#btnHint').click());
  const repeated = await state();
  for (const key of ['board', 'used', 'hints', 'undos', 'hist', 'paidHint', 'lives']) assert.deepEqual(repeated[key], paidRestored[key], key);
  assert.equal(await evaluate(() => document.querySelectorAll('#board>.it.hint').length > 0), true);
  await route(firstRoute); await resultReady();
  results.resume.paidHint = { before: paid, after: paidRestored, repeated, optional: await evaluate(() => __kiosco.MASTERY.readGoal(1, __kiosco.G.L)) };
  assert.equal(results.resume.paidHint.optional?.noHints, false);
  checks.push('Pista pagada: se recupera tras recargar y repetirla conserva movimientos, ayudas y vidas; no gana la meta sin pistas');

  // Interrupción deliberada mientras resolveShelf todavía mantiene el estante bloqueado.
  await seed({ motion: 'normal' }); await evaluate(() => __kiosco.PROC.play(true)); await ready();
  const pending = await evaluate(move => { __kiosco.doMove(...move, 'tap'); return { used: __kiosco.G.used, locked: __kiosco.G.lock.size,
    data: __kiosco.RESUME.data(), lives: __kiosco.VIDAS.n }; }, firstRoute[0]);
  assert.equal(pending.used, 1); assert.ok(pending.locked > 0); assert.equal(pending.data.snap.used, 0); assert.equal(pending.data.pending.length, 1);
  await reload(); await resumeFromHome(); const recoveredPending = await state();
  assert.equal(recoveredPending.used, 1); assert.equal(recoveredPending.board, checkpoint.board); assert.equal(recoveredPending.lives, pending.lives);
  assert.equal(recoveredPending.spriteReferences, true); assert.equal(await evaluate(() => __kiosco.RESUME.data().pending.length), 0);
  await evaluate(() => __kiosco.ACCESS.set('motion', 'reduced')); await route(firstRoute.slice(1)); await resultReady();
  results.resume.pending = { beforeReload: { used: pending.used, pending: pending.data.pending, snapshotUsed: pending.data.snap.used }, after: recoveredPending,
    finalUsed: await evaluate(() => __kiosco.G.used) };
  assert.equal(results.resume.pending.finalUsed, 2);
  checks.push('Recarga durante una venta: el movimiento pendiente se reconstruye una sola vez y el total final sigue siendo dos');

  // Hub desde Inicio: seis demostraciones sobre un modelo propio, G sigue siendo null.
  await seed(); await evaluate(() => { window.__phase5PracticeOrigin = __kiosco.G; document.querySelector('#btnPractice').click(); });
  await wait(() => !!document.querySelector('#masteryPracticeHub'));
  const practiceBefore = await evaluate(() => ({ lives: __kiosco.VIDAS.n, progress: JSON.stringify(__kiosco.PROC.S), collection: JSON.stringify(__kiosco.STOCK.collection()) }));
  results.practice.demonstrations = [];
  for (const key of await evaluate(() => Object.keys(__kiosco.PRACTICE.definitions))) {
    await evaluate(key => document.querySelector(`#masteryPracticeHub [data-practice="${key}"]`).click(), key);
    await wait(() => !!document.querySelector('#practiceShell'));
    const view = await evaluate(key => {
      for (const move of __kiosco.PRACTICE.definitions[key].solution) {
        if (move[0] === 'belt') document.querySelector('#practiceBelt').click();
        else { const [a, sa, b, sb] = move; document.querySelector(`#practiceBoard [data-i="${a}"][data-s="${sa}"]`).click(); document.querySelector(`#practiceBoard [data-i="${b}"][data-s="${sb}"]`).click(); }
      }
      return { key, done: __kiosco.PRACTICE.getState().done, sameGame: __kiosco.G === window.__phase5PracticeOrigin };
    }, key);
    assert.equal(view.done, true); assert.equal(view.sameGame, true); results.practice.demonstrations.push(view);
    await evaluate(() => document.querySelector('#practiceBack').click()); await wait(() => !!document.querySelector('#masteryPracticeHub'));
  }
  const practiceAfter = await evaluate(() => ({ lives: __kiosco.VIDAS.n, progress: JSON.stringify(__kiosco.PROC.S), collection: JSON.stringify(__kiosco.STOCK.collection()) }));
  assert.deepEqual(practiceAfter, practiceBefore); await size(320, 480); await evaluate(() => __kiosco.ACCESS.set('textLarge', true));
  results.practice.layout = await overflow('#modal .card'); await capture('52-mostrador-practica-320-grande');
  await evaluate(() => document.querySelector('#masteryPracticeBack').click()); await wait(() => !document.querySelector('#home').classList.contains('off'));
  checks.push('Mostrador desde Inicio: las seis prácticas completan y vuelven al hub sin consumir recursos ni descubrir productos');

  // Colección/stock: la selección la establece A11Y.activate, nunca una asignación artificial a G.sel.
  await seed(); await evaluate(() => __kiosco.PROC.play(true)); await ready();
  const stockBefore = await state();
  assert.equal(await evaluate(() => __kiosco.ACCESS.get('sameProducts')), false);
  assert.equal(await evaluate(() => __kiosco.A11Y.activate(1, 0)), true);
  await evaluate(() => __kiosco.STOCK.sync()); assert.equal(await evaluate(() => document.querySelectorAll('.known-match').length), 0);
  await evaluate(() => { __kiosco.ACCESS.set('sameProducts', true); __kiosco.STOCK.sync(); });
  const highlights = await evaluate(() => ({ selected: !!__kiosco.G.sel, type: __kiosco.G.sel.it.t,
    matches: [...document.querySelectorAll('#board>.it.known-match')].map(el => ({ t: el.it.t, wrapped: el.it.w, layer: el.layer, shelf: el.shelf, slot: el.slot })) }));
  assert.equal(highlights.selected, true); assert.equal(highlights.matches.length, 2, JSON.stringify({...highlights,debug:await evaluate(()=>({inert:document.querySelector('#game').inert,modal:document.querySelector('#modal').textContent,off:document.querySelector('#game').className,cfg:__kiosco.ACCESS.get('sameProducts'),visible:__kiosco.STOCK.known(),items:[...document.querySelectorAll('#board>.it')].map(el=>({t:el.it?.t,w:el.it?.w,i:el.shelf,s:el.slot,layer:el.layer,cls:el.className,same:__kiosco.G.sh[el.shelf]?.f[el.slot]===el.it}))}))}));
  assert.ok(highlights.matches.every(item => item.t === highlights.type && !item.wrapped && item.layer === 0));
  const selectedState = await state();
  for (const key of ['board', 'used', 'hints', 'undos', 'hist', 'lives', 'score']) assert.deepEqual(selectedState[key], stockBefore[key], key);
  await evaluate(() => { window.__phase5StockOrigin = __kiosco.G; document.querySelector('#btnCfg').click(); document.querySelector('#cfgKnown').click(); });
  await wait(() => document.querySelector('#modal h1')?.textContent === 'Stock conocido');
  results.stock = { highlights, known: await evaluate(() => __kiosco.STOCK.known()), collection: await evaluate(() => __kiosco.STOCK.collection()) };
  assert.equal(results.stock.known.total, 6); assert.equal(results.stock.collection.known, 2);
  assert.equal(await evaluate(() => __kiosco.G === window.__phase5StockOrigin), true);
  await size(320, 480); await evaluate(() => __kiosco.ACCESS.set('textLarge', true)); results.stock.layout = await overflow('#modal .card'); await capture('53-stock-conocido-320-grande');
  await evaluate(() => { document.querySelector('#modal').classList.add('off'); __kiosco.HOME.show(); document.querySelector('#btnCollection').click(); });
  await wait(() => document.querySelector('#modal h1')?.textContent === 'Colección');
  results.stock.collectionLayout = await overflow('#modal .card'); await capture('54-coleccion-reconocida-320');
  await size(844, 390); results.stock.landscape = await overflow('#modal .card'); await capture('54b-coleccion-horizontal');
  assert.equal(await evaluate(() => document.querySelectorAll('.stock-card:not(.stock-locked) img').length), 2);
  assert.equal(await evaluate(() => document.querySelectorAll('.stock-locked img').length), 0);
  assert.equal(await evaluate(() => __kiosco.G === window.__phase5StockOrigin && __kiosco.G.used === 0), true);
  checks.push('Colección y stock: sólo dos productos vistos; iguales optin sobre selección real; paneles sin coste y sin sprites de desconocidos');

  // Fixture causal explícito: una venta permite pasar una capa que forma la segunda venta.
  results.fixtures.push('Cadena: composición de prueba 1×2 con una capa trasera de tres alfajores; una colocación dispara dos ventas. No es un nivel curado ni una victoria histórica del usuario.');
  await seed(); await evaluate(() => {
    const L = { n: 1, cols: 1, rows: 2, par: 1, moves: 4, baseMoves: 4, campaignVersion: 99, rulesVersion: 'av-stars-v1', title: 'Fixture causal',
      shelves: [{ f: ['mate', 'mate', null], b: [['alfajor', 'alfajor', 'alfajor']], k: 0 }, { f: ['mate', null, null], b: [], k: 0 }] };
    __kiosco.startLevel(1, true, L, 'av');
  }); await ready();
  const chainLives = await evaluate(() => __kiosco.VIDAS.n); await route([[1, 0, 0, 2]]); await resultReady();
  results.chain = await evaluate(() => ({ used: __kiosco.G.used, sales: __kiosco.G.m, text: document.querySelector('#masteryChain').textContent,
    moveId: document.querySelector('#masteryChain').dataset.moveId, motion: document.querySelector('#masteryChain').dataset.motion,
    score: __kiosco.G.score, expectedScore: 2 * (__kiosco.G.L.pts || 100) + (__kiosco.G.L.moves - __kiosco.G.used) * 20, lives: __kiosco.VIDAS.n }));
  assert.equal(results.chain.used, 1); assert.equal(results.chain.sales, 2); assert.match(results.chain.text, /Una jugada, 2 ventas/);
  assert.ok(results.chain.moveId); assert.equal(results.chain.motion, 'reduced'); assert.equal(results.chain.score, results.chain.expectedScore); assert.equal(results.chain.lives, chainLives);
  await capture('55-dos-ventas-una-jugada-fixture'); checks.push('Cadena causal: un movimiento, dos ventas registradas, sin premio extra de puntos ni vidas');

  // Reloj de aplicación simulado únicamente en esta página; no se cambia el reloj del equipo.
  results.fixtures.push('Calendario futuro: APP.hoy se sustituye en la página por 2027-01-01; se ejecuta la ruta del catálogo de esa fecha, sin tocar reloj nativo ni API remota.');
  await seed({ account: 'aso' }); await size(360, 640);
  await evaluate(() => { __kiosco.APP.hoy = () => '2027-01-01'; __kiosco.APP.fecha = '2027-01-01'; __kiosco.DIA.reset(); return __kiosco.DIA.play(); }); await ready();
  const calendarLevel = await evaluate(() => ({ fecha: __kiosco.G.L.fecha, ver: __kiosco.G.L.ver, sourceLevel: __kiosco.G.L.sourceLevel, seed: __kiosco.G.L.seed, moves: __kiosco.G.L.moves }));
  assert.equal(calendarLevel.fecha, '2027-01-01'); assert.equal(calendarLevel.ver, 'v3c1'); assert.equal(calendarLevel.sourceLevel, 8);
  await route(await evaluate(() => __kiosco.DAILY_CALENDAR.solution('2027-01-01'))); await resultReady();
  results.calendar = { level: calendarLevel, result: await evaluate(() => __kiosco.DIA.resultData()) };
  const daily = results.calendar.result.attempt, breakdown = daily.breakdown;
  assert.equal(daily.won, true); assert.equal(daily.points, Math.max(0, breakdown.salesPoints + breakdown.movesBonus - breakdown.penalty));
  assert.equal(daily.moves, await evaluate(() => __kiosco.DAILY_CALENDAR.solution('2027-01-01').length));
  assert.equal(daily.score, daily.points + daily.medalBonus); await capture('56-calendario-futuro-fecha-simulada');
  checks.push('Calendario futuro con fecha simulada: una ruta curada termina en DOM real y conserva fórmula contractual de puntos/medalla');

  // Restaurar fecha y preferencias desde las fuentes al finalizar el helper.
  await reload();
  results.captures = captures; results.status = 'passed';
  fs.writeFileSync(path.join(output, 'fifth-extra.json'), JSON.stringify(results, null, 2));
  return results;
}
module.exports = { run };
