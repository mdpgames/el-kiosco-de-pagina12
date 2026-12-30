'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { captureSnapshot, createRuntime, hash, initialState } = require('../scripts/level-audit-runtime.cjs');
const model = require('../scripts/level-audit-model.cjs');
const audit = require('../scripts/level-audit.cjs');
const snapshot = captureSnapshot();
const shelf = (f = [null, null, null], b = [], k = 0) => ({ f, b, k });
const level = shelves => ({ n: 1, cols: Math.min(3, shelves.length), rows: Math.ceil(shelves.length / Math.min(3, shelves.length)), par: 2, seconds: 45, shelves });

test('el cargador usa fuentes actuales y expone make únicamente en su VM de auditoría', async () => {
  const before = snapshot.sources['adventure.js'], runtime = createRuntime(snapshot);
  try {
    const generated = await runtime.make(1);
    assert.equal(generated.n, 1); assert.ok(generated.seconds > 0); assert.ok(generated.shelves.length > 0);
    assert.equal(snapshot.sources['adventure.js'], before); assert.ok(!before.includes('__auditMake'));
  } finally { runtime.close(); }
});

test('replay rechaza caja/caramelo inmóviles, persianas y destinos ocupados', () => {
  const E = model.engine(snapshot), L = level([shelf(['caja', 'caramelo', 'mate']), shelf(['mate', null, null], [], 2), shelf()]);
  const state = initialState(L, E);
  for (const move of [[0, 0, 2, 0], [0, 1, 2, 0], [0, 2, 1, 1], [0, 2, 0, 0], [5, 0, 2, 0], [0, 2, 2, 5]])
    assert.equal(!!model.legalMove(state, move, E), false);
  assert.equal(!!model.legalMove(state, [0, 2, 2, 0], E), true);
});

test('enumeración completa conserva destinos con distinta vecindad y acepta testigo que el solver poda', () => {
  const E = model.engine(snapshot), L = level([
    shelf(['mate', null, null]), shelf(['mate', 'mate', null]), shelf(['mate', 'mate', null]),
    shelf(), shelf(), shelf(['caja', null, null], [['mate', null, null]])
  ]);
  L.seconds = 40; const state = initialState(L, E);
  assert.equal(E.moves(state).some(move => move[0] === 0 && move[2] === 2), false);
  assert.equal(model.allMoves(state, E).some(move => move[0] === 0 && move[2] === 2), true);
  const replay = model.replay(L, [[0, 0, 2, 2], [5, 0, 1, 2]], E);
  assert.equal(replay.valid, true); assert.equal(replay.solved, true); assert.equal(replay.used,2);
});

test('instrumentar movimiento/venta/avance no altera el estado final del motor', () => {
  const rawHash = hash(snapshot.sources['engine.js']), E = model.engine(snapshot), hooked = model.engine(snapshot, true);
  const L = level([shelf(['mate', 'mate', null], [['sifon', 'sifon', null]]), shelf(['mate', 'sifon', null]), shelf()]);
  L.wrap = [[1, 0, 0], [1, 0, 1]];
  const mask = model.maskFor(L); model.attachMask(hooked, mask);
  const moves = [[1, 0, 0, 2], [1, 1, 0, 2]], a = model.replay(L, moves, E), b = model.replay(L, moves, hooked);
  assert.equal(a.solved, true); assert.equal(hash(a.state), hash(b.state));
  assert.equal(hash(snapshot.sources['engine.js']), rawHash); assert.equal(mask[0].b.length, 0);
});

test('el bot recibe la misma vista al variar paquetes, capas profundas o estantes cerrados', () => {
  const E = model.engine(snapshot), L = level([
    shelf(['secreto-a', null, null], [['visible-1', null, null], ['visible-2', null, null], ['profundo-a', null, null]]),
    shelf(['cerrado-a', null, null], [['cerrado-atras-a', null, null]], 3), shelf(['mate', 'mate', null])
  ]);
  L.wrap = [[0, 0, 0]];
  const first = initialState(L, E), second = E.clone(first);
  second.sh[0].f[0] = 'secreto-b'; second.sh[0].b[2][0] = 'profundo-b'; second.sh[1].f[0] = 'cerrado-b';
  second.sh[1].b[0][0] = 'cerrado-atras-b';
  const belt = { visible: () => true }, mask = model.maskFor(L);
  const viewA = model.visibleView(first, mask, belt), viewB = model.visibleView(second, mask, belt);
  assert.deepEqual(viewA, viewB); assert.equal(viewA.shelves[0].f[0], 'wrapped'); assert.equal(viewA.shelves[0].b.length, 2);
  assert.deepEqual(model.chooseVisibleMove(viewA), model.chooseVisibleMove(viewB));
  assert.doesNotMatch(JSON.stringify(viewA), /secreto-|profundo-|cerrado-/);
});

test('venta revela los paquetes vecinos y avance conserva la máscara de la capa de atrás', () => {
  const E = model.engine(snapshot, true), L = level([
    shelf(['mate', 'mate', null], [['sifon', null, null]]), shelf(['mate', 'alfajor', null]), shelf()
  ]);
  L.wrap = [[0, 1, 0], [1, 0, 1]]; const mask = model.maskFor(L); model.attachMask(E, mask);
  const state = initialState(L, E); E.move(state, 1, 0, 0, 2);
  assert.equal(mask[0].f[0], true); assert.equal(mask[1].f[1], false);
});

