/* Resultados simplificados, sólo en el perfil temporal del arnés de Chrome.
   Las góndolas y los historiales indicados abajo son fixtures: las victorias/derrotas
   se producen con movimientos legales del runtime, nunca llamando a win()/done().
   No abre un navegador, no captura imágenes y no modifica las fuentes del juego. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function run({ evaluate, wait, size, send, checks, output, url }) {
  const report = {
    date: new Date().toISOString(), version: require('../package.json').version,
    method: 'Fixtures explícitos en el perfil temporal; movimientos legales con doMove y controles DOM. Sin capturas, navegador nuevo ni entrada del escritorio.',
    fixtures: [], adventure: {}, daily: {}, layouts: [], warnings: [], passed: false
  };
  const ready = () => wait(() => !!__kiosco.G?.geo && !__kiosco.G.cuenta && !__kiosco.G.lock.size &&
    document.querySelector('#modal').classList.contains('off'));
  const resultReady = () => wait(() => !!__kiosco.G?.resultHandled &&
    !document.querySelector('#modal').classList.contains('off') &&
    !!document.querySelector('#rStars,#rMedal') && (!__kiosco.G.presentation || __kiosco.G.presentation.disposed));
  async function seed({ progress, daily, records } = {}) {
    await evaluate(({ progress, daily, records }) => {
      if (!['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname) || __kiosco.APP.app)
        throw Error('Los fixtures requieren el servidor local y el perfil temporal del arnés.');
      if (__kiosco.G) { __kiosco.G.over = true; __kiosco.G.resultHandled = 'fixture-result-reset'; }
      __kiosco.RESUME.clear(); __kiosco.VIDAS.sinCobro();
      localStorage.clear(); sessionStorage.clear();
      localStorage.setItem('kiosco-cuenta-prueba', 'aso');
      localStorage.setItem('kiosco-p12', JSON.stringify({ best: {}, open: 1, tut: true, avIntro: true,
        vistas: { persiana: true, envuelto: true, rotativa: true, caja: true, caramelo: true, pedido: true, vuelto: true } }));
      localStorage.setItem('kiosco-accesibilidad', JSON.stringify({ motion: 'reduced', textLarge: false, vibration: false, beltSteps: true }));
      localStorage.setItem('kiosco-sonido', JSON.stringify({ sfx: false, mus: false, vs: .35, vm: .45 }));
      if (progress) localStorage.setItem('kiosco-proc', JSON.stringify(progress));
      if (daily) localStorage.setItem('kiosco-dia', JSON.stringify(daily));
      if (records) localStorage.setItem('kiosco-record', JSON.stringify(records));
    }, { progress, daily, records });
    await send('Page.reload');
    await wait(() => !!window.__kiosco?.JOURNEY && !!window.__kiosco?.DIA);
    assert.equal(await evaluate(() => !__kiosco.DIAG.active && __kiosco.P12.asociado && !__kiosco.APP.app), true);
  }
  async function route(moves) {
    return evaluate(async moves => {
      const api = __kiosco, owner = api.G, started = owner.used;
      for (const [a, sa, b, sb] of moves) {
        const until = Date.now() + 8000;
        while (owner.lock.size && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 20));
        if (api.G !== owner || owner.over || owner.lock.size) throw Error('La ruta cambió de intento o la resolución no terminó.');
        const before = owner.used, item = owner.sh[a]?.f[sa];
        if (api.doMove(a, sa, b, sb, 'tap', item) !== true || owner.used !== before + 1)
          throw Error('El movimiento legal no fue aceptado exactamente una vez.');
      }
      return { moves: moves.length, spent: owner.used - started };
    }, moves);
  }
  const noExtraGoals = async () => {
    const value = await evaluate(() => ({
      forbidden: !!document.querySelector('#modal .journey-goal,#modal .mastery-result,#modal .mastery-goal,#modal .daily-records,#modal .daily-scoring,#modal [data-a="improve"]'),
      text: document.querySelector('#modal').textContent.replace(/\s+/g, ' ').trim()
    }));
    assert.equal(value.forbidden, false, value.text);
    assert.doesNotMatch(value.text, /récord|meta opcional|próxima meta|mejor registro|cómo se comparan|bonus de medalla|Esta partida:\s*\d+\s*\+/i);
    return value.text;
  };
  async function measureActions(view) {
    const sample = await evaluate(() => {
      const card = document.querySelector('#modal .card');
      if (!card || document.querySelector('#modal').classList.contains('off')) throw Error('Falta el diálogo de resultado.');
      const rect = element => { const r = element.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
      const shown = element => { const s = getComputedStyle(element); return element.getClientRects().length && s.display !== 'none' && s.visibility !== 'hidden' && !element.closest('[hidden],.off,[inert]'); };
      function clipFor(element) {
        const clip = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
        for (let p = element.parentElement; p; p = p.parentElement) {
          const s = getComputedStyle(p), r = p.getBoundingClientRect();
          if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) { clip.left = Math.max(clip.left, r.left); clip.right = Math.min(clip.right, r.right); }
          if (/(auto|scroll|hidden|clip)/.test(s.overflowY)) { clip.top = Math.max(clip.top, r.top); clip.bottom = Math.min(clip.bottom, r.bottom); }
        }
        return clip;
      }
      const inClip = (r, clip) => r.left >= clip.left - 1 && r.top >= clip.top - 1 && r.right <= clip.right + 1 && r.bottom <= clip.bottom + 1;
      card.scrollTop = 0; card.scrollLeft = 0;
      const buttons = [...card.querySelectorAll('button')].filter(button => !button.disabled && shown(button));
      const initial = buttons.map(button => ({ label: button.textContent.replace(/\s+/g, ' ').trim(), action: button.dataset.a || button.id,
        rect: rect(button), fullyVisible: inClip(rect(button), clipFor(button)) }));
      const focused = buttons.map((button, index) => {
        card.scrollTop = 0; button.focus();
        const r = rect(button), clip = clipFor(button), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
        const hit = document.elementFromPoint(x, y);
        return { ...initial[index], focused: document.activeElement === button, focusRect: r,
          visibleAfterFocus: inClip(r, clip), scrollTopAfterFocus: card.scrollTop,
          centerReceivesPointer: !!hit && (hit === button || button.contains(hit)) };
      });
      card.scrollTop = 0;
      const heading = card.querySelector('h1'); if (heading) heading.focus({ preventScroll: true });
      return { viewport: [innerWidth, innerHeight], textLarge: __kiosco.ACCESS.textLarge,
        card: rect(card), clientHeight: card.clientHeight, scrollHeight: card.scrollHeight,
        scrollRequired: card.scrollHeight > card.clientHeight + 1, documentWidth: document.documentElement.scrollWidth,
        buttons: focused, initialActionsOutside: initial.filter(button => !button.fullyVisible).map(button => button.action) };
    });
    sample.view = view; report.layouts.push(sample);
    assert.ok(sample.buttons.length > 0, 'El resultado debe tener acciones.');
    assert.ok(sample.documentWidth <= sample.viewport[0] + 2, JSON.stringify(sample));
    assert.ok(sample.card.left >= -2 && sample.card.right <= sample.viewport[0] + 2 && sample.card.top >= -2 && sample.card.bottom <= sample.viewport[1] + 2, JSON.stringify(sample));
    for (const button of sample.buttons) {
      assert.ok(button.focused && button.visibleAfterFocus && button.centerReceivesPointer, 'Acción no alcanzable con foco: ' + JSON.stringify(button));
      assert.ok(button.focusRect.height >= 47.5, 'Acción menor a 48 px: ' + JSON.stringify(button));
    }
    if (sample.initialActionsOutside.length) report.warnings.push({ view, viewport: sample.viewport, textLarge: sample.textLarge,
      issue: 'Hay acciones que requieren desplazar el resultado al abrir. El foco las alcanza.', actions: sample.initialActionsOutside });
    return sample;
  }
  const sizes = [[320, 480], [360, 640], [390, 844], [412, 915], [844, 390], [1366, 768]];
  async function dailyLayouts(name) {
    for (const [width, height] of sizes) {
      await size(width, height);
      await evaluate(value => __kiosco.ACCESS.set('textLarge', value), width === 320 && height === 480);
      await noExtraGoals(); await measureActions(name);
    }
  }
  try {
    if (url) { await send('Page.navigate', { url }); await wait(() => !!window.__kiosco); }
    const day = await evaluate(() => __kiosco.APP.hoy());
    const base = await evaluate(() => ({ ...__kiosco.CAMPAIGN.get(1), n: 1, levelId: 'fixture:simple-results:1', rulesVersion: 'av-stars-v1' }));
    const solution = await evaluate(() => __kiosco.CAMPAIGN.solution(1));
    assert.equal(solution.length, 2);
    const cycle = [[1, 0, 2, 2], [2, 2, 1, 0]];

    // Seis jugadas legales sobre la góndola 1; presupuesto fixture 6 para terminar con cero estrellas.
    const zeroLevel = { ...base, moves: 6, baseMoves: 6, moves0: 6 };
    report.fixtures.push('Aventura: composición real del catálogo 1 con presupuesto fixture de 6 movimientos; dos ciclos legales sin ventas y la solución de dos pasos. No es el nivel 1 de campaña sin modificar.');
    await seed({ progress: { n: 1, cur: zeroLevel, done: {}, lv: {}, levelVersions: { 1: 1 } } });
    await size(360, 640); await evaluate(() => __kiosco.PROC.play(true)); await ready();
    const livesBeforeZero = await evaluate(() => __kiosco.VIDAS.n);
    await route([...cycle, ...cycle, ...solution]); await resultReady();
    report.adventure.zeroStars = await evaluate(() => ({ won: __kiosco.G.won, used: __kiosco.G.used, stars: __kiosco.PROC.S.done[1],
      hasWonProperty: Object.hasOwn(__kiosco.PROC.S.done, 1), current: __kiosco.PROC.S.n, starsShown: document.querySelectorAll('#rStars .on').length, lives: __kiosco.VIDAS.n,
      actions: [...document.querySelectorAll('#modal [data-a]')].map(button => button.dataset.a) }));
    assert.equal(report.adventure.zeroStars.won, true); assert.equal(report.adventure.zeroStars.used, 6);
    assert.equal(report.adventure.zeroStars.hasWonProperty, true); assert.equal(report.adventure.zeroStars.stars, 0); assert.equal(report.adventure.zeroStars.starsShown, 0);
    assert.equal(report.adventure.zeroStars.current, 2); assert.equal(report.adventure.zeroStars.lives, livesBeforeZero);
    assert.deepEqual(report.adventure.zeroStars.actions.sort(), ['map', 'next']);
    await noExtraGoals(); await measureActions('Aventura: victoria con 0 estrellas');
    await evaluate(() => document.querySelector('#modal [data-a="map"]').click());
    report.adventure.map = await evaluate(() => {
      const first = document.querySelector('#mapScroll .lvl[data-n="1"]'), current = document.querySelector('#mapScroll .lvl[data-n="2"]');
      const map = document.querySelector('#mapScroll'), groups = [...map.querySelectorAll('.journey-barrio[data-barrio]')];
      return { groups: groups.length, levels: map.querySelectorAll('.lvl').length, headings: map.querySelectorAll('h2.journey-summary').length,
        visible: groups.every(group => group.getClientRects().length && [...group.querySelectorAll('.lvl')].every(level => level.getClientRects().length)),
        replacedControls: !!map.querySelector('details,summary,.journey-overview,#journeyContinue'),
        zero: { state: first.dataset.state, disabled: first.disabled, label: first.getAttribute('aria-label') },
        current: { state: current.dataset.state, ariaCurrent: current.getAttribute('aria-current') },
        extraGoals: !!document.querySelector('#mapScroll .journey-goal,#mapScroll .mastery-goal,#mapScroll .journey-objective,#mapScroll [data-journey-improve]') };
    });
    assert.equal(report.adventure.map.groups, 8); assert.equal(report.adventure.map.levels, 80); assert.equal(report.adventure.map.zero.state, 'won');
    assert.equal(report.adventure.map.headings, 8); assert.equal(report.adventure.map.visible, true); assert.equal(report.adventure.map.replacedControls, false);
    assert.equal(report.adventure.map.zero.disabled, false); assert.match(report.adventure.map.zero.label, /Ganado con 0 estrellas/);
    assert.deepEqual(report.adventure.map.current, { state: 'current', ariaCurrent: 'step' }); assert.equal(report.adventure.map.extraGoals, false);
    await evaluate(() => document.querySelector('#mapScroll .lvl[data-n="1"]').click()); await ready();
    report.adventure.replay = await evaluate(() => ({ n: __kiosco.G.n, used: __kiosco.G.used, current: __kiosco.PROC.S.n, wonZero: __kiosco.PROC.S.done[1], lives: __kiosco.VIDAS.n }));
    assert.deepEqual(report.adventure.replay, { n: 1, used: 0, current: 2, wonZero: 0, lives: livesBeforeZero });
    checks.push('Resultado AV fixture: seis movimientos legales ganan con cero estrellas, conservan vidas, avanzan y permiten replay desde la casilla ganada');

    // Un movimiento legal que no vende agota un presupuesto fixture de 1: derrota real, no llamada sintética.
    const lossLevel = { ...base, moves: 1, baseMoves: 1, moves0: 1 };
    report.fixtures.push('Aventura: misma góndola con presupuesto fixture de 1; un movimiento legal sin venta provoca la derrota. Se comprueba un solo cobro y el botón Reintentar.');
    await seed({ progress: { n: 1, cur: lossLevel, done: {}, lv: {}, levelVersions: { 1: 1 } } });
    await size(360, 640); await evaluate(() => __kiosco.PROC.play(true)); await ready();
    const beforeLoss = await evaluate(() => ({ lives: __kiosco.VIDAS.n, board: JSON.stringify(__kiosco.compact()) }));
    await route([cycle[0]]); await resultReady();
    report.adventure.loss = await evaluate(() => ({ won: !!__kiosco.G.won, result: __kiosco.G.resultHandled, used: __kiosco.G.used,
      lives: __kiosco.VIDAS.n, current: __kiosco.PROC.S.n, recordedWin: Object.hasOwn(__kiosco.PROC.S.done, 1), text: document.querySelector('#modal').textContent }));
    assert.equal(report.adventure.loss.won, false); assert.equal(report.adventure.loss.result, 'moves');
    assert.equal(report.adventure.loss.used, 1); assert.equal(report.adventure.loss.lives, beforeLoss.lives - 1);
    assert.equal(report.adventure.loss.current, 1); assert.equal(report.adventure.loss.recordedWin, false);
    await noExtraGoals(); await measureActions('Aventura: derrota y Reintentar');
    await evaluate(() => __kiosco.VIDAS.perder());
    assert.equal(await evaluate(() => __kiosco.VIDAS.n), beforeLoss.lives - 1);
    await evaluate(() => document.querySelector('#modal [data-a="retry"]').click()); await ready();
    report.adventure.retry = await evaluate(() => ({ n: __kiosco.G.n, used: __kiosco.G.used, lives: __kiosco.VIDAS.n, board: JSON.stringify(__kiosco.compact()) }));
    assert.equal(report.adventure.retry.n, 1); assert.equal(report.adventure.retry.used, 0);
    assert.equal(report.adventure.retry.lives, beforeLoss.lives - 1); assert.equal(report.adventure.retry.board, beforeLoss.board);
    checks.push('Derrota AV fixture: cobra una vida una sola vez; Reintentar conserva el tablero y no cobra otra vida al abrir');

    const dailyLevel = { ...base, fecha: day, ver: 'v2', generatorVersion: 2, rulesVersion: 'daily-score-v1', pts: 100, moves: 5, baseMoves: 5, moves0: 5, s3: 3, s2: 4 };
    report.fixtures.push('Diario: composición del catálogo 1 como fixture v2 de seis productos/5 movimientos. Los umbrales s3=3/s2=4 siguen la fórmula diaria. Se ejecutan movimientos del runtime, sin cambiar fecha ni usar la API de producción.');
    await seed({ daily: { fecha: day, jugadas: [], L: dailyLevel } });
    await size(360, 640); await evaluate(() => __kiosco.DIA.play()); await ready();
    const dailyLives = await evaluate(() => __kiosco.VIDAS.n);
    await route(solution); await resultReady();
    report.daily.gold = await evaluate(() => ({ data: __kiosco.DIA.resultData(), visiblePoints: document.querySelector('#rScore').textContent, medal: document.querySelector('#rMedal b').textContent, lives: __kiosco.VIDAS.n }));
    assert.equal(report.daily.gold.data.attempt.medal, 'gold'); assert.equal(report.daily.gold.data.attempt.points, 260);
    assert.equal(report.daily.gold.data.attempt.score, 10260); assert.equal(report.daily.gold.visiblePoints, '260');
    assert.equal(report.daily.gold.medal, 'Oro'); assert.equal(report.daily.gold.lives, dailyLives);
    await dailyLayouts('Diario: oro y 260 puntos');

    const oldGold = { estado: 'ganó', medal: 'gold', estrellas: 3, puntos: 100, movimientos: 2 };
    report.fixtures.push('Diario: oro histórico de 100 puntos sembrado explícitamente. La repetición real de cuatro movimientos produce plata/220 puntos; el oro previo se conserva internamente sin mostrar dos récords.');
    await seed({ daily: { fecha: day, jugadas: [oldGold], L: dailyLevel }, records: { dia: { fecha: day, puntos: 100 }, siempre: { fecha: day, puntos: 100 } } });
    await evaluate(() => __kiosco.DIA.play()); await ready(); await route([...cycle, ...solution]); await resultReady();
    report.daily.silver = await evaluate(() => ({ data: __kiosco.DIA.resultData(), visiblePoints: document.querySelector('#rScore').textContent, medal: document.querySelector('#rMedal b').textContent, text: document.querySelector('#modal').textContent }));
    assert.equal(report.daily.silver.data.attempt.medal, 'silver'); assert.equal(report.daily.silver.data.attempt.points, 220);
    assert.equal(report.daily.silver.data.attempt.score, 5220); assert.equal(report.daily.silver.data.bestToday.medal, 'gold');
    assert.equal(report.daily.silver.data.bestToday.points, 100); assert.equal(report.daily.silver.data.keptPrevious, true);
    assert.equal(report.daily.silver.visiblePoints, '220'); assert.equal(report.daily.silver.medal, 'Plata');
    assert.match(report.daily.silver.text, /Se conserva tu marca de (hoy|esta fecha) con oro y 100 puntos/);
    await dailyLayouts('Diario: plata y resultado anterior conservado');

    await seed({ daily: { fecha: day, jugadas: [], L: { ...dailyLevel, moves: 1, baseMoves: 1, moves0: 1 } } });
    await size(360, 640); await evaluate(() => __kiosco.DIA.play()); await ready();
    const beforeDailyLoss = await evaluate(() => __kiosco.VIDAS.n);
    await evaluate(() => document.querySelector('#btnHint').click()); await wait(() => !!document.querySelector('#modal [data-a="pistaok"]'));
    await evaluate(() => document.querySelector('#modal [data-a="pistaok"]').click());
    await wait(() => __kiosco.G.pen === 100 && !__kiosco.G.hintPending);
    await route([cycle[0]]); await resultReady();
    report.daily.bronze = await evaluate(() => ({ data: __kiosco.DIA.resultData(), visiblePoints: document.querySelector('#rScore').textContent, medal: document.querySelector('#rMedal b').textContent, lives: __kiosco.VIDAS.n }));
    assert.equal(report.daily.bronze.data.attempt.medal, 'bronze'); assert.equal(report.daily.bronze.data.attempt.points, 0);
    assert.equal(report.daily.bronze.data.attempt.breakdown.penalty, 100); assert.equal(report.daily.bronze.visiblePoints, '0');
    assert.equal(report.daily.bronze.medal, 'Bronce'); assert.equal(report.daily.bronze.lives, beforeDailyLoss);
    await dailyLayouts('Diario: derrota con bronce, penalidad y cero puntos');

    await seed({ daily: { fecha: day, jugadas: [oldGold], L: dailyLevel } });
    await evaluate(() => __kiosco.DIA.verResultado());
    report.daily.legacy = await evaluate(() => ({ data: __kiosco.DIA.resultData(), visiblePoints: document.querySelector('#rScore').textContent, hasBonusRow: !!document.querySelector('#rBonus') }));
    assert.equal(report.daily.legacy.data.attempt.breakdown, null); assert.equal(report.daily.legacy.visiblePoints, '100'); assert.equal(report.daily.legacy.hasBonusRow, false);
    await dailyLayouts('Diario: guardado anterior sin desglose inventado');
    checks.push('Diario fixtures: oro/plata/bronce y legado conservan medalla, puntos y contrato; sin fórmulas, récords duplicados ni metas');
    checks.push('Resultados en seis tamaños, incluido 320×480 con texto grande: se mide scroll inicial y se verifica cada acción visible y accionable al recibir foco');
    report.passed = true;
    return report;
  } catch (error) {
    report.error = error.stack || String(error); throw error;
  } finally {
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(output, 'resultados-simples.json'), JSON.stringify(report, null, 2));
  }
}

module.exports = { run };
