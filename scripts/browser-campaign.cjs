/* Extensión del arnés aislado: testigos curados en el tablero DOM, sin entrada del escritorio. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
async function run({ evaluate, wait, photo, size, send, checks, output }) {
  await evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); // Sólo el perfil temporal del arnés.
  await send('Page.reload'); await wait(() => !!window.__kiosco);
  await evaluate(() => { localStorage.setItem('kiosco-cuenta-prueba', 'aso'); __kiosco.VIDAS.sync(); __kiosco.ACCESS.set('motion', 'reduced'); __kiosco.ACCESS.set('beltSteps', true); });
  let numbers = await evaluate(() => __kiosco.CAMPAIGN.numbers);
  const selection = process.argv.find(a => a.startsWith('--campaign-sample='));
  if (selection) {
    const requested = selection.split('=')[1].split(',').map(Number);
    if (!requested.length || requested.some(n => !numbers.includes(n)) || !requested.includes(10)) throw Error('La muestra debe incluir el nivel 10 y números curados válidos.');
    numbers = numbers.filter(n => requested.includes(n));
  }
  const photos = new Set([1, 3, 10, 11, 13, 20, 21, 23, 30, 31, 33, 40, 41, 43, 50, 51, 53, 60, 61, 63, 70, 73, 80]);
  const results = [], comparison = [10, 12, 22, 32, 42, 52, 62, 73, 80];
  await size(360, 640);
  for (const n of comparison) {
    const file = path.resolve(__dirname, '../../pruebas/2026-12-16-tanda-3/baseline-levels/level-' + String(n).padStart(3, '0') + '.json');
    const baseline = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!baseline.level) throw Error('No existe tablero de referencia: ' + n);
    await evaluate(({ n, L }) => __kiosco.startLevel(n, true, L, 'av'), { n, L: baseline.level });
    await wait(() => __kiosco.G.geo && !__kiosco.G.cuenta);
    await photo('20-antes-' + String(n).padStart(2, '0'));
  }
  for (const n of numbers) {
    await evaluate(n => { document.querySelector('#modal').classList.add('off'); return __kiosco.PROC.replay(n); }, n);
    await evaluate(() => { while (document.querySelector('#tutNext') && !document.querySelector('#modal').classList.contains('off')) document.querySelector('#tutNext').click(); });
    await wait(() => __kiosco.G.geo && !__kiosco.G.cuenta);
    assert.equal(await evaluate(n => __kiosco.G.n === n && __kiosco.G.L.campaignVersion === __kiosco.CAMPAIGN.version && __kiosco.G.L.levelId === `av:v${__kiosco.CAMPAIGN.version}:${n}`, n), true);
    if (photos.has(n)) await photo('21-despues-' + String(n).padStart(2, '0'));
    if (selection && [64, 80].includes(n)) {
      const bounds = () => {
        const goal = document.querySelector('#hOrder').getBoundingClientRect(), board = document.querySelector('#board').getBoundingClientRect(), hint = document.querySelector('#btnHint').getBoundingClientRect(), tips = document.querySelector('#game>.tips').getBoundingClientRect();
        const belt = document.querySelector('#btnBeltStep').getBoundingClientRect();
        return goal.top >= 0 && goal.bottom <= innerHeight && goal.left >= 0 && goal.right <= innerWidth && board.height >= 100 && hint.bottom <= innerHeight && tips.bottom <= innerHeight && (!__kiosco.G.nb || belt.bottom <= tips.top);
      };
      assert.equal(await evaluate(bounds), true); await photo('24-pedido-' + n + '-360');
      await size(844, 390); assert.equal(await evaluate(bounds), true); await photo('25-pedido-' + n + '-horizontal'); await size(360, 640);
    }
    const result = await evaluate(async n => {
      const api = __kiosco, L = api.G.L, route = api.CAMPAIGN.solution(n), initialLives = api.VIDAS.n;
      let steps = 0;
      const visible = (i, s) => api.A11Y.candidates().some(p => p.i === i && p.s === s);
      const focusAndEnter = (i, s) => {
        const cell = document.querySelector(`.board-cell[data-shelf="${i}"][data-slot="${s}"]`);
        if (!cell || cell.hidden) throw Error(`Casilla no disponible: ${n}:${i}/${s}`);
        cell.focus({ preventScroll: true }); cell.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      };
      for (const [a, sa, b, sb] of route) {
        while (api.G.lock.size) await new Promise(r => setTimeout(r, 20));
        if (api.G.over) throw Error('La ruta tiene acciones posteriores al resultado: ' + n);
        const belt = api.G.sh[a].belt ? [a, sa] : api.G.sh[b].belt ? [b, sb] : null;
        if (api.G.sh[a].belt && api.G.sh[b].belt && a !== b) throw Error('Se requieren dos pliegos simultáneos: ' + n);
        if (belt) {
          let tries = 0;
          while (!visible(...belt)) {
            if (!api.BELT.step() || ++tries > api.G.nb * 3 + 3) throw Error('No aparece el pliego: ' + n);
            steps++;
          }
        }
        const used = api.G.used;
        focusAndEnter(a, sa);
        if (!api.G.sel) throw Error(`No se seleccionó ${n}:${a}/${sa}`);
        focusAndEnter(b, sb);
        if (api.G.used !== used + 1) throw Error('Costo distinto de un movimiento: ' + n);
        while (api.G.lock.size) await new Promise(r => setTimeout(r, 20));
      }
      const deadline = Date.now() + 6000;
      while ((!api.G.over || document.querySelector('#modal').classList.contains('off')) && Date.now() < deadline) await new Promise(r => setTimeout(r, 20));
      if (!api.G.won) throw Error('El testigo no gana en el runtime DOM: ' + n);
      if (api.VIDAS.n !== initialLives) throw Error('Una victoria cambió vidas: ' + n);
      return { n, levelId: L.levelId, campaignVersion: L.campaignVersion, moves: api.G.used, budget: L.moves, beltSteps: steps, won: api.G.won, lives: api.VIDAS.n,
        remaining: KE.itemsLeft(api.compact()), reward: api.PROC.S.levelRecords[`${n}@${L.campaignVersion}`] };
    }, n);
    assert.equal(result.won, true); assert.ok(result.moves <= result.budget); results.push(result);
    console.log(JSON.stringify({ event: 'campaign-level', ...result }));
  }
  checks.push(`Campaña nueva: ${results.length} composiciones curadas ganadas en DOM con sus rutas y costo exacto`);
  checks.push('Rotativa de los niveles curados jugable mostrando un pliego por vez, sin mover caja o caramelo');
  checks.push('Comparación visual antes/después en nueve composiciones y muestras de los ocho barrios');
  const persisted = await evaluate(() => JSON.stringify(__kiosco.PROC.S.lv[10]));
  await send('Page.reload'); await wait(() => !!window.__kiosco);
  assert.equal(await evaluate(() => JSON.stringify(__kiosco.PROC.S.lv[10])), persisted);
  await evaluate(() => __kiosco.PROC.replay(10));
  await evaluate(() => { while (document.querySelector('#tutNext') && !document.querySelector('#modal').classList.contains('off')) document.querySelector('#tutNext').click(); });
  await wait(() => __kiosco.G.geo && !__kiosco.G.cuenta);
  assert.equal(await evaluate(() => JSON.stringify(__kiosco.G.L)), persisted);
  await size(844, 390); await photo('22-cierre-boedo-horizontal');
  await size(390, 844); await photo('23-cierre-boedo-390');
  checks.push('Recarga y repetición conservan composición, versión, presupuesto y récord por versión');
  fs.writeFileSync(path.join(output, 'campana-resultados.json'), JSON.stringify({ date: new Date().toISOString(), results }, null, 2));
}
module.exports = { run };
