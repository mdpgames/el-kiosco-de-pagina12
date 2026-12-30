/* Geometría DOM tras cambiar el HUD. Usa sólo el Chrome headless del arnés;
   no captura imágenes ni ejecuta entrada del escritorio. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

async function run({ evaluate, wait, send, size, checks, output, url }) {
  assert.match(url, /^http:\/\/(?:127\.0\.0\.1|localhost):\d+\//);
  const original = await evaluate(() => ({ local: Object.entries(localStorage), session: Object.entries(sessionStorage), width: innerWidth, height: innerHeight }));
  const report = { date: new Date().toISOString(), status: 'running', method: 'DOM y BCR del arnés headless; sin capturas ni control del escritorio',
    fixture: 'Tablero real del nivel1 actual sin jugar. Transición tutorial→Aventura y reserva visual extra de32px en VIDAS para simular un HUD que gana una línea; no cambia vidas ni estado lógico.', samples: [] };
  let failure = null;
  const reload = async () => { await send('Page.reload'); await wait(() => !!window.__kiosco?.TUT && !!window.__kiosco?.CAMPAIGN); };
  const ready = () => wait(() => !!__kiosco.G?.geo && !__kiosco.G.cuenta && !__kiosco.G.lock.size && document.querySelector('#modal').classList.contains('off'));
  const state = () => evaluate(() => ({ board: JSON.stringify(__kiosco.compact()), used: __kiosco.G.used, score: __kiosco.G.score, hints: __kiosco.G.hints,
    undos: __kiosco.G.undos, hist: JSON.stringify(__kiosco.G.hist), penalty: __kiosco.G.pen, paidHint: JSON.stringify(__kiosco.G.paidHint || null),
    lives: __kiosco.VIDAS.n, done: JSON.stringify(__kiosco.PROC.S.done), sameGame: __kiosco.G === window.__boardGeometryOwner }));
  async function measure(label) {
    const m = await evaluate(async () => {
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
      const rect = node => { const r = node.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
      const g = __kiosco.G, board = document.querySelector('#board'), box = rect(board), tips = document.querySelector('#game>.tips');
      const tip = tips && tips.offsetHeight ? rect(tips) : null;
      const outside = r => r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1;
      const overlap = (a, b) => b && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
      const fronts = [...board.querySelectorAll(':scope>.it')].filter(el => el.layer === 0 && !el.classList.contains('pop') && !(g.sh[el.shelf]?.k > g.m))
        .map(el => ({ shelf: +el.shelf, slot: +el.slot, label: el.it?.w ? 'Paquete envuelto' : el.querySelector('img')?.alt, rect: rect(el) }));
      const shelves = g.shelfEls.map((el, i) => ({ i, rect: rect(el) }));
      return { viewport: [innerWidth, innerHeight], mode: g.mode, large: __kiosco.ACCESS.textLarge, board: box, client: [board.clientWidth, board.clientHeight], tips: tip,
        fronts, shelves, outsideFronts: fronts.filter(el => outside(el.rect)), outsideShelves: shelves.filter(el => outside(el.rect)),
        tipOverFronts: fronts.filter(el => overlap(el.rect, tip)), geo: { iw: g.geo.iw, ih: g.geo.ih, shelfH: g.geo.shelfH, oy: g.geo.oy, gy: g.geo.gy },
        livesHidden: document.querySelector('#gameVidas').hidden, scoreHidden: document.querySelector('#hScoreBox').hidden };
    });
    report.samples.push({ label, ...m });
    assert.ok(m.fronts.length > 0, label + ': la medición debe incluir productos del frente.');
    assert.deepEqual(m.outsideFronts, [], label + ': frente recortado por el tablero ' + JSON.stringify(m));
    assert.deepEqual(m.outsideShelves, [], label + ': estante fuera del tablero ' + JSON.stringify(m));
    assert.deepEqual(m.tipOverFronts, [], label + ': consejo sobre productos ' + JSON.stringify(m));
    return m;
  }
  try {
    await evaluate(() => {
      const a = __kiosco;
      if (a.G) { a.G.presentation?.cancel?.(); a.G.over = true; a.G.resultHandled = 'qa-board-geometry'; clearTimeout(a.G.endT); }
      a.PROC.cancelGeneration(); a.DIA.cancelPending?.(); a.RESUME.clear(); a.VIDAS.sinCobro(); localStorage.clear(); sessionStorage.clear();
      localStorage.setItem('kiosco-cuenta-prueba', 'aso');
      localStorage.setItem('kiosco-p12', JSON.stringify({ best: {}, open: 1, tut: true, avIntro: true, vistas: {} }));
      localStorage.setItem('kiosco-accesibilidad', JSON.stringify({ motion: 'reduced', vibration: false }));
      localStorage.setItem('kiosco-sonido', JSON.stringify({ sfx: false, mus: false, vs: .8, vm: .5 }));
    });
    await reload(); assert.equal(await evaluate(() => __kiosco.DIAG.active), false);
    for (const [width, height] of [[360, 640], [375, 667], [390, 844], [412, 915], [844, 390], [1366, 768]]) for (const large of [false, true]) {
      await size(width, height); await evaluate(large => {
        __kiosco.ACCESS.set('textLarge', large); __kiosco.TUT.run(() => __kiosco.HOME.show(), true);
      }, large);
      await ready(); assert.equal(await evaluate(() => __kiosco.G.mode), 'tut');
      const tutorial = await measure('Tutorial antes de mostrar vidas'); assert.equal(tutorial.livesHidden, true); assert.equal(tutorial.scoreHidden, false);
      await evaluate(() => {
        __kiosco.TUT.close(); __kiosco.startLevel(1, true, __kiosco.CAMPAIGN.get(1), 'av'); window.__boardGeometryOwner = __kiosco.G;
      });
      await ready(); const before = await state();
      const entry = await measure('Entrada Aventura tras cambiar HUD'); assert.equal(entry.livesHidden, false); assert.equal(entry.scoreHidden, true);
      await evaluate(() => { const hud = document.querySelector('#gameVidas'); hud.style.minHeight = (hud.clientHeight + 32) + 'px'; });
      await measure('HUD reserva32px más sin resize de ventana'); assert.deepEqual(await state(), before);
      await evaluate(() => { document.querySelector('#gameVidas').style.minHeight = ''; });
      await measure('HUD vuelve a su alto normal'); assert.deepEqual(await state(), before);
      assert.equal(before.used, 0); assert.equal(before.done, '{}');
    }
    checks.push('Geometría en seis tamaños normal/grande: frentes y estantes dentro del tablero al pasar tutorial→Aventura y al crecer/restaurar HUD sin resize de ventana; consejo separado y recursos intactos');
    report.status = 'passed';
  } catch (error) {
    failure = error; report.status = 'failed'; report.error = { message: error.message, stack: error.stack };
  } finally {
    try {
      await evaluate(original => {
        const a = __kiosco;
        if (a.G) { a.G.presentation?.cancel?.(); a.G.over = true; a.G.resultHandled = 'qa-geometry-restore'; clearTimeout(a.G.endT); }
        a.PROC.cancelGeneration(); a.DIA.cancelPending?.(); a.RESUME.clear(); a.VIDAS.sinCobro(); localStorage.clear(); sessionStorage.clear();
        original.local.forEach(([k, v]) => localStorage.setItem(k, v)); original.session.forEach(([k, v]) => sessionStorage.setItem(k, v));
      }, original);
      await size(original.width, original.height); await reload(); report.restoredStorageAndViewport = true;
    } catch (error) {
      report.restoredStorageAndViewport = false; report.restoreError = error.message;
      if (!failure) { failure = error; report.status = 'failed'; }
    }
    fs.mkdirSync(output, { recursive: true }); fs.writeFileSync(path.join(output, 'geometria-tablero.json'), JSON.stringify(report, null, 2));
  }
  if (failure) throw failure;
  return report;
}
module.exports = { run };
