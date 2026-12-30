'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = n => fs.readFileSync(path.join(__dirname, '..', 'src', n), 'utf8');
const shelf = (f = [null, null, null], b = [], k = 0) => ({ f, b, k });
const clean = v => JSON.parse(JSON.stringify(v));
function harness({ sandbox = true, mode = 'av', shelves = [shelf(['mate', 'mate', null]), shelf(['mate', null, null])], seconds = 6 } = {}) {
  let entries = 0, exits = 0, network = 0;
  const ctx = vm.createContext({ console, NAMES: { mate: 'Mate', diario: 'Diario', sifon: 'Sifón' },
    DEBUG_SCOPE: { active: sandbox, enter() { entries++; }, exit() { exits++; } },
    APP: { userId: 'dato-secreto-no-exportable', fecha: '2026-12-16' }, PERFIL: { F: { privado: true } },
    PROC: { versionInfo: () => ({ generatorVersion: 2, rulesVersion: 'av-stars-v1', dailyVersion: 'v2' }) },
    fetch() { network++; throw Error('no network'); }, G: null });
  vm.runInContext(source('engine.js') + '\n' + source('diagnostics.js') + '\nglobalThis.diag = DIAG;', ctx);
  function start(s = shelves, m = mode) {
    let id = 0;
    const mk = t => t === null ? null : { id: id++, t, w: false };
    ctx.G = { n: 1, L: { cols: s.length, rows: 1, seconds, par: 1, seed: 12345, campaignVersion: 1, generatorVersion: 2, rulesVersion: 'av-stars-v1', levelId: 'av:v1:1', mechs: [] },
      sh: s.map(x => ({ f: x.f.map(mk), b: x.b.map(r => r.map(mk)), k: x.k })),
      m: 0, g: 0, goal: null, mode: m, used: 0, score: 0, pen: 0, hints: 3, undos: 3, lock: new Set(), hist: [], over: false };
    ctx.diag.begin(ctx.G); return ctx.G;
  }
  function applyState(s) {
    let id = 0; const mk = t => t === null ? null : { t, id: id++, w: false };
    ctx.G.sh = s.sh.map(x => ({ f: x.f.map(mk), b: x.b.map(r => r.map(mk)), k: x.k })); ctx.G.m = s.m; ctx.G.g = s.g;
  }
  function move(a = 1, sa = 0, b = 0, sb = 2) {
    const G = ctx.G, before = ctx.diag.data().final.state;
    ctx.diag.event('mover', { a, sa, b, sb, estado: 'payload ignored' });
    G.hist.push({ state: before, used: G.used }); const next = ctx.KE.clone(before); ctx.KE.move(next, a, sa, b, sb); applyState(next); G.used++;
  }
  function undo() {
    ctx.diag.event('deshacer', {}); const previous = ctx.G.hist.pop(); applyState(previous.state); 
  }
  start(); return { ctx, diag: ctx.diag, start, move, undo, applyState, get entries() { return entries; }, get exits() { return exits; }, get network() { return network; } };
}

test('exporta baseline exacto, metadata versionada y acciones reproducidas con KE real, sin cuenta ni perfil', () => {
  const h = harness(); h.move(); h.ctx.G.resultHandled = 'win'; h.ctx.G.won = true; h.diag.event('gana');
  const d = h.diag.data(), result = h.diag.verify(d), text = JSON.stringify(d);
  assert.equal(result.ok, true); assert.equal(result.solution, true); assert.equal(result.steps, 1); assert.equal(result.remaining, 6);
  assert.equal(d.level.seed, 12345); assert.equal(d.level.rulesVersion, 'av-stars-v1'); assert.equal(d.level.generatorVersion, 2);
  assert.equal(d.baseline.state.sh[1].f[0], 'mate'); assert.equal(d.final.state.sh[1].f[0], null);
  assert.equal(text.includes('dato-secreto'), false); assert.equal(text.includes('privado'), false); assert.equal(text.includes('payload ignored'), false);
  assert.equal(h.network, 0);
});

test('fuera del sandbox sólo observa; los forzados se bloquean y entrar/salir delega al bootstrap', () => {
  const h = harness({ sandbox: false }), before = clean(h.ctx.G);
  assert.equal(h.diag.record('force-win', { stars: 0 }), false); assert.equal(h.diag.record('adjust', { field: 'score', value: 500 }), false);
  assert.equal(h.diag.ensureSandbox(), false); assert.equal(h.entries, 1); h.diag.exitSandbox(); assert.equal(h.exits, 1);
  assert.deepEqual(clean(h.ctx.G), before); assert.equal(h.diag.data().actions.length, 0); assert.equal(h.network, 0);
});

