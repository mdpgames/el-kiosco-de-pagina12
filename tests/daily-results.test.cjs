'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');
const effects = read('effects.js');
const IMPRENTA_SRC = (s => s.slice(s.indexOf('const IMPRENTA = (() => {'), s.indexOf('const ASOC = {')) + '\nglobalThis.IMPRENTA=IMPRENTA;')(read('lives.js'));
const plain = value => JSON.parse(JSON.stringify(value));
const DATE = '2026-12-16', DAY_KEY = `kiosco-dia:user:persona:date:${DATE}`, RECORD_KEY = 'kiosco-record:user:persona';
const level = { n: 1, fecha: DATE, ver: 'v3', generatorVersion: 3, rulesVersion: 'daily-time-v1', D: .39, par: 3, seconds: 60,
  cols: 1, rows: 2, shelves: [{ f: ['mate', 'mate', null], b: [], k: 0 }, { f: ['mate', null, null], b: [], k: 0 }] };
function harness({ entries = [], record = 0, date = DATE } = {}) {
  const dayKey = `kiosco-dia:user:persona:date:${date}`, savedLevel = { ...level, fecha: date };
  const storage = new Map([[dayKey, JSON.stringify({ fecha: date, jugadas: entries, L: savedLevel })],
    [RECORD_KEY, JSON.stringify({ dia: { fecha: date, puntos: record }, siempre: { fecha: date, puntos: record } })]]);
  const sent = []; let html = '';
  const c = vm.createContext({ STAR: () => '<svg></svg>', APP: { app: true, enIframe: true, userId: 'persona', fecha: date, hoy: () => DATE },
    P12: { asociado: true, prueba: false, resultado: payload => sent.push(plain(payload)), verResultados: () => {} }, TEST: null, G: null, ADS: false,
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    Date, Math, JSON, Map, Set, URLSearchParams, AbortSignal, console,
    setInterval: () => 0, setTimeout: () => 0, clearTimeout() {}, addEventListener() {}, document: { addEventListener() {} },
    fetch: async () => ({ ok: true, json: async () => ({ found: false }) }),
    PROC: { makeFija: async () => level, cancelGeneration() {}, generationLoading() {}, generationError() {} },
    HOME: { show() {} }, LOG() {}, modal: text => { html = text; },
    startLevel(n, quiet, L, mode) { c.G = { n, L, mode, score: 0, used: 0, hints: 3, sh: [], pen: 0 }; }
  });
  vm.runInContext(read('state.js') + '\nglobalThis.STATE=STATE;', c);
  vm.runInContext(IMPRENTA_SRC, c);
  vm.runInContext(effects.slice(effects.indexOf('function resultCard('), effects.indexOf('function bumpEl(')), c);
  vm.runInContext(read('daily-save.js') + read('daily.js') + '\nglobalThis.DIA=DIA;', c);
  return { c, day: c.DIA, storage, sent, get html() { return html; },
    async finish({ won = true, stars = 3, points = 900, used = 5, left = 30, breakdown } = {}) {
      const timeBonus = won ? left * 2 : 0;
      breakdown ??= { salesPoints: points - timeBonus + 100, timeBonus, penalty: 100 };
      await c.DIA.play(); c.DIA.begin(); Object.assign(c.G, { score: points, used, elapsedMs:(level.seconds-left)*1000, pen: breakdown.penalty, won });
      c.G.medal = c.DIA.done(won, stars, breakdown);
      html = c.resultCard(won ? '¡Góndola vacía!' : 'Se terminó el tiempo', left, won ? breakdown.salesPoints : points, '', c.DIA.endButtons(), won);
      return c.G.medal;
    } };
}

