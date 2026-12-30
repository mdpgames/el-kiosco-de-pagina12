/* Tutoriales restaurados: extensión del Chrome headless del arnés llamador.
   No crea navegador, ventanas, capturas ni imágenes para el CMS. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function readAuthority() {
  const source = fs.readFileSync(path.join(__dirname, '../../version sin mejoras/index.html'), 'utf8');
  const start = source.indexOf('  const LEVEL =', source.indexOf('const TUT ='));
  const end = source.indexOf('  let i = 0', start);
  assert.ok(start > 0 && end > start);
  let html = '';
  const nodes = new Map(), context = vm.createContext({
    SPR: type => 'sprites/' + type + '.webp', nameOf: type => type, STAR: () => '<svg></svg>',
    P12: { asociado: false, prueba: false }, P: {}, VIDA_IMG: 'vida.webp', save() {},
    modal: value => { html = value; }, $: id => {
      if (!nodes.has(id)) nodes.set(id, { classList: { add() {} } });
      return nodes.get(id);
    }
  });
  vm.runInContext(source.slice(start, end) + '\nglobalThis.data={level:LEVEL,steps:STEPS.map(s=>s[0]),cards:CARDS,short:SHORT};', context);
  const introStart = source.indexOf('function AVINTRO('), introEnd = source.indexOf('const TUT =', introStart);
  vm.runInContext(source.slice(introStart, introEnd), context);
  context.AVINTRO(() => {});
  const intro = [];
  for (let k = 0; k < 5; k++) {
    intro.push({ title: html.match(/<h1>([^<]+)<\/h1>/)[1], text: html.match(/<\/div><p>(.*?)<\/p>/s)[1] });
    nodes.get('#avNext').onclick();
  }
  const data = JSON.parse(JSON.stringify(context.data));
  assert.equal(data.level.moves, 40); assert.equal(data.steps.length, 5); assert.equal(data.cards.length, 10);
  assert.deepEqual(data.short, ['Movimientos restantes']); assert.equal(intro.length, 5);
  return { ...data, intro };
}
const reference = readAuthority();

async function run({ evaluate, wait, send, size, checks, output, url }) {
  assert.match(url, /^http:\/\/(?:127\.0\.0\.1|localhost):\d+\//, 'Sólo servidor local del perfil temporal.');
  const original = await evaluate(() => ({ local: Object.entries(localStorage), session: Object.entries(sessionStorage), width: innerWidth, height: innerHeight }));
  const report = { date: new Date().toISOString(), status: 'running', authority: 'version sin mejoras/index.html:4087–4235',
    method: 'DOM, motor real y KeyboardEvent en el Chrome headless del arnés; sin capturas ni control del escritorio',
    fixtures: ['Perfil temporal Free limpio, sin tutorial visto ni victorias; movimiento reducido y audio apagado.',
      'Secuencia de seis tarjetas mediante TUT.mechCards sobre la partida intacta: prueba de presentación, sin fabricar niveles ganados ni modificar P.vistas.'],
    intro: [], tutorial: {}, layouts: [], mechanics: [], help: {}, limitations: ['No valida lector de pantalla, dispositivo físico ni comprensión humana.'] };
  let failure = null;
  const reload = async () => { await send('Page.reload'); await wait(() => !!window.__kiosco?.TUT && !!window.__kiosco?.A11Y); };
  const ready = () => wait(() => !!__kiosco.G?.geo && !__kiosco.G.cuenta && !__kiosco.G.lock.size && document.querySelector('#modal').classList.contains('off'));
  const state = () => evaluate(() => ({ board: JSON.stringify(__kiosco.compact()), used: __kiosco.G.used, score: __kiosco.G.score,
    hints: __kiosco.G.hints, undos: __kiosco.G.undos, hist: JSON.stringify(__kiosco.G.hist), penalty: __kiosco.G.pen,
    lives: __kiosco.VIDAS.n, progress: JSON.stringify(__kiosco.PROC.S), tutorials: JSON.stringify(__kiosco.P),
    sameGame: __kiosco.G === window.__originalTutorialOwner }));

  async function measureTutorial() {
    const measurement = await evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const get = node => { if (!node) return null; const r = node.getBoundingClientRect(), s = getComputedStyle(node);
        return { x: r.x, y: r.y, width: r.width, height: r.height, visible: r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && !node.closest('[hidden],.off') }; };
      const box = document.querySelector('#game>.tips>.tutbox'), skip = [...document.querySelectorAll('#game>.bottom button')].find(b => b.textContent.trim() === 'Saltar');
      const b = get(skip), hit = b && document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return { viewport: [innerWidth, innerHeight], large: __kiosco.ACCESS.textLarge, step: box?.querySelector('.th span')?.textContent,
        text: box?.querySelector('p')?.textContent, board: get(document.querySelector('#board')), box: get(box), skip: b,
        score: get(document.querySelector('#hScoreBox')), moves: get(document.querySelector('#hMovesBox')),
        skipHit: !!skip && !!hit && (hit === skip || skip.contains(hit)), documentWidth: document.documentElement.scrollWidth,
        boxContent: box ? { height: box.clientHeight, scrollHeight: box.scrollHeight } : null,
        movesValue: document.querySelector('#hMoves')?.textContent, scoreValue: document.querySelector('#hScore')?.textContent };
    });
    const inside = b => b && b.visible && b.x >= -1 && b.y >= -1 && b.x + b.width <= measurement.viewport[0] + 1 && b.y + b.height <= measurement.viewport[1] + 1;
    const overlaps = (a, b) => Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 1;
    for (const key of ['board', 'box', 'skip', 'score', 'moves']) assert.ok(inside(measurement[key]), key + ' fuera del cuadro: ' + JSON.stringify(measurement));
    assert.equal(measurement.skipHit, true, JSON.stringify(measurement));
    for (const key of ['board', 'score', 'moves']) {
      assert.equal(overlaps(measurement.box, measurement[key]), false, 'La explicación tapa ' + key + ': ' + JSON.stringify(measurement));
      assert.equal(overlaps(measurement.skip, measurement[key]), false, 'Saltar tapa ' + key + ': ' + JSON.stringify(measurement));
    }
    assert.equal(overlaps(measurement.box, measurement.skip), false, 'Saltar tapa el tutorial.');
    assert.ok(measurement.documentWidth <= measurement.viewport[0] + 1, JSON.stringify(measurement));
    assert.ok(measurement.boxContent.scrollHeight <= measurement.boxContent.height + 1, 'Texto cortado: ' + JSON.stringify(measurement));
    report.layouts.push(measurement);
  }
  const viewports = [[360, 640], [375, 667], [390, 844], [412, 915], [844, 390], [1366, 768]];
  const measured = new Set();
  async function measureNewStep() {
    const step = await evaluate(() => parseInt(document.querySelector('.tutbox .th span')?.textContent || '', 10));
    if (!step || measured.has(step)) return;
    measured.add(step);
    for (const [width, height] of viewports) for (const large of [false, true]) {
      await size(width, height); await evaluate(value => __kiosco.ACCESS.set('textLarge', value), large); await measureTutorial();
    }
    await evaluate(() => __kiosco.ACCESS.set('textLarge', false)); await size(360, 640);
  }

  try {
    await evaluate(() => {
      const a = __kiosco;
      if (a.G) { a.G.presentation?.cancel?.(); a.G.over = true; a.G.resultHandled = 'qa-original-tutorial'; clearTimeout(a.G.endT); }
      a.PROC.cancelGeneration(); a.DIA.cancelPending?.(); a.RESUME.clear(); a.VIDAS.sinCobro(); localStorage.clear(); sessionStorage.clear();
      localStorage.setItem('kiosco-cuenta-prueba', 'free');
      localStorage.setItem('kiosco-p12', JSON.stringify({ best: {}, open: 1, tut: false, avIntro: false, vistas: {} }));
      localStorage.setItem('kiosco-accesibilidad', JSON.stringify({ motion: 'reduced', textLarge: false, vibration: false }));
      localStorage.setItem('kiosco-sonido', JSON.stringify({ sfx: false, mus: false, vs: .8, vm: .5 }));
    });
    await reload(); await size(360, 640);
    const lives = await evaluate(() => __kiosco.VIDAS.n);
    assert.equal(await evaluate(() => __kiosco.DIAG.active), false);
    await evaluate(() => document.querySelector('#btnAv').click()); await wait(() => !!document.querySelector('#avNext'));
    for (let k = 0; k < 5; k++) {
      const card = await evaluate(() => ({ title: document.querySelector('#modal h1').textContent, text: document.querySelector('#modal .body>p').textContent,
        step: document.querySelector('#modal .tutstep').textContent, button: document.querySelector('#avNext').textContent.trim(), buttons: document.querySelectorAll('#modal .btns button').length }));
      assert.equal(card.title, reference.intro[k].title); assert.equal(card.text, reference.intro[k].text);
      assert.equal(card.step, `${k + 1} / 5`); assert.equal(card.buttons, 1); assert.equal(card.button, k === 4 ? 'Empezar' : 'Siguiente');
      report.intro.push(card); await evaluate(() => document.querySelector('#avNext').click());
    }
    await wait(() => __kiosco.G?.mode === 'tut' && !!document.querySelector('.tutbox') && !!__kiosco.G.geo && !__kiosco.G.cuenta);
    const initial = await evaluate(() => ({ moves: __kiosco.G.L.moves, used: __kiosco.G.used, score: __kiosco.G.score,
      hudMoves: document.querySelector('#hMoves').textContent, lives: __kiosco.VIDAS.n, tut: __kiosco.P.tut }));
    assert.deepEqual(initial, { moves: 40, used: 0, score: 0, hudMoves: '40', lives, tut: false });
    const route = await evaluate(() => KE.solveP(__kiosco.compact(), 200));
    assert.ok(route?.length && route.length <= 40);
    const actions = [];
    for (const move of route) {
      await measureNewStep();
      const before = await evaluate(() => __kiosco.G.used);
      await evaluate(([a, sa, b, sb]) => {
        for (const [i, s] of [[a, sa], [b, sb]]) {
          const cell = document.querySelector(`.board-cell[data-shelf="${i}"][data-slot="${s}"]`);
          if (!cell || cell.disabled) throw Error('Casilla de tutorial ausente o deshabilitada.');
          cell.focus({ preventScroll: true }); cell.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        }
      }, move);
      await wait(() => !__kiosco.G.lock.size);
      const action = await evaluate(() => ({ used: __kiosco.G.used, score: __kiosco.G.score, step: document.querySelector('.tutbox .th span')?.textContent || null, solved: KE.solved(__kiosco.compact()) }));
      assert.equal(action.used, before + 1); actions.push({ move, ...action });
    }
    assert.deepEqual([...measured], [1, 2, 3, 4, 5]);
    await wait(() => !!document.querySelector('#tutNext') && document.querySelector('#modal h1')?.textContent === 'Movimientos restantes');
    const end = await evaluate(() => ({ mode: __kiosco.G.mode, solved: KE.solved(__kiosco.compact()), tut: __kiosco.P.tut,
      title: document.querySelector('#modal h1').textContent, text: document.querySelector('#modal .body>p').textContent,
      buttons: [...document.querySelectorAll('#modal .btns button')].map(b => b.textContent.trim()), lives: __kiosco.VIDAS.n, done: Object.keys(__kiosco.PROC.S.done).length }));
    assert.equal(end.mode, 'tut'); assert.equal(end.solved, true); assert.equal(end.tut, false); assert.equal(end.done, 0); assert.equal(end.lives, lives);
    assert.equal(end.text, reference.cards[0][2]); assert.deepEqual(end.buttons, ['Listo']);
    await evaluate(() => document.querySelector('#tutNext').click()); await wait(() => __kiosco.G?.mode === 'av' && __kiosco.G.n === 1); await ready();
    const final = await evaluate(() => ({ n: __kiosco.G.n, used: __kiosco.G.used, tut: __kiosco.P.tut, lives: __kiosco.VIDAS.n, done: Object.keys(__kiosco.PROC.S.done).length }));
    assert.deepEqual(final, { n: 1, used: 0, tut: true, lives, done: 0 }); report.tutorial = { initial, route, actions, end, final };
    checks.push('Tutorial original: cinco AVINTRO, cinco pasos de40movimientos con HUDpuntos y eventos de teclado; Movimientos/Listo permanece antes de entrar a Aventura sin cobrar vidas ni fabricar victorias');
    checks.push('Cinco textos originales del tutorial en seis tamaños y normal/grande: explicación, Saltar, tablero y contadores visibles y sin cruces');

    await evaluate(() => {
      window.__originalTutorialOwner = __kiosco.G; window.__originalMechDone = 0;
      __kiosco.TUT.mechCards(['persiana', 'envuelto', 'rotativa', 'caja', 'caramelo', 'pedido'], () => { window.__originalMechDone++; document.querySelector('#modal').classList.add('off'); });
    });
    const before = await state();
    for (let k = 0; k < 6; k++) {
      const card = await evaluate(() => ({ title: document.querySelector('#modal h1').textContent, text: document.querySelector('#modal p.mech').textContent,
        buttons: [...document.querySelectorAll('#modal .btns button')].map(b => b.textContent.trim()), practice: !!document.querySelector('#mechPractice,#tutPractice') }));
      assert.equal(card.title, reference.cards[k + 4][0]); assert.equal(card.text, reference.cards[k + 4][2]);
      assert.deepEqual(card.buttons, [k === 5 ? 'Listo' : 'Siguiente']); assert.equal(card.practice, false); report.mechanics.push(card);
      await evaluate(() => { const button = document.querySelector('#tutNext'); button.click(); button.click(); });
    }
    assert.equal(await evaluate(() => window.__originalMechDone), 1); assert.deepEqual(await state(), before);
    checks.push('Seis tarjetas de mecánicas con textos originales y único Siguiente/Listo; sin Practicar, sin saltos por doble toque y sin cambiar la partida');

    await evaluate(() => document.querySelector('#btnCfg').click()); await evaluate(() => document.querySelector('#cfgTut').click());
    const pages = [], allowed = new Set([...reference.steps, ...reference.cards.filter(c => c[0] !== 'Deshacer').map(c => c[2])]);
    for (let i = 0; i < 20; i++) {
      const page = await evaluate(() => ({ title: document.querySelector('#modal h1').textContent, text: document.querySelector('#modal .help-simple>p').textContent,
        extra: !!document.querySelector('#tutHelpTopic,#mechPractice,#tutPractice'), next: !!document.querySelector('#tutHelpNext') }));
      if (page.title === 'Deshacer') assert.match(page.text, /En Aventura no recuperás el movimiento\. En la Partida del día, sí\./);
      else assert.ok(allowed.has(page.text), 'La ayuda contiene una lección ajena al original: ' + page.text);
      assert.equal(page.extra, false); pages.push(page);
      if (!page.next) break; await evaluate(() => document.querySelector('#tutHelpNext').click());
    }
    assert.equal(pages.length, 9); assert.deepEqual(pages.slice(0, 5).map(p => p.text), reference.steps);
    assert.equal(pages.filter(p => p.title === 'Deshacer').length, 1);
    await evaluate(() => document.querySelector('#tutHelpClose').click()); assert.deepEqual(await state(), before);
    report.help = { pages, sameBoardAndResources: true };
    checks.push('Cómo jugar explica Deshacer en ambos modos y conserva tablero, movimientos, puntos, ayudas, vidas y progreso');
    report.status = 'passed';
  } catch (error) {
    failure = error; report.status = 'failed'; report.error = { message: error.message, stack: error.stack };
  } finally {
    try {
      await evaluate(original => {
        const a = __kiosco;
        if (a.G) { a.G.presentation?.cancel?.(); a.G.over = true; a.G.resultHandled = 'qa-original-restore'; clearTimeout(a.G.endT); }
        a.PROC.cancelGeneration(); a.DIA.cancelPending?.(); a.RESUME.clear(); a.VIDAS.sinCobro(); localStorage.clear(); sessionStorage.clear();
        original.local.forEach(([k, v]) => localStorage.setItem(k, v)); original.session.forEach(([k, v]) => sessionStorage.setItem(k, v));
      }, original);
      await size(original.width, original.height); await reload(); report.restoredStorageAndViewport = true;
    } catch (error) {
      report.restoredStorageAndViewport = false; report.restoreError = error.message;
      if (!failure) { failure = error; report.status = 'failed'; }
    }
    fs.mkdirSync(output, { recursive: true }); fs.writeFileSync(path.join(output, 'tutoriales-originales.json'), JSON.stringify(report, null, 2));
  }
  if (failure) throw failure;
  return report;
}
module.exports = { run };
