/* Extensión headless de la cuarta tanda. Sólo usa el perfil temporal del arnés.
   Los historiales sembrados son fixtures explícitos; no representan 80 niveles jugados por una persona. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function run({ evaluate, wait, send, photo, size, checks, output, url }) {
  const results = { date: new Date().toISOString(), mode: 'Chrome headless con perfil temporal', fixtures: [], journey: {}, daily: {}, debug: {} };
  const captures = [];
  const capture = async name => { await photo(name); captures.push(name + '.png'); };
  const reload = async () => { await send('Page.reload'); await wait(() => !!window.__kiosco?.DIAG && !!window.__kiosco?.JOURNEY); };
  async function seed({ progress, daily, records } = {}) {
    await evaluate(({ progress, daily, records }) => {
      // El navegador fue creado por browser-check con un user-data-dir temporal.
      localStorage.clear(); sessionStorage.clear();
      localStorage.setItem('kiosco-cuenta-prueba', 'aso');
      localStorage.setItem('kiosco-p12', JSON.stringify({ best: {}, open: 1, tut: true, avIntro: true,
        vistas: { persiana: true, envuelto: true, rotativa: true, caja: true, caramelo: true, pedido: true, vuelto: true } }));
      localStorage.setItem('kiosco-accesibilidad', JSON.stringify({ motion: 'reduced', textLarge: false, vibration: false, beltSteps: true }));
      localStorage.setItem('kiosco-sonido', JSON.stringify({ sfx: false, mus: false, vs: .8, vm: .5 }));
      if (progress) localStorage.setItem('kiosco-proc', JSON.stringify(progress));
      if (daily) localStorage.setItem('kiosco-dia', JSON.stringify(daily));
      if (records) localStorage.setItem('kiosco-record', JSON.stringify(records));
    }, { progress, daily, records });
    await reload();
    assert.equal(await evaluate(() => __kiosco.DIAG.active), false);
  }
  const ready = async () => {
    await evaluate(() => { while (document.querySelector('#tutNext') && !document.querySelector('#modal').classList.contains('off')) document.querySelector('#tutNext').click(); });
    await wait(() => !!__kiosco.G?.geo && !__kiosco.G.cuenta && !__kiosco.G.lock.size && document.querySelector('#modal').classList.contains('off'));
  };
  const resultReady = async () => {
    await wait(() => !!__kiosco.G?.resultHandled && !document.querySelector('#modal').classList.contains('off') && !!document.querySelector('#rScore, #rStars, #rMedal'));
    await wait(() => !__kiosco.G?.presentation || __kiosco.G.presentation.disposed);
  };
  async function route(moves) {
    return evaluate(async moves => {
      const api = __kiosco, owner = api.G, started = owner.used;
      async function idle() {
        const until = Date.now() + 8000;
        while (owner.lock.size && Date.now() < until) await new Promise(r => setTimeout(r, 20));
        if (api.G !== owner || owner.lock.size) throw Error('La resolución cambió de partida o no terminó');
      }
      for (const [a, sa, b, sb] of moves) {
        await idle(); if (owner.over) throw Error('La ruta continuó después del resultado');
        const belt = owner.sh[a].belt ? [a, sa] : owner.sh[b].belt ? [b, sb] : null;
        if (owner.sh[a].belt && owner.sh[b].belt && a !== b) throw Error('La ruta necesita dos pliegos a la vez');
        if (belt) {
          let tries = 0;
          while (!api.A11Y.candidates().some(p => p.i === belt[0] && p.s === belt[1]))
            if (!api.BELT.step() || ++tries > owner.nb * 3 + 3) throw Error('No apareció el pliego de la ruta');
        }
        const source = owner.sh[a].f[sa], target = owner.sh[b].f[sb];
        if (!source || source.t === KE.BOX || source.t === KE.WILD || target !== null || owner.sh[a].k > owner.m || owner.sh[b].k > owner.m)
          throw Error('Movimiento de fixture ilegal');
        const before = owner.used; api.doMove(a, sa, b, sb, 'tap');
        if (owner.used !== before + 1) throw Error('El movimiento no cobró exactamente uno');
        await idle();
      }
      return { moves: moves.length, spent: owner.used - started, used: owner.used };
    }, moves);
  }
  async function overflow(selector) {
    const measurement = await evaluate(selector => {
      const frame = document.querySelector(selector); if (!frame) return { missing: selector };
      const r = frame.getBoundingClientRect(), left = Math.max(0, r.left), right = Math.min(innerWidth, r.right);
      const outside = [...frame.querySelectorAll('button,p,summary,h1,h3,.desglose,.daily-records,.journey-goal')].filter(e => e.getClientRects().length).filter(e => {
        const b = e.getBoundingClientRect(); return b.width > 0 && (b.left < left - 2 || b.right > right + 2);
      }).map(e => ({ tag: e.tagName, text: e.textContent.trim().slice(0, 80), left: e.getBoundingClientRect().left, right: e.getBoundingClientRect().right }));
      return { viewport: innerWidth, documentWidth: document.documentElement.scrollWidth, frameLeft: r.left, frameRight: r.right, outside };
    }, selector);
    assert.equal(measurement.missing, undefined, JSON.stringify(measurement));
    assert.ok(measurement.frameLeft >= -2 && measurement.frameRight <= measurement.viewport + 2, JSON.stringify(measurement));
    assert.ok(measurement.documentWidth <= measurement.viewport + 2, JSON.stringify(measurement));
    assert.deepEqual(measurement.outside, [], JSON.stringify(measurement));
    return measurement;
  }
  const currentDay = await evaluate(() => __kiosco.APP.hoy());
  const firstLevel = await evaluate(() => ({ ...__kiosco.CAMPAIGN.get(1), levelId: 'av:v1:1', seed: __kiosco.CAMPAIGN.meta(1).seed, rulesVersion: 'av-stars-v1' }));
  const firstRoute = await evaluate(() => __kiosco.CAMPAIGN.solution(1));
  assert.equal(firstRoute.length, 2);

  // Mapa: cero estrellas es una victoria real; un nivel disponible sin victoria no lo es.
  results.fixtures.push('Mapa: nivel 1 ganado con 0 estrellas; nivel 2 disponible sin victoria; 3 actual; posteriores cerrados.');
  await seed({ progress: { n: 3, done: { 1: 0 }, lv: { 1: firstLevel }, levelVersions: { 1: 1 }, levelRecords: { '1@1': 0 }, debugGranted: { 1: false } } });
  await size(320, 568); await evaluate(() => __kiosco.PROC.map());
  results.journey.map = await evaluate(() => {
    const tile = n => document.querySelector(`.lvl[data-n="${n}"]`), view = __kiosco.PROC.journey();
    const map = document.querySelector('#mapScroll'), groups = [...map.querySelectorAll('.journey-barrio[data-barrio]')];
    return { groups: groups.length, won: view.won, stars: view.stars,
      headings: groups.map(group => group.querySelector('h2.journey-summary')?.textContent.trim()),
      visiblePerGroup: groups.map(group => [...group.querySelectorAll('.lvl')].filter(level => level.getClientRects().length).length),
      replacedControls: !!map.querySelector('details,summary,.journey-overview,#journeyContinue'),
      first: { state: tile(1).dataset.state, label: tile(1).getAttribute('aria-label'), disabled: tile(1).disabled },
      second: tile(2).dataset.state, current: { state: tile(3).dataset.state, aria: tile(3).getAttribute('aria-current') },
      closed: { state: tile(4).dataset.state, disabled: tile(4).disabled } };
  });
  assert.equal(results.journey.map.groups, 8); assert.equal(results.journey.map.won, 1); assert.equal(results.journey.map.stars, 0);
  assert.deepEqual(results.journey.map.headings, ['Boedo', 'Almagro', 'San Telmo', 'Barracas', 'La Boca', 'Abasto', 'Once', 'Mataderos']);
  assert.deepEqual(results.journey.map.visiblePerGroup, Array(8).fill(10)); assert.equal(results.journey.map.replacedControls, false);
  assert.equal(results.journey.map.first.state, 'won'); assert.equal(results.journey.map.first.disabled, false); assert.match(results.journey.map.first.label, /Ganado con 0 estrellas/);
  assert.equal(results.journey.map.second, 'available'); assert.deepEqual(results.journey.map.current, { state: 'current', aria: 'step' });
  assert.deepEqual(results.journey.map.closed, { state: 'closed', disabled: true });
  results.journey.map.overflow = await overflow('#mapScroll'); await capture('40-mapa-ocho-barrios-320');
  await size(844, 390);
  results.journey.map.horizontal = await overflow('#mapScroll'); await capture('40b-mapa-barrios-horizontal');
  await evaluate(() => document.querySelector('#mapScroll .lvl[data-n="1"]').focus());
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r', unmodifiedText: '\r' });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await wait(() => __kiosco.G?.n === 1 && !document.querySelector('#game').classList.contains('off'));
  await ready();
  await evaluate(() => document.querySelector('#btnMap').click());
  await wait(() => !document.querySelector('#map').classList.contains('off') && document.activeElement?.dataset.n === '1');
  checks.push('Mapa continuo: ocho barrios visibles, estados distintos y repetición por teclado con regreso a la misma ficha');

  // Un recorrido ejecutado: la pista cuesta uno; repetir el mismo tablero mejora exactamente uno.
  await seed(); await size(360, 640); await evaluate(() => __kiosco.PROC.play(true)); await ready();
  const livesBefore = await evaluate(() => __kiosco.VIDAS.n);
  await evaluate(() => document.querySelector('#btnHint').click());
  await wait(() => !!document.querySelector('[data-a="pistaok"]'));
  await evaluate(() => document.querySelector('[data-a="pistaok"]').click());
  await wait(() => __kiosco.G.used === 1 && !__kiosco.G.hintPending);
  await route(firstRoute); await resultReady();
  results.journey.first = await evaluate(() => ({ used: __kiosco.G.used, stars: __kiosco.PROC.S.done[1], goal: __kiosco.PROC.replayGoal(1), lives: __kiosco.VIDAS.n,
    diagnostic: __kiosco.DIAG.verify(__kiosco.DIAG.data()) }));
  assert.equal(results.journey.first.used, 3); assert.equal(results.journey.first.stars, 2); assert.equal(results.journey.first.goal.bestUsed, 3);
  assert.equal(results.journey.first.goal.movesToSave, 1); assert.equal(results.journey.first.goal.targetUsed, 2); assert.equal(results.journey.first.lives, livesBefore);
  assert.equal(results.journey.first.diagnostic.ok, true); assert.equal(results.journey.first.diagnostic.synthetic, false);
  await evaluate(() => { document.querySelector('#modal').classList.add('off'); return __kiosco.PROC.replay(1); }); await ready();
  await route(firstRoute); await resultReady();
  results.journey.improved = await evaluate(() => ({ used: __kiosco.G.used, stars: __kiosco.PROC.S.done[1], goal: __kiosco.PROC.replayGoal(1), text: document.querySelector('#modal').textContent, lives: __kiosco.VIDAS.n }));
  assert.equal(results.journey.improved.used, 2); assert.equal(results.journey.improved.stars, 3); assert.equal(results.journey.improved.goal.bestUsed, 2);
  assert.equal(results.journey.improved.goal.canImprove, false); assert.match(results.journey.improved.text, /1 menos que tu mejor anterior/); assert.equal(results.journey.improved.lives, livesBefore);
  await capture('41-meta-replay-mejora-un-movimiento');
  checks.push('Nivel 1 jugado: pista y dos movimientos dan dos estrellas; repetir dos movimientos mejora uno y da tres');

  // Cierre: historia artificial explícita de 79 victorias y ruta DOM real sólo del nivel 80.
  results.fixtures.push('Cierre: historial sembrado de 79 victorias (nivel 1 con 0 estrellas); sólo se ejecuta la ruta real del nivel 80.');
  const historical = { n: 80, done: {}, lv: {}, levelVersions: {}, levelRecords: {}, debugGranted: {} };
  for (let n = 1; n < 80; n++) { historical.done[n] = n === 1 ? 0 : 3; historical.levelVersions[n] = 1; historical.levelRecords[n + '@1'] = historical.done[n]; historical.debugGranted[n] = false; }
  await seed({ progress: historical }); await evaluate(() => __kiosco.PROC.play(true)); await ready();
  await route(await evaluate(() => __kiosco.CAMPAIGN.solution(80))); await resultReady();
  results.journey.closure = await evaluate(() => ({ n: __kiosco.G.n, used: __kiosco.G.used, won: !!__kiosco.G.won, view: { won: __kiosco.PROC.journey().won, pending: __kiosco.PROC.journey().pending }, text: document.querySelector('#modal').textContent }));
  assert.equal(results.journey.closure.n, 80); assert.equal(results.journey.closure.won, true); assert.equal(results.journey.closure.view.won, 80); assert.equal(results.journey.closure.view.pending, 1);
  assert.match(results.journey.closure.text, /Recorrido completo|Completaste el recorrido/); assert.match(results.journey.closure.text, /mejorar las estrellas de 1 nivel/);
  await size(320, 568); results.journey.closure.overflow = await overflow('#modal .card'); await capture('42-cierre-80-historial-fixture-320');
  checks.push('Cierre 80: ruta real del último nivel sobre un historial fixture de 79, con una meta pendiente visible');

  const dailyLevel = { ...firstLevel, n: 1, fecha: currentDay, ver: 'v2', rulesVersion: 'daily-score-v1', pts: 100, moves: 5, s3: 2, s2: 3 };
  results.fixtures.push('Diario: composición explícita de seis productos/5 movimientos, sin generador; historia gold100 usada sólo para probar conservación de medalla frente a récord de puntos.');
  await seed({ daily: { fecha: currentDay, jugadas: [], L: dailyLevel } });
  await evaluate(() => __kiosco.DIA.play()); await ready(); await route(firstRoute); await resultReady();
  results.daily.win = await evaluate(() => __kiosco.DIA.resultData());
  assert.equal(results.daily.win.attempt.won, true); assert.equal(results.daily.win.attempt.medal, 'gold'); assert.equal(results.daily.win.attempt.moves, 2);
  assert.deepEqual(results.daily.win.attempt.breakdown, { salesPoints: 200, movesBonus: 60, penalty: 0 }); assert.equal(results.daily.win.attempt.points, 260);
  results.daily.win.overflow = await overflow('#modal .card'); await capture('43-diario-oro-desglose-320');
  await size(320, 480); await evaluate(() => __kiosco.ACCESS.set('textLarge', true));
  assert.equal(await evaluate(() => document.activeElement.tagName === 'H1' && document.activeElement.getBoundingClientRect().top >= 0), true);
  results.daily.win.largeText = await overflow('#modal .card'); await capture('43a-diario-texto-grande-320x480');
  await evaluate(() => { const s = document.querySelector('.daily-scoring summary'); s.focus(); });
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  assert.equal(await evaluate(() => document.querySelector('.daily-scoring').open), true);
  await evaluate(() => { const b = [...document.querySelectorAll('#modal button')].filter(b => !b.disabled); b[b.length - 1].focus(); });
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  assert.equal(await evaluate(() => document.activeElement === document.querySelector('.daily-scoring summary')), true);
  await evaluate(() => __kiosco.ACCESS.set('textLarge', false)); await size(320, 568);
  checks.push('Mapa horizontal y acordeón por teclado; resultado diario con texto grande320×480, foco inicial visible y Tab dentro del diálogo');

  await seed({ daily: { fecha: currentDay, jugadas: [], L: { ...dailyLevel, moves: 1 } } });
  await evaluate(() => __kiosco.DIA.play()); await ready();
  await evaluate(() => document.querySelector('#btnHint').click()); await wait(() => !!document.querySelector('[data-a="pistaok"]'));
  await evaluate(() => document.querySelector('[data-a="pistaok"]').click()); await wait(() => __kiosco.G.pen === 100 && !__kiosco.G.hintPending);
  await route([[1, 0, 2, 2]]); await resultReady();
  results.daily.loss = await evaluate(() => __kiosco.DIA.resultData());
  assert.equal(results.daily.loss.attempt.won, false); assert.equal(results.daily.loss.attempt.medal, 'bronze'); assert.equal(results.daily.loss.attempt.points, 0);
  assert.deepEqual(results.daily.loss.attempt.breakdown, { salesPoints: 0, movesBonus: 0, penalty: 100 }); await overflow('#modal .card'); await capture('43b-diario-derrota-clamp-cero-320');

  const oldGold = { estado: 'ganó', puntos: 100, estrellas: 3, movimientos: 2, medal: 'gold' };
  await seed({ daily: { fecha: currentDay, jugadas: [oldGold], L: dailyLevel }, records: { dia: { fecha: currentDay, puntos: 100 }, siempre: { fecha: currentDay, puntos: 100 } } });
  await evaluate(() => __kiosco.DIA.play()); await ready(); await route([[1, 0, 2, 2], [2, 2, 1, 0], ...firstRoute]); await resultReady();
  results.daily.replay = await evaluate(() => ({ ...__kiosco.DIA.resultData(), text: document.querySelector('#modal').textContent }));
  assert.equal(results.daily.replay.attempt.medal, 'bronze'); assert.equal(results.daily.replay.attempt.points, 220); assert.equal(results.daily.replay.bestToday.medal, 'gold');
  assert.equal(results.daily.replay.bestToday.points, 100); assert.equal(results.daily.replay.allTime.puntos, 220); assert.equal(results.daily.replay.keptPrevious, true); assert.equal(results.daily.replay.newRecord, true);
  assert.match(results.daily.replay.text, /Se conserva tu marca de (hoy|esta fecha) con oro y 100 puntos/); assert.doesNotMatch(results.daily.replay.text, /Nuevo récord general/);
  results.daily.replay.overflow = await overflow('#modal .card'); await capture('43c-diario-oro-conservado-record-puntos-320');
  await reload(); await evaluate(() => __kiosco.DIA.verResultado());
  results.daily.legacy = await evaluate(() => ({ result: __kiosco.DIA.resultData(), text: document.querySelector('#modal').textContent, hasBonus: !!document.querySelector('#rBonus') }));
  assert.equal(results.daily.legacy.result.attempt.medal, 'gold'); assert.equal(results.daily.legacy.result.attempt.breakdown, null); assert.equal(results.daily.legacy.hasBonus, false);
  assert.match(results.daily.legacy.text, /no tiene un desglose/); await overflow('#modal .card'); await capture('43d-diario-guardado-sin-desglose-320');
  checks.push('Diario: victoria, derrota con penalidad/clamp, mejor oro conservado frente a nuevo récord de puntos y legado sin desglose');

  // Entrada y salida reales por recarga; comparar claves nativas durante el sandbox.
  await evaluate(L => localStorage.setItem('kiosco-proc', JSON.stringify({ n: 3, done: { 1: 0 }, lv: { 1: L },
    levelVersions: { 1: 1 }, levelRecords: { '1@1': 0 }, debugGranted: { 1: false } })), firstLevel);
  await reload();
  await evaluate(() => { document.querySelector('#modal').classList.add('off'); __kiosco.HOME.show(); __kiosco.DBGUI.abrir(); });
  const realBefore = await evaluate(() => {
    const lives = __kiosco.VIDAS.n;
    return { native: Object.fromEntries(Object.keys(localStorage).filter(k => !k.startsWith('kiosco-debug-v1:')).map(k => [k, localStorage.getItem(k)])),
      progress: { n: __kiosco.PROC.S.n, done: __kiosco.PROC.S.done }, lives, records: __kiosco.DIA.records() };
  });
  async function transition(method, active) {
    try { await evaluate(method => __kiosco.DIAG[method](), method); }
    catch (error) { if (!/context.*destroyed|cannot find context|Execution context/i.test(error.message)) throw error; }
    await wait(active ? () => !!window.__kiosco?.DIAG.active : () => !!window.__kiosco?.DIAG && !window.__kiosco.DIAG.active);
  }
  await transition('ensureSandbox', true);
  const nativeAtEntry = await evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => !k.startsWith('kiosco-debug-v1:')).map(k => [k, localStorage.getItem(k)])));
  for (const key of new Set([...Object.keys(realBefore.native), ...Object.keys(nativeAtEntry)])) {
    if (key === 'kiosco-vidas') {
      // El reloj real puede actualizar visto entre la captura y la recarga. Saldo e intentos deben coincidir.
      const before = JSON.parse(realBefore.native[key]), entered = JSON.parse(nativeAtEntry[key]); delete before.visto; delete entered.visto;
      assert.deepEqual(entered, before);
    } else assert.equal(nativeAtEntry[key], realBefore.native[key], key);
  }
  assert.equal(await evaluate(() => __kiosco.PROC.S.n), 1); assert.equal(await evaluate(() => __kiosco.PROC.journey().won), 0);
  await evaluate(() => { __kiosco.ACCESS.set('motion', 'reduced'); __kiosco.SND.set('mus', false); __kiosco.SND.set('sfx', false); return __kiosco.PROC.play(true); }); await ready();
  await evaluate(() => { __kiosco.DBGUI.abrir(); document.querySelector('#d_g0').click(); }); await resultReady();
  results.debug.win = await evaluate(() => { const data = __kiosco.DIAG.data(); return { data, verification: __kiosco.DIAG.verify(data) }; });
  assert.equal(results.debug.win.verification.ok, true); assert.equal(results.debug.win.verification.synthetic, true); assert.equal(results.debug.win.verification.solution, false);
  assert.equal(results.debug.win.data.actions.find(a => a.type === 'force-win').stars, 0);
  await evaluate(() => document.querySelector('#d_retry').click()); await ready();
  await evaluate(() => document.querySelector('#d_stuck').click()); await resultReady();
  results.debug.loss = await evaluate(() => { const data = __kiosco.DIAG.data(); return { data, verification: __kiosco.DIAG.verify(data) }; });
  assert.equal(results.debug.loss.verification.ok, true); assert.equal(results.debug.loss.verification.synthetic, true); assert.equal(results.debug.loss.data.final.result, 'stuck');
  await evaluate(() => { document.querySelector('#d_v0').click(); document.querySelector('#d_n').value = '6'; document.querySelector('#d_ir').click(); });
  const nativeDuring = await evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => !k.startsWith('kiosco-debug-v1:')).map(k => [k, localStorage.getItem(k)])));
  assert.deepEqual(nativeDuring, nativeAtEntry, 'Las acciones aisladas no deben cambiar ninguna clave local nativa');
  assert.equal(await evaluate(() => __kiosco.VIDAS.n), 0); results.debug.nativeUnchanged = true; await capture('44-debug-pruebas-aisladas-320');
  await transition('exitSandbox', false);
  const restored = await evaluate(() => ({ progress: { n: __kiosco.PROC.S.n, done: __kiosco.PROC.S.done }, lives: __kiosco.VIDAS.n, records: __kiosco.DIA.records(), flag: sessionStorage.getItem('kiosco-debug-sandbox') }));
  assert.deepEqual(restored.progress, realBefore.progress); assert.equal(restored.lives, realBefore.lives); assert.deepEqual(restored.records, realBefore.records); assert.equal(restored.flag, null);
  results.debug.restored = true;
  checks.push('Debug por recarga: cero estrellas y derrota sintéticas verificadas; vidas/progreso/claves nativas intactos y restaurados al salir');
  fs.writeFileSync(path.join(output, 'cuarta-tanda-resultados.json'), JSON.stringify({ ...results, captures, url }, null, 2));
  fs.writeFileSync(path.join(output, 'diagnostico-sintetico-0-estrellas.json'), JSON.stringify(results.debug.win.data, null, 2));
  fs.writeFileSync(path.join(output, 'diagnostico-sintetico-derrota.json'), JSON.stringify(results.debug.loss.data, null, 2));
  return results;
}

module.exports = { run };