test('medallas y contrato conservan estrellas, bonus y un único puntaje: score', async () => {
  for (const [won, stars, medal, bonus] of [[false, 0, 'bronze', 0], [true, 1, 'bronze', 0], [true, 2, 'silver', 5000], [true, 3, 'gold', 10000]]) {
    const h = harness(); assert.equal(await h.finish({ won, stars, points: 900 }), medal);
    h.day.stats(); assert.deepEqual(h.sent[0], { medal, score: 900 + bonus, points: 900 + bonus, moves: 5 });
    const data = h.day.resultData(); assert.equal(data.attempt.medalBonus, bonus); assert.match(data.attempt.meaning, new RegExp(data.attempt.medalName));
    if (!won) assert.match(data.attempt.meaning, /aunque no hayas ganado/);
    else assert.match(data.attempt.meaning, new RegExp(String(stars) + ' estrella'));
    const pending = JSON.parse(h.storage.get(`kiosco-dia-pendiente:user:persona:${DATE}`));
    assert.equal(pending.schemaVersion, 1); assert.equal(pending.dia.L.ver, 'v3'); assert.equal(pending.dia.L.generatorVersion, 3);
  }
});

test('la tarjeta original del Diario muestra total y medalla definitivos sin pantallas adicionales', async () => {
  const h = harness(); await h.finish({ stars: 2 });
  const final = h.html;
  assert.match(final, /id="rScore">5\.900</); assert.match(final, /Bonus por medalla<\/span><b>\+5\.000</); assert.match(final, /id="rBonus">\+60</); assert.match(final, /Pistas: 1 × −100<\/span><b>−100</);
  assert.match(final, /<b>Plata<\/b>/); assert.doesNotMatch(final, /visibility:hidden|Mostrar resultado/);
  for (const id of ['rRow', 'rScore', 'rBonus', 'rMedal']) assert.equal((final.match(new RegExp(`id="${id}"`, 'g')) || []).length, 1, id);
  assert.deepEqual([...final.matchAll(/data-a="([^"]+)"/g)].map(match => match[1]), ['nextdia','stats']);
  assert.doesNotMatch(final, /daily-records|daily-scoring|Mejor resultado|Récord general|Nuevo récord|<details|10\.000|900 \+/i,
    'el resultado no agrega récords ni fórmulas al resumen del intento');
});

test('penalidad mayor a las ventas conserva el cero real sin inventar puntos', async () => {
  const h = harness(); await h.finish({ won: false, stars: 0, points: 0, breakdown: { salesPoints: 200, timeBonus: 0, penalty: 500 } });
  const data = h.day.resultData(), html = h.html;
  assert.equal(data.attempt.points, 0); assert.equal(data.attempt.breakdown.salesPoints, 200);
  assert.match(html, /id="rScore">0</); assert.match(html, /<b>Bronce<\/b>/); assert.doesNotMatch(html, /Puntos por ventas|−500|id="rBonus"/);
  h.day.stats(); assert.equal(h.sent[0].score, 0); assert.equal(h.sent[0].medal, 'bronze');
});

test('repetición inferior conserva el mejor de hoy aunque mejora el récord bruto general', async () => {
  const h = harness({ entries: [{ estado: 'ganó', medal: 'gold', puntos: 1000, estrellas: 3, movimientos: 4 }], record: 1400 });
  await h.finish({ stars: 2, points: 1600 });
  const data = h.day.resultData(); assert.equal(data.keptPrevious, true); assert.equal(data.improvedToday, false);
  assert.equal(data.attempt.medal, 'silver'); assert.equal(data.bestToday.medal, 'gold'); assert.equal(data.bestToday.points, 1000);
  assert.equal(data.allTime.puntos, 1600); assert.equal(data.newRecord, true);
  assert.match(h.html, /id="rScore">6\.600</); assert.match(h.html, /<b>Plata<\/b>/);
  h.day.verResultado(); assert.match(h.html, /class="v">11\.000</); assert.doesNotMatch(h.html, /Bonus por medalla/); assert.match(h.html, /<b>Oro<\/b>/);
  h.day.stats(); assert.deepEqual(h.sent[0], { medal: 'gold', score: 11000, points: 11000, moves: 4 });
});

test('mejorar o empatar una repetición respeta la selección histórica por valor', async () => {
  for (const [points, improves] of [[1200, true], [1000, false]]) {
    const h = harness({ entries: [{ estado: 'ganó', medal: 'gold', puntos: 1000, estrellas: 3, movimientos: 4 }], record: 1500 });
    await h.finish({ points }); const data = h.day.resultData();
    assert.equal(data.improvedToday, improves); assert.equal(data.keptPrevious, !improves); assert.equal(data.bestToday.points, points);
    assert.equal(data.allTime.puntos, 1500); assert.equal(data.newRecord, false);
    h.day.stats(); assert.deepEqual(h.sent[0], { medal:'gold', score:10000 + points, points:10000 + points, moves:improves ? 5 : 4 });
    assert.doesNotMatch(h.html, /Mejoraste tu marca|Se conserva tu marca/);
  }
});

test('resultado guardado anterior muestra su total sin inventar un desglose ni estrellas', () => {
  const h = harness({ entries: [{ estado: 'ganó', medal: 'bronze', puntos: 700, movimientos: 7 }], record: 1800 });
  h.day.verResultado(); const data = h.day.resultData();
  assert.equal(data.attempt.breakdown, null); assert.equal(data.attempt.stars, null);
  assert.match(h.html, /Ya jugaste hoy/);
  assert.match(h.html, /class="v">700</); assert.match(h.html, /<b>Bronce<\/b>/);
  assert.doesNotMatch(h.html, /Tu mejor puntaje|Bonus por medalla/);
  assert.doesNotMatch(h.html, /Puntos por ventas|con 1 estrella/);
  assert.doesNotMatch(h.html, /desglose de puntos|en este dispositivo|récord|<details/i);
});

test('consultar resultados es lectura y borrar no conserva una tarjeta anterior', async () => {
  const h = harness(); await h.finish(); const before = [...h.storage.entries()];
  h.day.resultData(); h.day.verResultado(); assert.deepEqual([...h.storage.entries()], before);
  h.day.reset(); assert.equal(h.day.resultData(), null); assert.deepEqual(plain(h.day.jugadas()), []);
  assert.equal(h.day.homeStatus(), 'play');
});

test('una partida del archivo compara su propia fecha y no la llama hoy', async () => {
  const h = harness({ date: '2026-12-15' }); await h.finish();
  assert.equal(h.day.resultData().fecha, '2026-12-15');
  assert.doesNotMatch(h.html, /Mejor resultado|Récord|<details|resultado de hoy|puntaje de hoy/i);
  h.day.verResultado(); assert.doesNotMatch(h.html, /Ya jugaste hoy/);
});

test('archivo con repetición compara la fecha consultada aunque el récord general sea superior', async () => {
  const h = harness({ date: '2026-12-15', entries: [{ estado: 'ganó', medal: 'silver', puntos: 1000, movimientos: 7 }], record: 5000 });
  await h.finish({ points: 960 });
  assert.equal(h.day.resultData().improvedToday,true);
  h.day.stats(); assert.deepEqual(h.sent[0], { medal:'gold', score:10960, points:10960, moves:5 });
  assert.doesNotMatch(h.html, /hoy|5000/);
});

test('cada segundo restante suma dos puntos, sin penalizar la cantidad de jugadas', async () => {
  for (const [left, bonus] of [[1, 2], [30, 60], [0, 0]]) {
    const h = harness();
    await h.finish({ points: 100 + bonus, left, used: 1234, breakdown: { salesPoints: 100, timeBonus: bonus, penalty: 0 } });
    assert.ok(h.html.includes(`Tiempo restante · ${left} s × 2`));
    assert.ok(h.html.includes(`id="rBonus">+${bonus}</b>`));
    assert.doesNotMatch(h.html, /−0|Pistas:|movimiento/i);
    assert.equal(h.day.resultData().attempt.breakdown.timeBonus,bonus);
    assert.equal(h.day.resultData().attempt.elapsedMs,(60-left)*1000);
    h.day.stats(); assert.equal(h.sent[0].score, h.day.resultData().bestToday.score);
  }
});

test('estado de Inicio distingue disponibilidad, reintento, partida, reserva y resultado', async () => {
  const today = harness();
  assert.equal(today.day.homeStatus(), 'play');
  await today.day.play(); today.day.begin();
  assert.equal(today.day.homeStatus(), 'resume');
  today.day.cancelPending();
  today.storage.set(`${DAY_KEY}:turno:${DATE}`, JSON.stringify({ owner: 'otra pestaña', until: Date.now() + 10000 }));
  assert.equal(today.day.homeStatus(), 'busy');
  await today.day.play(); assert.match(today.html, /Partida en otra pestaña/);
  const finished = harness(); await finished.finish();
  assert.equal(finished.day.homeStatus(), 'play');
  finished.c.P12.asociado = false;
  assert.equal(finished.day.homeStatus(), 'result');
  const archived = harness({ date: '2026-12-15' }); archived.c.P12.asociado = false;
  assert.equal(archived.day.homeStatus(), 'archive');
  const future = harness({ date: '2026-12-17' });
  assert.equal(future.day.homeStatus(), 'future');
});

test('al terminar sale un solo resultado y Ver estadísticas no lo repite', async () => {
  const h = harness(); let shows = 0; h.c.P12.verResultados = () => shows++;
  await h.finish({ points: 900 });
  assert.equal(h.sent.length, 0);
  h.day.enviar();
  assert.deepEqual(h.sent, [{ medal: 'gold', score: 10900, points: 10900, moves: 5 }]);
  h.day.stats(); h.day.stats();
  assert.equal(h.sent.length, 1); assert.equal(shows, 2);
});

test('los botones del final son los mismos en la App y en el link directo, sin Inicio', () => {
  const h = harness(), actions = html => [...html.matchAll(/data-a="([^"]+)"/g)].map(m => m[1]);
  for (const iframe of [true, false]) for (const member of [true, false]) {
    h.c.APP.enIframe = iframe; h.c.P12.asociado = member;
    const again = member ? ['nextdia'] : [];
    assert.deepEqual(actions(h.day.endButtons()), [...again, 'stats']);
    assert.deepEqual(actions(h.day.endButtons(true)), ['home', ...again, 'stats']);
    assert.match(h.day.endButtons(true), />Volver</); assert.doesNotMatch(h.day.endButtons(true), /Inicio/);
  }
});

test('el resultado trae todos los campos que la ficha del CMS marca como obligatorios', async () => {
  // Copia de metrics_schema de p12kiosco (30/12/2026). Si falta uno, la App no registra la partida.
  const required = ['score', 'points', 'moves'];
  for (const won of [true, false]) {
    const h = harness(); await h.finish({ won, stars: won ? 3 : 0 }); h.day.enviar();
    for (const key of required) assert.ok(Number.isInteger(h.sent[0][key]) && h.sent[0][key] >= 0, key);
    assert.equal(h.sent[0].points, h.sent[0].score);
  }
});

test('un resultado que no se mandó espera a que la App lo acepte', async () => {
  const h = harness({ entries: [{ estado: 'ganó', medal: 'gold', puntos: 1000, estrellas: 3, movimientos: 4 }] });
  let task = null, delay = 0, shows = 0;
  h.c.performance = { now: () => 2000 }; h.c.setTimeout = (fn, ms) => { task = fn; delay = ms; return 1; };
  h.c.P12.verResultados = () => shows++;
  h.day.stats(); h.day.stats(); assert.equal(h.sent.length, 0); assert.equal(delay, 3500);
  task(); assert.equal(h.sent.length, 1); assert.equal(shows, 1);
  h.day.stats(); assert.equal(h.sent.length, 1); assert.equal(shows, 2);
});
