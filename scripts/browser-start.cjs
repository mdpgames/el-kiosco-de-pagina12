'use strict';
/* El arranque del intento (0.12.0): reloj sin esperar la primera jugada, 1 vida por salir
   después de mirar, recarga sin tiempo gratis, inicio sin carteles y tableros nuevos. */
const assert = require('node:assert/strict');
const C = require('../src/campaign.js');

async function run({ evaluate, wait, send, size, photo, checks }) {
  if (process.argv.includes('--hints')) return hints({ evaluate, wait, send, size, checks });
  const reload = async () => { await send('Page.reload'); await wait(() => !!window.__kiosco); };
  const ready = () => wait(() => {
    const m = document.querySelector('#modal');
    if (!m.classList.contains('off')) { m.querySelector('#tutNext')?.click(); return false; }
    const g = __kiosco.G;
    return !!g?.geo && !g.cuenta && !g.over && !g.lock.size;
  }, 18000);
  await size(375, 667);
  // La cuenta regresiva sólo se muestra con las animaciones activas.
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  // Un jugador con actividad de la semana anterior: antes veía "Tu semana" al abrir.
  await evaluate(() => {
    const day = n => new Date(Date.now() - 3 * 3600000 - n * 86400000).toISOString().slice(0, 10), dias = {};
    for (let n = 1; n < 15; n++) dias[day(n)] = { s: 300, g: 3, p: 1, e: 6, sv: 0 };
    localStorage.setItem('kiosco-perfil', JSON.stringify({ sesiones: 9, dias, racha: 5, ultimoDia: day(1), resumen: day(20) }));
    localStorage.setItem('kiosco-p12', JSON.stringify({ open: 3, tut: true, avIntro: true, vistas: {} }));
    localStorage.setItem('kiosco-proc', JSON.stringify({ n: 3, done: { 1: 3, 2: 2 } }));
  });
  await reload();
  await new Promise(r => setTimeout(r, 1500));
  assert.equal(await evaluate(() => document.querySelector('#modal').classList.contains('off')), true);
  assert.doesNotMatch(await evaluate(() => document.body.innerText), /tu semana/i);
  await photo('01-inicio-sin-cartel');
  checks.push('Al abrir el juego con actividad de la semana anterior no aparece ningún cartel.');

  // Salir durante la cuenta es gratis.
  const lives = await evaluate(() => __kiosco.VIDAS.n);
  await evaluate(() => __kiosco.PROC.play());
  await wait(() => {
    const m = document.querySelector('#modal');
    if (!m.classList.contains('off')) { m.querySelector('#tutNext')?.click(); return false; }
    return !!__kiosco.G?.cuenta;
  });
  assert.equal(await evaluate(() => __kiosco.G.elapsedMs), 0);
  await evaluate(() => document.querySelector('#btnMap').click());
  await new Promise(r => setTimeout(r, 300));
  assert.equal(await evaluate(() => __kiosco.VIDAS.n), lives);
  // El reloj corre sin jugadas y recargar no devuelve el tiempo.
  await evaluate(() => __kiosco.PROC.play());
  await ready();
  await wait(() => __kiosco.G.elapsedMs > 2000);
  assert.equal(await evaluate(() => __kiosco.G.used), 0);
  assert.notEqual(await evaluate(() => document.querySelector('#hTime').textContent), await evaluate(() => __kiosco.CLOCK.format(__kiosco.G.L.seconds)));
  await photo('02-corre-sin-jugar');
  await reload();
  assert.equal(await evaluate(() => __kiosco.VIDAS.n), lives, 'Recargar no cobra');
  await evaluate(() => __kiosco.RESUME.continue());
  await ready();
  assert.ok(await evaluate(() => __kiosco.G.elapsedMs) >= 1000, 'La recarga conserva el tiempo gastado');
  // Salir después de mirar pide confirmación y cuesta 1 vida.
  await evaluate(() => document.querySelector('#btnMap').click());
  await wait(() => !!document.querySelector('#salirOk'));
  await photo('03-salir-sin-jugar');
  await evaluate(() => document.querySelector('#salirOk').click());
  await wait(() => !document.querySelector('#map').classList.contains('off'));
  assert.equal(await evaluate(() => __kiosco.VIDAS.n), lives - 1);
  checks.push('El reloj corre sin jugadas. Recargar conserva el tiempo. Salir en la cuenta es gratis y después cuesta 1 vida.');

  // Al vencer sin ninguna jugada se pierde una sola vez.
  await evaluate(() => __kiosco.PROC.play(true));
  await ready();
  await evaluate(() => { const g = __kiosco.G; g.elapsedMs = g.L.seconds * 1000 - 300; g.tickAt = Math.floor(performance.now()); });
  await wait(() => __kiosco.G.resultHandled === 'time' && !!document.querySelector('#rTime'));
  assert.equal(await evaluate(() => __kiosco.VIDAS.n), lives - 2);
  checks.push('Llegar a cero sin ninguna jugada pierde el nivel y cuesta 1 vida.');

  // El Diario también guarda el tiempo sin jugadas.
  await evaluate(() => { document.querySelector('#modal').classList.add('off'); return __kiosco.DIA.play(); });
  await ready();
  await wait(() => __kiosco.G.elapsedMs > 1500 && !__kiosco.G.used);
  await reload();
  await evaluate(() => __kiosco.DIA.play());
  await ready();
  assert.ok(await evaluate(() => __kiosco.G.mode === 'dia' && __kiosco.G.elapsedMs >= 1000));
  await photo('04-diario');
  checks.push('La Partida del día conserva el tiempo gastado sin jugadas al recargar.');

  await member({ evaluate, wait, send });
  // Tableros nuevos: sin pedido, dentro de la pantalla y con la fila de atrás a la vista.
  for (const n of [6, 10, 16, 21, 26, 41, 61, 72, 80]) {
    await evaluate(k => __kiosco.startLevel(k, true, __kiosco.CAMPAIGN.get(k), 'av'), n);
    await ready();
    for (const [w, h] of [[360, 640], [375, 812], [1366, 768]]) {
      await size(w, h);
      await new Promise(r => setTimeout(r, 250));
      const m = await evaluate(() => {
        const b = document.querySelector('#board').getBoundingClientRect(), g = __kiosco.G;
        return { inside: b.width > 0 && b.top >= -1 && b.bottom <= innerHeight + 1, back: Math.max(...g.sh.map(x => x.b.length)),
          hidden: [...document.querySelectorAll('#board .it.back')].every(e => getComputedStyle(e).opacity === (e.classList.contains('deep') ? '0' : '1')),
          cols: g.L.cols === 3, images: [...document.querySelectorAll('#board img')].every(i => i.naturalWidth > 0), order: !!document.querySelector('.order,#hOrder') };
      });
      assert.deepEqual(m, { inside: true, back: Math.max(...C.get(n).shelves.map(x => x.b.length)), hidden: true, cols: true, images: true, order: false }, `Nivel ${n} a ${w}: ${JSON.stringify(m)}`);
      await photo(`05-nivel-${n}-${w}`);
    }
  }
  checks.push('Nueve niveles en tres tamaños: tablero completo, 3 columnas y la fila de atrás a la vista.');
}
// Desde el nivel 11 una partida en curso sólo vale para Asociados. Recargar con la cuenta de prueba.
async function member({ evaluate, wait, send }) {
  await evaluate(() => { localStorage.setItem('kiosco-cuenta-prueba', 'aso'); localStorage.removeItem('kiosco-av-continuar'); });
  await send('Page.reload');
  await wait(() => window.__kiosco?.P12.asociado === true);
}
// La rotativa gira desde que sube la persiana, sin tocar nada, con la separación de los estantes fijos y sin ruido.
async function rolling({ evaluate, wait, size, checks }) {
  for (const [n, w, h] of [[16, 390, 844], [80, 1366, 768], [40, 320, 568], [30, 768, 1024]]) {
    await size(w, h);
    await evaluate(k => {
      localStorage.removeItem('kiosco-av-continuar');
      const SND = __kiosco.SND; window.__played = []; if (!SND.__play) { SND.__play = SND.play; SND.play = (...a) => { window.__played.push(a[0]); return SND.__play(...a); }; }
      __kiosco.startLevel(k, true, __kiosco.CAMPAIGN.get(k), 'av');
    }, n);
    await wait(() => {
      const m = document.querySelector('#modal');
      if (!m.classList.contains('off')) { m.querySelector('#tutNext')?.click(); return false; }
      return !!__kiosco.G?.geo && !__kiosco.G.cuenta;
    }, 18000);
    const seen = await evaluate(async () => {
      const g = __kiosco.G, from = g.off, belt = [], gaps = new Set();
      await new Promise(r => setTimeout(r, 300));
      const soon = g.off;
      for (let k = 0; k < 20; k++) {
        await new Promise(r => setTimeout(r, 120));
        const xs = [...document.querySelectorAll('#board .shelf.cart')].map(e => parseFloat(e.style.left)).sort((a, b) => a - b);
        xs.slice(1).forEach((x, i) => gaps.add(Math.round((x - xs[i] - g.geo.shelfW) * 10) / 10));
        belt.push(xs[0] <= g.geo.clip + g.geo.gx + .5 && xs[xs.length - 1] + g.geo.shelfW + g.geo.gx >= g.geo.W - g.geo.clip - .5);
      }
      return { used: g.used, moved: soon > from, later: g.off !== soon, gaps: [...gaps], gx: g.geo.gx, covered: belt.every(Boolean), paper: window.__played.filter(x => /rotativa/.test(x)).length, loop: __kiosco.SND.stats().loop };
    });
    assert.deepEqual(seen, { used: 0, moved: true, later: true, gaps: [seen.gx], gx: seen.gx, covered: true, paper: 0, loop: false }, 'Nivel ' + n + ' a ' + w + ': ' + JSON.stringify(seen));
  }
  checks.push('La rotativa gira sola al empezar, con la separación de los estantes fijos y sin ruido de papel.');
}
// La primera pista de cada nivel tiene que aparecer, esté donde esté la rotativa.
async function hints({ evaluate, wait, send, size, checks }) {
  await size(390, 844);
  await member({ evaluate, wait, send });
  await rolling({ evaluate, wait, size, checks });
  await size(390, 844);
  const slow = [];
  let levels = 0;
  for (const n of C.numbers.filter(n => n > 30 && n % 3 === 2)) {
    // En un solo paso: si no, el nivel anterior cree que otra pestaña borró su partida.
    await evaluate(k => { localStorage.removeItem('kiosco-av-continuar'); __kiosco.startLevel(k, true, __kiosco.CAMPAIGN.get(k), 'av'); }, n);
    await wait(() => {
      const m = document.querySelector('#modal');
      if (!m.classList.contains('off')) { m.querySelector('#tutNext')?.click(); return false; }
      return !!__kiosco.G?.geo && !__kiosco.G.cuenta;
    }, 18000);
    const result = await evaluate(async () => {
      const g = __kiosco.G, from = performance.now(), before = g.hints; g.hintOk = true;
      document.querySelector('#btnHint').click();
      while (!g.hintShown && g.hintPending !== false && performance.now() - from < 12000) await new Promise(r => setTimeout(r, 30));
      return { ms: Math.round(performance.now() - from), shown: !!g.hintShown, left: g.hints - before, screen: g.hintShown ? '' : document.querySelector('#modal').innerText.slice(0, 80) + ' pendiente ' + g.hintPending };
    });
    levels++;
    if (!result.shown || result.ms > 5000) slow.push({ n, ...result });
  }
  assert.deepEqual(slow, []);
  checks.push('Primera pista entregada en ' + levels + ' niveles con rotativa.');
}
module.exports = { run, member };