test('el bot visible nunca elige mover caja o caramelo ni un pliego fuera de pantalla', () => {
  const view = { shelves: [
    { open: true, onScreen: true, f: ['caja', 'caramelo', 'mate'], b: [] },
    { open: true, onScreen: true, f: [null, null, null], b: [] },
    { open: true, onScreen: false, f: ['mate', null, null], b: [] }
  ] };
  const choice = model.chooseVisibleMove(view); assert.equal(choice.move[0], 0); assert.equal(choice.move[1], 2); assert.equal(choice.move[2], 1);
});

test('comparación excluye título, versión, tiempo y metadata del hash de la góndola', () => {
  const row = { n: 1, level: level([shelf(['mate', null, null])]), metrics: { seconds: 4, starLimits: { s3: 2 } }, oracle: {}, visible: {} };
  const changed = { ...row, level: { ...row.level, title: 'Nuevo', campaignVersion: 7, seconds: 90 },
    metrics: { seconds: 9, starLimits: { s3: 3 } }, campaignMeta: { role: 'introducir', objective: 'Aprender', seed: 55 } };
  const report = value => ({ sourceHash: 'x', verifiedWithinBudget: 1, visiblePolicy: {}, results: [value] });
  const comparison = audit.comparison(report(row), report(changed));
  assert.deepEqual(comparison.unchangedBoards, [1]); assert.equal(comparison.levels[0].changedBudget, true);
  assert.equal(comparison.levels[0].after.role, 'introducir'); assert.equal(comparison.levels[0].after.objective, 'Aprender');
  assert.equal(comparison.levels[0].after.seed, 55); assert.equal(comparison.levels[0].changedStars, true);
});

test('CLI preserva baseline inmutable y valida rangos y presupuestos', () => {
  assert.throws(() => audit.parseArgs(['--fresh']), /inmutable/);
  assert.throws(() => audit.parseArgs(['--levels', '0-80']), /entre 1 y 80/);
  assert.throws(() => audit.parseArgs(['--timeout-ms', '1']), /Presupuesto/);
  const parsed = audit.parseArgs(['--phase', 'after', '--fresh', '--levels', '1-3,3,8']);
  assert.deepEqual(parsed.numbers, [1, 2, 3, 8]); assert.equal(parsed.fresh, true);
});

test('la caché invalida cambios del auditor y los informes parciales no usan el nombre completo', () => {
  const prior = { status: 'complete', sourceHash: 'src', auditToolHash: 'tools-v1' };
  assert.equal(audit.cachedResult(prior, { sourceHash: 'src', auditToolHash: 'tools-v1' }), true);
  assert.equal(audit.cachedResult(prior, { sourceHash: 'src', auditToolHash: 'tools-v2' }), false);
  assert.equal(audit.cachedResult(prior, { sourceHash: 'changed', auditToolHash: 'tools-v1' }), false);
  assert.equal(audit.reportStem(audit.parseArgs(['--levels', '73'])), 'baseline.levels-73');
  assert.equal(audit.reportStem(audit.parseArgs([])), 'baseline');
  assert.ok(audit.reportStem(audit.parseArgs(['--levels', '1-79'])).length < 70);
});

test('Worker puede cortarse por presupuesto sin declarar imposible un nivel', { timeout: 4000 }, async () => {
  const looping = { ...snapshot, sources: { ...snapshot.sources, 'generator.js': 'function procGen(){for(;;){}}' } };
  looping.sources['campaign.js'] = 'const CAMPAIGN = {version:5,forVersion(){for(;;){}}};';
  const result = await audit.runLevel(looping, 17, { timeoutMs: 150 });
  assert.equal(result.status, 'timeout'); assert.equal(result.oracle.minimumProven, false);
  assert.match(result.note, /no demuestra/);
});

test('CLI devuelve 2 ante errores y conserva el informe completo al ejecutar un subconjunto', { timeout: 5000 }, t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'kiosco-audit-test-'));
  t.after(() => {
    const resolved = fs.realpathSync(directory), prefix = path.resolve(os.tmpdir()) + path.sep + 'kiosco-audit-test-';
    assert.ok(resolved.toLowerCase().startsWith(prefix.toLowerCase()));
    fs.rmSync(resolved, { recursive: true, force: true });
  });
  const broken = { ...snapshot, sources: { ...snapshot.sources, 'engine.js': 'throw Error("controlled-audit-error");' } };
  fs.writeFileSync(path.join(directory, 'baseline.snapshot.json'), JSON.stringify(broken));
  const completeReport = '{"preserved":"complete-report"}';
  fs.writeFileSync(path.join(directory, 'baseline.report.json'), completeReport);
  const run = spawnSync(process.execPath, [path.join(__dirname, '../scripts/level-audit.cjs'), '--phase', 'baseline', '--out', directory,
    '--levels', '1', '--timeout-ms', '1000'], { encoding: 'utf8', timeout: 4000, windowsHide: true });
  assert.equal(run.status, 2, run.stderr);
  const partial = JSON.parse(fs.readFileSync(path.join(directory, 'baseline.levels-1.report.json'), 'utf8'));
  assert.equal(partial.count, 1); assert.match(partial.errors[0].message, /controlled-audit-error/);
  assert.ok(partial.auditToolHash); assert.equal(partial.results[0].auditToolHash, partial.auditToolHash);
  assert.equal(fs.readFileSync(path.join(directory, 'baseline.report.json'), 'utf8'), completeReport);
});