test('victoria sintética de cero estrellas es reproducible pero nunca se acredita como solución natural', () => {
  const h = harness(); h.diag.record('force-win', { stars: 0 }); h.ctx.G.resultHandled = 'win'; h.ctx.G.won = true;
  h.diag.event('gana'); const d = h.diag.data(), r = h.diag.verify(d);
  assert.equal(d.actions[0].stars, 0); assert.equal(r.ok, true); assert.equal(r.synthetic, true); assert.equal(r.solution, false);
  assert.ok(r.notes.some(n => n.includes('sintética')));
});

test('cada motivo de derrota sintética queda explícito sin exigir que el tablero esté perdido', () => {
  for (const reason of ['time', 'stuck', 'quit']) {
    const h = harness(); h.diag.record('force-loss', { reason }); h.ctx.G.resultHandled = reason; h.diag.event('pierde', { motivo: reason });
    const r = h.diag.verify(h.diag.data()); assert.equal(r.ok, true, reason); assert.equal(r.solution, false); assert.equal(r.synthetic, true);
  }
});

test('deshacer reproduce el tablero y conserva el recuento interno de acciones en ambos modos', () => {
  for (const mode of ['av', 'dia']) {
    const h = harness({ mode }); h.move(); h.undo();
    const d = h.diag.data(), r = h.diag.verify(d);
    assert.equal(r.ok, true); assert.equal(r.used, 1); assert.deepEqual(clean(d.final.state), clean(d.baseline.state));
  }
});

test('la pista no consume segundos y el ajuste de tiempo marca la traza sintética', () => {
  const h = harness(); h.diag.event('pista', { mv: [1, 0, 0, 2] }); h.ctx.G.elapsedMs=2000;
  h.diag.record('adjust', { field: 'seconds', value: 9 }); h.ctx.G.L.seconds = 9; h.move();
  const r = h.diag.verify(h.diag.data()); assert.equal(r.ok, true); assert.equal(r.used, 1); assert.equal(r.remaining, 7); assert.equal(r.synthetic, true);
  const daily = harness({ mode: 'dia' }); daily.diag.event('pista', { mv: [1, 0, 0, 2] }); daily.ctx.G.pen = 100;
  assert.equal(daily.diag.verify(daily.diag.data()).used, 0);
});

test('primer evento toma la restauración diaria que ocurrió después de startLevel', () => {
  const h = harness({ mode: 'dia' }); h.ctx.G.used = 4; h.ctx.G.score = 300; h.move();
  const d = h.diag.data(); assert.equal(d.baseline.counters.used, 4); assert.equal(d.baseline.counters.score, 300);
  const r = h.diag.verify(d); assert.equal(r.ok, true); assert.equal(r.used, 5); assert.equal(r.solution, false);
});

test('consulta de pista exporta presupuesto neto, modo, rechazo y repetición sin copiar datos ajenos', () => {
  const h = harness();
  h.ctx.G.nb = 3; h.ctx.BELT = { manual: () => true };
  const g = h.ctx.G;
  h.diag.hint(g, { budget: 5, repeat: false, reason: 'worker-timeout', privado: 'secreto' });
  h.diag.hint(g, { budget: 5, repeat: false, reason: 'shown', move: [1, 0, 0, 2] });
  h.diag.event('pista', { mv: [1, 0, 0, 2] });
  g.hints--;
  h.ctx.BELT.manual = () => false;
  h.diag.hint(g, { budget: 5, repeat: true, reason: 'shown', move: [1, 0, 0, 2] });
  const d = clean(h.diag.data());
  assert.equal(d.schemaVersion, 3);
  assert.deepEqual(d.hints.map(x => [x.action, x.reason, x.budget, x.belt, x.repeat]), [
    [0, 'worker-timeout', 5, 'manual', false], [0, 'shown', 5, 'manual', false], [1, 'shown', 5, 'automatic', true],
  ]);
  assert.deepEqual(d.actions[0], { type: 'hint', move: [1, 0, 0, 2] });
  assert.equal(h.diag.lastHint().repeat, true);
  assert.equal(JSON.stringify(d).includes('secreto'), false);
  assert.equal(h.diag.verify(d).ok, true);
  d.hints[0].reason = 'arbitrary';
  assert.throws(() => h.diag.importJSON(JSON.stringify(d)), /Consulta de pista inválida/);
  h.start(); h.diag.hint(g, { budget: 5, reason: 'shown', move: [1, 0, 0, 2] });
  assert.equal(h.diag.lastHint(), null, 'Un intento viejo no se atribuye al tablero nuevo');
});

test('rechaza JSON antiguo y un historial de base de otro tablero o de un futuro movimiento', () => {
  const h = harness();
  h.move();
  const legacy = clean(h.diag.data());
  legacy.schemaVersion = 1;
  delete legacy.baseline.history; delete legacy.hints;
  delete legacy.context.resumed; delete legacy.context.build;
  assert.throws(() => h.diag.importJSON(JSON.stringify(legacy)),/Versión/);

  const a = clean(h.diag.data());
  a.baseline.counters.used = 2;
  a.baseline.history.push({ state: clean(a.baseline.state), used: 2 });
  assert.throws(() => h.diag.importJSON(JSON.stringify(a)), /Historial de base inválido/);
  a.baseline.history[0].used = 1; a.baseline.history[0].state.sh[0].k = 1;
  assert.throws(() => h.diag.importJSON(JSON.stringify(a)), /Historial de base inválido/);
});

