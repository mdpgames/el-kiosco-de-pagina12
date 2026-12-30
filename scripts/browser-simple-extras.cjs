/* Extensión DOM de la simplificación. La sesión headless y el perfil temporal
   pertenecen al arnés llamador. No abre Chrome, no controla el escritorio ni guarda imágenes. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function run({ evaluate, wait, send, size, checks, output, url }) {
  assert.match(url, /^http:\/\/(?:127\.0\.0\.1|localhost):\d+\//, 'Este helper sólo admite el servidor local del perfil temporal.');
  const report = { date: new Date().toISOString(), status: 'running', method: 'DOM y KeyboardEvent en el Chrome headless del arnés; sin capturas ni entrada del escritorio',
    fixtures: [], onboarding: {}, practices: [], help: [], warnings: [], limitations: [
      'No valida lector de pantalla, dispositivo físico ni primera impresión humana.',
      'La ayuda con texto grande puede desplazarse: se mide el alcance real de cada botón después de desplazarlo y enfocarlo.',
      'Los seis tableros de presentación son fixtures explícitos de las definiciones de práctica, no nuevos niveles de campaña.'
    ] };
  const original = await evaluate(() => ({ local: Object.entries(localStorage), session: Object.entries(sessionStorage), width: innerWidth, height: innerHeight }));
  let failure = null;
  const reload = async () => { await send('Page.reload'); await wait(() => !!window.__kiosco?.TUT && !!window.__kiosco?.PRACTICE && !!window.__kiosco?.A11Y); };
  const ready = () => wait(() => !!__kiosco.G?.geo && !__kiosco.G.cuenta && !__kiosco.G.lock.size && !__kiosco.G.resumeReplay && document.querySelector('#modal').classList.contains('off'));
  async function seed(firstVisit = false) {
    await evaluate(firstVisit => {
      const a = __kiosco;
      if (a.G) { a.G.presentation?.cancel?.(); a.G.over = true; a.G.resultHandled = 'qa-simple-extras'; clearTimeout(a.G.endT); }
      a.PROC.cancelGeneration(); a.DIA.cancelPending?.(); a.RESUME.clear(); a.VIDAS.sinCobro();
      localStorage.clear(); sessionStorage.clear();
      localStorage.setItem('kiosco-cuenta-prueba', firstVisit ? 'free' : 'aso');
      localStorage.setItem('kiosco-p12', JSON.stringify({ best: {}, open: 1, tut: !firstVisit, avIntro: !firstVisit,
        vistas: firstVisit ? {} : { persiana: true, envuelto: true, rotativa: true, caja: true, caramelo: true, pedido: true, vuelto: true } }));
      localStorage.setItem('kiosco-accesibilidad', JSON.stringify({ motion: 'reduced', textLarge: false, vibration: false }));
      localStorage.setItem('kiosco-sonido', JSON.stringify({ sfx: false, mus: false, vs: .35, vm: .45 }));
    }, firstVisit);
    await reload();
    assert.equal(await evaluate(() => __kiosco.DIAG.active), false, 'No se usan victorias ni acciones sintéticas de Debug.');
  }
  const snapshot = () => evaluate(() => ({ board: JSON.stringify(__kiosco.compact()), used: __kiosco.G.used,
    hints: __kiosco.G.hints, undos: __kiosco.G.undos, hist: JSON.stringify(__kiosco.G.hist), score: __kiosco.G.score, penalty: __kiosco.G.pen,
    paidHint: JSON.stringify(__kiosco.G.paidHint || null), lives: __kiosco.VIDAS.n, progress: JSON.stringify(__kiosco.PROC.S), tutorials: JSON.stringify(__kiosco.P) }));

  async function dialogMeasurement(label) {
    const sample = await evaluate(async () => {
      const card = document.querySelector('#modal .card');
      if (!card || document.querySelector('#modal').classList.contains('off')) throw Error('No hay diálogo visible para medir.');
      const frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const rect = node => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
      const shown = node => { const r = rect(node), s = getComputedStyle(node); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !node.closest('[hidden]'); };
      card.scrollTop = 0; await frame();
      const initial = { scrollTop: card.scrollTop, clientHeight: card.clientHeight, scrollHeight: card.scrollHeight };
      const buttons = [];
      for (const button of [...card.querySelectorAll('button')].filter(node => !node.disabled && shown(node))) {
        button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        button.focus({ preventScroll: true }); await frame();
        const r = rect(button), c = rect(card);
        let left = Math.max(0, c.x), right = Math.min(innerWidth, c.x + c.width), top = Math.max(0, c.y), bottom = Math.min(innerHeight, c.y + c.height);
        for (let p = button.parentElement; p && p !== card; p = p.parentElement) {
          const s = getComputedStyle(p), b = rect(p);
          if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) { left = Math.max(left, b.x); right = Math.min(right, b.x + b.width); }
          if (/(auto|scroll|hidden|clip)/.test(s.overflowY)) { top = Math.max(top, b.y); bottom = Math.min(bottom, b.y + b.height); }
        }
        const center = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        buttons.push({ id: button.id || button.dataset.a || '', text: button.innerText.trim(), ...r,
          font: parseFloat(getComputedStyle(button).fontSize), scrollTop: card.scrollTop, focused: document.activeElement === button,
          hit: !!center && (center === button || button.contains(center)), textClipped: button.scrollWidth > button.clientWidth + 1,
          reachable: r.x >= left - 1 && r.x + r.width <= right + 1 && r.y >= top - 1 && r.y + r.height <= bottom + 1 });
      }
      const p = card.querySelector('.body>p'), text = p ? { font: parseFloat(getComputedStyle(p).fontSize), ...rect(p) } : null;
      return { viewport: [innerWidth, innerHeight], large: __kiosco.ACCESS.textLarge, title: card.querySelector('h1')?.textContent,
        step: card.querySelector('.tutstep')?.textContent || null, card: rect(card), initial, text,
        documentWidth: document.documentElement.scrollWidth, buttons };
    });
    assert.ok(sample.buttons.length > 0, label + ': faltan acciones.');
    assert.ok(sample.documentWidth <= sample.viewport[0] + 1, label + ': desbordamiento horizontal ' + JSON.stringify(sample));
    for (const b of sample.buttons) {
      assert.ok(b.reachable && b.focused && b.hit, label + ': botón no alcanzable ' + JSON.stringify(b));
      assert.equal(b.textClipped, false, label + ': texto de botón recortado ' + JSON.stringify(b));
      if (b.height < 47.5 || b.font < 15.5) report.warnings.push({ label, viewport: sample.viewport, large: sample.large, button: b.id || b.text, height: b.height, font: b.font, reason: 'Menor que el objetivo48px/16px; alcance comprobado por separado.' });
    }
    return { label, ...sample };
  }
  async function enterHelp() {
    await evaluate(() => document.querySelector('#btnCfg').click());
    await wait(() => !!document.querySelector('#cfgTut'));
    await evaluate(() => document.querySelector('#cfgTut').click());
    await wait(() => !!document.querySelector('#tutHelpClose'));
    assert.equal(await evaluate(() => !!document.querySelector('#tutHelpTopic')), false);
  }
  async function fixture(key, large = false) {
    await evaluate(({ key, large }) => {
      const a = __kiosco, d = a.PRACTICE.definitions[key];
      if (!d) throw Error('Falta la definición contextual: ' + key);
      if (a.G) { a.G.presentation?.cancel?.(); a.G.over = true; a.G.resultHandled = 'qa-fixture-swap'; clearTimeout(a.G.endT); }
      a.RESUME.clear(); a.VIDAS.sinCobro(); a.ACCESS.set('motion', 'reduced'); a.ACCESS.set('textLarge', large);
      const shelves = JSON.parse(JSON.stringify(d.shelves));
      if (d.belt) shelves.forEach((s, i) => { if (i >= d.cols * d.rows) s.belt = true; });
      const n = { persiana: 6, envuelto: 11, rotativa: 16, caja: 21, caramelo: 26, pedido: 61 }[key];
      a.startLevel(n, true, { n, cols: d.cols, rows: d.rows, par: 10, moves: 20, title: 'Fixture contextual: ' + key,
        topic: key, mechs: [key], shelves, belt: d.belt || 0, wrap: d.wraps || [], goal: d.goalOrder || null }, 'av');
      window.__simpleExtrasOrigin = a.G;
    }, { key, large });
    await ready();
  }

  try {
    await seed(true); await size(360, 640);
    report.fixtures.push('Primer ingreso: perfil temporal limpio, cuentaFree, P.tut/P.avIntro falsos, sin victorias anteriores; movimiento reducido para esperas deterministas.');
    const initialLives = await evaluate(() => __kiosco.VIDAS.n);
    await evaluate(() => document.querySelector('#btnAv').click());
    await wait(() => !!document.querySelector('#avNext'));
    const intro = [await dialogMeasurement('Bienvenida Aventura1/2')];
    await evaluate(() => document.querySelector('#avNext').click());
    intro.push(await dialogMeasurement('Bienvenida Aventura2/2'));
    assert.match(intro[0].step, /1\s*\/\s*2/); assert.match(intro[1].step, /2\s*\/\s*2/);
    await evaluate(() => document.querySelector('#avNext').click());
    await wait(() => __kiosco.G?.mode === 'tut' && !!document.querySelector('.tutbox') && !__kiosco.G.cuenta);
    const tutorial = await evaluate(async () => {
      const a = __kiosco, owner = a.G, route = KE.solveP(a.compact(), 200);
      if (!route?.length) throw Error('El tutorial básico no tiene una ruta.');
      const steps = [], actions = [];
      const capture = () => { const text = document.querySelector('.tutbox .th span')?.textContent || ''; const step = parseInt(text, 10); if (step && !steps.includes(step)) steps.push(step); };
      const idle = async (allowExit = false) => { const end = Date.now() + 10000; while (owner.lock.size && Date.now() < end) await new Promise(resolve => setTimeout(resolve, 15)); if (owner.lock.size || (a.G !== owner && !allowExit)) throw Error('El tutorial cambió de partida o no terminó una venta.'); await new Promise(resolve => requestAnimationFrame(resolve)); };
      capture();
      for (const [index, move] of route.entries()) {
        await idle(); const before = owner.used;
        for (const [i, s] of [[move[0], move[1]], [move[2], move[3]]]) {
          const cell = document.querySelector(`.board-cell[data-shelf="${i}"][data-slot="${s}"]`);
          if (!cell || cell.disabled) throw Error('Casilla de tutorial ausente o deshabilitada.');
          cell.focus({ preventScroll: true }); cell.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        }
        await idle(index === route.length - 1); capture();
        if (owner.used !== before + 1) throw Error('El tutorial no aceptó exactamente una colocación.');
        actions.push({ move, used: owner.used, sales: owner.m });
      }
      const row = items => items.map(item => item?.t || null);
      const solved = KE.solved({ m: owner.m, g: owner.g, goal: owner.goal, cols: owner.L.cols, rows: owner.L.rows,
        sh: owner.sh.map(shelf => ({ f: row(shelf.f), b: shelf.b.map(row), k: shelf.k || 0 })) });
      return { route, steps, actions, solved, mode: owner.mode, lives: a.VIDAS.n };
    });
    assert.equal(tutorial.solved, true); assert.deepEqual(tutorial.steps, [1, 2, 3, 4]); assert.equal(tutorial.lives, initialLives);
    await wait(() => __kiosco.G?.mode === 'av' && __kiosco.G.n === 1); await ready();
    assert.equal(await evaluate(() => document.querySelectorAll('#tutNext').length), 0, 'No debe aparecer una tarjeta final ni otra confirmación.');
    report.onboarding = { intro, tutorial, card: null, final: await evaluate(() => ({ mode: __kiosco.G.mode, n: __kiosco.G.n, used: __kiosco.G.used,
      tut: __kiosco.P.tut, avIntro: __kiosco.P.avIntro, lives: __kiosco.VIDAS.n, won: Object.keys(__kiosco.PROC.S.done).length })) };
    assert.deepEqual(report.onboarding.final, { mode: 'av', n: 1, used: 0, tut: true, avIntro: true, lives: initialLives, won: 0 });
    checks.push('Primer ingreso real por botones: dos tarjetas de Aventura y cuatro pasos jugables por teclado; pasa directamente al nivel1 sin tarjeta final, confirmación extra, gasto de vidas ni victorias fabricadas');

    await seed(); await size(320, 480);
    report.fixtures.push('Seis presentaciones: tableros copiados de PRACTICE.definitions, con topic explícito para cada regla; no acreditan progreso y las prácticas deben conservar G por referencia.');
    for (const key of ['persiana', 'envuelto', 'rotativa', 'caja', 'caramelo', 'pedido']) {
      await fixture(key, true); const before = await snapshot(); await enterHelp();
      const help = await dialogMeasurement('Regla contextual:' + key);
      assert.equal(await evaluate(() => !!document.querySelector('#tutPractice')), true, key + ': falta la práctica de la regla presente.');
      await evaluate(() => document.querySelector('#tutPractice').click());
      await wait(() => !!document.querySelector('#practiceShell'));
      const practice = await evaluate(key => {
        const a = __kiosco;
        if (a.PRACTICE.getState()?.mechanic !== key) throw Error('Se abrió otra regla.');
        for (const move of a.PRACTICE.definitions[key].solution) {
          if (move[0] === 'belt') document.querySelector('#practiceBelt').click();
          else for (const [i, s] of [[move[0], move[1]], [move[2], move[3]]]) {
            const button = document.querySelector(`#practiceBoard [data-i="${i}"][data-s="${s}"]`);
            if (!button || button.disabled) throw Error('Casilla ausente en práctica: ' + key);
            button.click();
          }
        }
        return { key, done: a.PRACTICE.getState().done, sameGame: a.G === window.__simpleExtrasOrigin };
      }, key);
      assert.equal(practice.done, true); assert.equal(practice.sameGame, true);
      const completed = await dialogMeasurement('Práctica completada:' + key);
      await evaluate(() => document.querySelector('#practiceBack').click());
      await wait(() => !!document.querySelector('#tutHelpClose') && !!document.querySelector('#tutPractice'));
      assert.equal(await evaluate(() => __kiosco.G === window.__simpleExtrasOrigin), true);
      await evaluate(() => document.querySelector('#tutHelpClose').click());
      assert.deepEqual(await snapshot(), before, key + ': practicar alteró la partida de origen.');
      report.practices.push({ key, help, completed, ...practice, snapshotConserved: true });
    }
    checks.push('Seis prácticas abiertas exclusivamente desde Configuración→Cómo jugar de su nivel: completan objetivos reales y conservan tablero, ayudas, historial, puntos, vidas y progreso');

    const viewports = [[360, 640], [375, 667], [390, 844], [412, 915], [844, 390], [1366, 768]];
    for (const [width, height] of viewports) for (const large of [false, true]) {
      await size(width, height); await fixture('caja', large); const before = await snapshot(); await enterHelp();
      const lastPage = await dialogMeasurement('Ayuda contextual inicial');
      // Volver al primer tema mediante sus propios botones, sin el índice retirado.
      let back = 0;
      while (await evaluate(() => !!document.querySelector('#tutHelpPrev'))) {
        if (++back > 14) throw Error('Navegación de ayuda anterior no termina.');
        await evaluate(() => document.querySelector('#tutHelpPrev').click());
      }
      const pages = [];
      for (let index = 0; index < 14; index++) {
        pages.push(await dialogMeasurement('Ayuda página' + (index + 1)));
        if (!await evaluate(() => !!document.querySelector('#tutHelpNext'))) break;
        await evaluate(() => document.querySelector('#tutHelpNext').click());
      }
      assert.equal(pages.length, 9, 'Ocho reglas básicas de Aventura más Caja; sin las otras cinco mecánicas.');
      assert.equal(pages.filter(p => p.buttons.some(b => b.id === 'tutPractice')).length, 1);
      assert.equal(pages.at(-1).title, 'Caja');
      await evaluate(() => document.querySelector('#tutHelpClose').click());
      assert.deepEqual(await snapshot(), before);
      report.help.push({ viewport: [width, height], large, contextual: lastPage, pages, snapshotConserved: true });
    }
    checks.push('Ayuda normal/texto grande en seis tamaños: nueve páginas pertinentes, sin selector ni reglas futuras; cada botón se desplaza, recibe foco y tiene centro clicable sin recorte horizontal');
    report.status = 'passed';
  } catch (error) {
    failure = error; report.status = 'failed'; report.error = { message: error.message, stack: error.stack };
  } finally {
    try {
      await evaluate(original => {
        const a = __kiosco;
        if (a.G) { a.G.presentation?.cancel?.(); a.G.over = true; a.G.resultHandled = 'qa-restore'; clearTimeout(a.G.endT); }
        a.PROC.cancelGeneration(); a.DIA.cancelPending?.(); a.RESUME.clear(); a.VIDAS.sinCobro();
        localStorage.clear(); sessionStorage.clear();
        original.local.forEach(([k, v]) => localStorage.setItem(k, v)); original.session.forEach(([k, v]) => sessionStorage.setItem(k, v));
      }, original);
      await size(original.width, original.height); await reload(); report.restoredStorageAndViewport = true;
    } catch (error) {
      report.restoredStorageAndViewport = false; report.restoreError = error.message;
      if (!failure) { failure = error; report.status = 'failed'; }
    }
    fs.mkdirSync(output, { recursive: true });
    fs.writeFileSync(path.join(output, 'simplificacion-extras.json'), JSON.stringify(report, null, 2));
  }
  if (failure) throw failure;
  return report;
}

// Entrada por la tarjeta automática de una mecánica nueva, independiente del recorrido de CFG.
async function runMechanicEntry({ evaluate, wait, send, size, checks, output, url }) {
  assert.match(url, /^http:\/\/(?:127\.0\.0\.1|localhost):\d+\//);
  const original = await evaluate(() => ({ local: Object.entries(localStorage), session: Object.entries(sessionStorage), width: innerWidth, height: innerHeight }));
  const report = { date: new Date().toISOString(), status: 'running', method: 'DOM del arnés headless, sin capturas ni entrada del escritorio',
    fixture: 'Cuenta Asociada temporal con P.vistas vacío; entrada programática por PROC.replay(11), tablero real del catálogo, sin fabricar victorias ni desbloqueos anteriores.', cases: [] };
  let failure = null;
  const reload = async () => { await send('Page.reload'); await wait(() => !!window.__kiosco?.PRACTICE && !!window.__kiosco?.PROC); };
  const ready = () => wait(() => __kiosco.G?.n === 11 && !!__kiosco.G.geo && !__kiosco.G.cuenta && !__kiosco.G.lock.size && document.querySelector('#modal').classList.contains('off'));
  const state = () => evaluate(() => ({ board: JSON.stringify(__kiosco.compact()), used: __kiosco.G.used,
    hints: __kiosco.G.hints, undos: __kiosco.G.undos, hist: JSON.stringify(__kiosco.G.hist), score: __kiosco.G.score, penalty: __kiosco.G.pen,
    lives: __kiosco.VIDAS.n, wonRecords: JSON.stringify(__kiosco.PROC.S.done), sameGame: __kiosco.G === window.__mechanicEntryOwner }));
  async function seed() {
    await evaluate(() => {
      const a = __kiosco;
      if (a.G) { a.G.presentation?.cancel?.(); a.G.over = true; a.G.resultHandled = 'qa-mechanic-entry'; clearTimeout(a.G.endT); }
      a.PROC.cancelGeneration(); a.DIA.cancelPending?.(); a.RESUME.clear(); a.VIDAS.sinCobro();
      localStorage.clear(); sessionStorage.clear();
      localStorage.setItem('kiosco-cuenta-prueba', 'aso');
      localStorage.setItem('kiosco-p12', JSON.stringify({ best: {}, open: 1, tut: true, avIntro: true, vistas: {} }));
      localStorage.setItem('kiosco-accesibilidad', JSON.stringify({ motion: 'reduced', vibration: false }));
      localStorage.setItem('kiosco-sonido', JSON.stringify({ sfx: false, mus: false, vs: .35, vm: .45 }));
    });
    await reload(); await size(390, 844);
    assert.equal(await evaluate(() => __kiosco.DIAG.active), false);
    assert.deepEqual(await evaluate(() => __kiosco.P.vistas), {});
    await evaluate(() => __kiosco.PROC.replay(11));
    await wait(() => __kiosco.G?.n === 11 && !!document.querySelector('#mechPractice') && document.querySelector('#modal h1')?.textContent === 'Persiana');
    return evaluate(() => {
      window.__mechanicEntryOwner = __kiosco.G;
      return { n: __kiosco.G.n, mode: __kiosco.G.mode, campaignVersion: __kiosco.G.L.campaignVersion,
        levelId: __kiosco.G.L.levelId, seed: __kiosco.G.L.seed, mechs: __kiosco.G.L.mechs || __kiosco.G.L.mech || [], title: document.querySelector('#modal h1').textContent };
    });
  }
  try {
    const level = await seed(), before = await state();
    assert.equal(before.used, 0); assert.equal(before.sameGame, true); assert.equal(before.wonRecords, '{}');
    await evaluate(() => document.querySelector('#mechPractice').click());
    await wait(() => __kiosco.PRACTICE.getState()?.mechanic === 'persiana' && !!document.querySelector('#practiceBoard'));
    const completed = await evaluate(() => {
      const a = __kiosco;
      for (const [from, slot, to, target] of a.PRACTICE.definitions.persiana.solution) {
        document.querySelector(`#practiceBoard [data-i="${from}"][data-s="${slot}"]`).click();
        document.querySelector(`#practiceBoard [data-i="${to}"][data-s="${target}"]`).click();
      }
      return { done: a.PRACTICE.getState().done, moves: a.PRACTICE.getState().moves, button: document.querySelector('#practiceBack').textContent.trim(),
        sameGame: a.G === window.__mechanicEntryOwner };
    });
    assert.equal(completed.done, true); assert.equal(completed.sameGame, true); assert.equal(completed.button, 'Ir al nivel');
    assert.deepEqual(await state(), before, 'Resolver la demostración no toca la partida de Aventura.');
    await evaluate(() => document.querySelector('#practiceBack').click()); await ready();
    const after = await state(); assert.deepEqual(after, before);
    const direct = await evaluate(() => ({ modalClosed: document.querySelector('#modal').classList.contains('off'),
      repeatedCard: !!document.querySelector('#mechPractice'), extraConfirmation: !!document.querySelector('#tutNext'),
      over: __kiosco.G.over, won: !!__kiosco.G.won, viewed: __kiosco.P.vistas.persiana }));
    assert.deepEqual(direct, { modalClosed: true, repeatedCard: false, extraConfirmation: false, over: false, won: false, viewed: true });
    report.cases.push({ name: 'Práctica completada → nivel directo', level, before, completed, after, direct });
    checks.push('Nivel11 real: tarjeta inicial Persiana→Practicar→resolver demo→Ir al nivel; sin explicación repetida, confirmación extra, gasto de vida ni movimiento de Aventura');

    const secondLevel = await seed(), secondBefore = await state();
    await evaluate(() => document.querySelector('#mechPractice').click());
    await wait(() => __kiosco.PRACTICE.getState()?.mechanic === 'persiana' && !!document.querySelector('#practiceBack'));
    const unfinished = await evaluate(() => ({ done: __kiosco.PRACTICE.getState().done, moves: __kiosco.PRACTICE.getState().moves,
      button: document.querySelector('#practiceBack').textContent.trim() }));
    assert.deepEqual(unfinished, { done: false, moves: 0, button: 'Volver' });
    await evaluate(() => document.querySelector('#practiceBack').click());
    await wait(() => document.querySelector('#modal h1')?.textContent === 'Persiana' && !!document.querySelector('#mechPractice') && !!document.querySelector('#tutNext'));
    assert.deepEqual(await state(), secondBefore, 'Salir sin completar conserva la partida y vuelve a la explicación.');
    await evaluate(() => document.querySelector('#tutNext').click()); await ready();
    const secondAfter = await state(); assert.deepEqual(secondAfter, secondBefore);
    report.cases.push({ name: 'Práctica incompleta → explicación → nivel', level: secondLevel, before: secondBefore, unfinished, after: secondAfter });
    checks.push('Nivel11 real: salir de la práctica incompleta devuelve Persiana; el botón existente entra al nivel sin gastar vida ni fabricar victoria');
    report.status = 'passed';
  } catch (error) {
    failure = error; report.status = 'failed'; report.error = { message: error.message, stack: error.stack };
  } finally {
    try {
      await evaluate(original => {
        const a = __kiosco;
        if (a.G) { a.G.presentation?.cancel?.(); a.G.over = true; a.G.resultHandled = 'qa-mechanic-restore'; clearTimeout(a.G.endT); }
        a.PROC.cancelGeneration(); a.DIA.cancelPending?.(); a.RESUME.clear(); a.VIDAS.sinCobro();
        localStorage.clear(); sessionStorage.clear();
        original.local.forEach(([k, v]) => localStorage.setItem(k, v)); original.session.forEach(([k, v]) => sessionStorage.setItem(k, v));
      }, original);
      await size(original.width, original.height); await reload(); report.restoredStorageAndViewport = true;
    } catch (error) {
      report.restoredStorageAndViewport = false; report.restoreError = error.message;
      if (!failure) { failure = error; report.status = 'failed'; }
    }
    fs.mkdirSync(output, { recursive: true });
    fs.writeFileSync(path.join(output, 'simplificacion-entrada-mecanica.json'), JSON.stringify(report, null, 2));
  }
  if (failure) throw failure;
  return report;
}
module.exports = { run, runMechanicEntry };