test('una nueva G corta la grabación anterior y ningún evento de puntero entra al diagnóstico', () => {
  const h = harness(); h.move(); h.start(); h.diag.event('clic', { x: 20, privado: 'no' });
  assert.equal(h.diag.data().actions.length, 0); assert.equal(h.diag.data().baseline.counters.used, 0);
});

test('replay rechaza índices, destinos ocupados, origen especial y persianas cerradas', () => {
  const fixtures = [
    { shelves: [shelf(['caja', null, null]), shelf()], move: [0, 0, 1, 0] },
    { shelves: [shelf(['caramelo', null, null]), shelf()], move: [0, 0, 1, 0] },
    { shelves: [shelf(['mate', null, null]), shelf([null, null, null], [], 2)], move: [0, 0, 1, 0] },
    { shelves: [shelf(['mate', null, null]), shelf(['mate', null, null])], move: [0, 0, 1, 0] },
    { shelves: [shelf(['mate', null, null]), shelf()], move: [10, 0, 1, 0] }
  ];
  for (const f of fixtures) {
    const h = harness(f), d = clean(h.diag.data()); d.actions.push({ type: 'move', move: f.move });
    const r = h.diag.verify(d); assert.equal(r.ok, false); assert.ok(r.errors.some(e => /ilegal/.test(e)), r.errors.join(';'));
  }
});

test('detecta divergencia, resolución pendiente, truncado y motor diferente sin decir imposible', () => {
  const h = harness(); h.move();
  for (const mutate of [d => d.engine.fingerprint = '00000000', d => d.final.busy = true, d => d.truncated = true,
    d => d.final.state.sh[0].f[0] = 'mate', d => d.final.counters.used++]) {
    const d = clean(h.diag.data()); mutate(d); const r = h.diag.verify(d); assert.equal(r.ok, false); assert.ok(r.errors.length); assert.ok(!r.errors.join().includes('imposible'));
  }
});

test('no acepta victoria o derrota naturales contradictorias ni deshacer fuera del baseline', () => {
  const h = harness(), d = clean(h.diag.data()); d.final.result = 'win'; d.final.won = true;
  assert.equal(h.diag.verify(d).ok, false);
  d.final.result = 'stuck'; d.final.won = false; assert.equal(h.diag.verify(d).ok, false);
  d.final.result = null; d.actions = [{ type: 'undo' }]; assert.equal(h.diag.verify(d).ok, false);
});

test('importación JSON valida límites y campos: nunca ejecuta código ni modifica G, progreso o red', () => {
  const h = harness(); h.move(); const before = clean(h.ctx.G), text = JSON.stringify(h.diag.data());
  const imported = h.diag.importJSON(text); assert.equal(imported.verification.ok, true);
  imported.data.baseline.state.m = 999; assert.notEqual(h.diag.imported.data.baseline.state.m, 999);
  for (const bad of ['globalThis.pwned=1', '{"__proto__":{"pwned":true}}', text.replace('"actions":[', '"eval":"alert(1)","actions":['), ' '.repeat(h.diag.maxText + 1)])
    assert.throws(() => h.diag.importJSON(bad));
  const d = JSON.parse(text); d.actions = Array.from({ length: 2001 }, () => ({ type: 'hint' })); assert.throws(() => h.diag.importJSON(JSON.stringify(d)));
  d.actions = [{ type: 'script', source: 'globalThis.pwned=1' }]; assert.throws(() => h.diag.importJSON(JSON.stringify(d)));
  assert.equal(h.ctx.pwned, undefined); assert.deepEqual(clean(h.ctx.G), before); assert.equal(h.network, 0);
});

test('huella y replay se mantienen al reordenar claves JSON y rechazan productos ajenos', () => {
  const h = harness(); h.move(); const d = clean(h.diag.data());
  const reorder = x => Array.isArray(x) ? x.map(reorder) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).reverse().map(k => [k, reorder(x[k])])) : x;
  assert.equal(h.diag.verify(reorder(d)).ok, true);
  d.baseline.state.sh[0].f[0] = '<script>'; assert.throws(() => h.diag.importJSON(JSON.stringify(d)));
});

test('el límite de acciones se informa como truncado y no produce una confirmación falsa', () => {
  const h = harness(); for (let i = 0; i < 2001; i++) h.diag.record('adjust', { field: 'hints', value: 3 });
  const d = h.diag.data(); assert.equal(d.actions.length, 2000); assert.equal(d.truncated, true); assert.equal(h.diag.verify(d).ok, false);
});
