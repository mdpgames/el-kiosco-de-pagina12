#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { ROOT, captureSnapshot, hash, auditToolHash } = require('./level-audit-runtime.cjs');

function parseArgs(args) {
  const options = { phase: 'baseline', out: path.resolve(ROOT, '../pruebas/ritmo/contraste'), levels: '1-80', concurrency: 2, timeoutMs: 15000 };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--fresh') { options.fresh = true; continue; }
    const value = args[++i];
    switch (args[i - 1]) {
      case '--phase': options.phase = value; break;
      case '--out': options.out = path.resolve(value); break;
      case '--levels': options.levels = value; break;
      case '--concurrency': options.concurrency = +value; break;
      case '--timeout-ms': options.timeoutMs = +value; break;
      default: throw Error('Opción desconocida: ' + args[i - 1]);
    }
  }
  if (!['baseline', 'after'].includes(options.phase)) throw Error('--phase debe ser baseline o after.');
  if (options.phase === 'baseline' && options.fresh) throw Error('El baseline es inmutable; usar otro directorio para una captura distinta.');
  if (!Number.isInteger(options.concurrency) || options.concurrency < 1 || options.concurrency > 3) throw Error('Concurrencia permitida: 1 a 3.');
  if (!Number.isInteger(options.timeoutMs) || options.timeoutMs < 100 || options.timeoutMs > 60000) throw Error('Presupuesto permitido: 100 a 60000 ms por nivel.');
  const numbers = new Set();
  for (const part of options.levels.split(',')) {
    const match = part.match(/^(\d+)(?:-(\d+))?$/); if (!match) throw Error('Lista de niveles inválida.');
    const from = +match[1], to = +(match[2] || match[1]);
    if (from < 1 || to > 80 || to < from) throw Error('Los niveles deben estar entre 1 y 80.');
    for (let n = from; n <= to; n++) numbers.add(n);
  }
  options.numbers = [...numbers].sort((a, b) => a - b); return options;
}

function runLevel(snapshot, n, options) {
  return new Promise(resolve => {
    const worker = new Worker(path.join(__dirname, 'level-audit-worker.cjs'), {
      workerData: { snapshot, n, options }, resourceLimits: { maxOldGenerationSizeMb: 512 }
    });
    let partial = { n, sourceHash: snapshot.sourceHash }, done = false;
    const finish = result => {
      if (done) return; done = true; clearTimeout(timer); void worker.terminate();
      resolve({ ...result, auditToolHash: snapshot.auditToolHash || null, measuredBudgetMs: options.timeoutMs, cacheHit: false });
    };
    const timer = setTimeout(() => finish({ ...partial, status: 'timeout', timeoutMs: options.timeoutMs,
      oracle: partial.oracle || { status: 'time-budget-exhausted', minimumProven: false },
      note: 'Presupuesto de CPU/tiempo agotado; no demuestra que el nivel sea imposible.' }), options.timeoutMs);
    worker.on('message', message => {
      if (message.type === 'partial') partial = message.result;
      else if (message.type === 'result') finish(message.result);
      else if (message.type === 'error') finish({ ...partial, status: 'error', error: message.error });
    });
    worker.on('error', error => finish({ ...partial, status: 'error', error: { message: error.message } }));
    worker.on('exit', code => { if (!done) finish({ ...partial, status: 'error', error: { message: 'Worker terminó sin resultado: ' + code } }); });
  });
}

function summarize(results, snapshot, options) {
  return { schemaVersion: 1, phase: options.phase, sourceHash: snapshot.sourceHash, auditToolHash: snapshot.auditToolHash, capturedAt: snapshot.capturedAt,
    generatedAt: new Date().toISOString(), budgets: { perLevelMs: options.timeoutMs, concurrency: options.concurrency },
    count: results.length, requestedLevels: options.numbers, complete: results.filter(row => row.status === 'complete').length,
    verifiedWithinBudget: results.filter(row => row.oracle?.status === 'verified-in-time').length,
    timeouts: results.filter(row => row.status === 'timeout').map(row => row.n),
    errors: results.filter(row => row.status === 'error').map(row => ({ n: row.n, message: row.error?.message })),
    noVerifiedWitness: results.filter(row => row.oracle?.status !== 'verified-in-time').map(row => row.n),
    beltReplayUnverified: results.filter(row => row.oracle?.beltWaitEstimate?.physicalReplay === false).map(row => row.n),
    visiblePolicy: { name: 'visible-greedy-v1', tested: results.filter(row => row.visible).length,
      solved: results.filter(row => row.visible?.solved).length,
      warning: 'Una política heurística limitada a información visible; no representa una persona ni estima una tasa de victoria humana.' },
    caveats: ['Par y foundMoves son estimaciones/testigos, no mínimos demostrados.',
      'El solucionador de runtime deduplica destinos; no encontrar una solución no demuestra imposibilidad.',
      'Los testigos son lógicos: KE no modela tiempo. La rotativa se informa por separado, con supuestos geométricos; no es una sesión humana observada.',
      'El bot visible usa KE.move real con tres eventos instrumentados sólo en VM para seguir la máscara de paquetes; el motor del juego no se modifica.',
      'El bot observa la vista lógica de pliegos habilitados, no una simulación por píxel de la oclusión de cada sprite.',
      'Las métricas de tiempo reutilizadas de caché pertenecen a su medición original (measuredBudgetMs/cacheHit); no son una medición nueva.'],
    results };
}
function saveReports(report, out, phase) {
  fs.writeFileSync(path.join(out, phase + '.report.json'), JSON.stringify(report, null, 2));
  const fields = ['n', 'status', 'parEstimate', 'seconds', 'foundMoves', 'margin', 'pieces', 'typeCount', 'maxLayers', 'backPieces', 'deepPieces', 'wrapped', 'frontFree', 'mechanics', 'beltWaitSeconds', 'visibleSolved', 'visibleUsed', 'elapsedMs'];
  const rows = report.results.map(row => ({ n: row.n, status: row.status, ...row.metrics,
    mechanics: row.metrics?.mechanics.join('+'), foundMoves: row.oracle?.foundMoves,
    beltWaitSeconds: row.oracle?.beltWaitEstimate?.seconds, visibleSolved: row.visible?.solved, visibleUsed: row.visible?.used, elapsedMs: Math.round(row.elapsedMs || row.generationMs || 0) }));
  fs.writeFileSync(path.join(out, phase + '.summary.csv'), fields.join(',') + '\n' + rows.map(row => fields.map(field => JSON.stringify(row[field] ?? '')).join(',')).join('\n') + '\n');
  const markdown = [`# Auditoría ${phase}`, '', `Snapshot: ${report.sourceHash}`, '',
    `${report.verifiedWithinBudget}/${report.count} niveles con testigo lógico reproducido dentro del tiempo estimado. ${report.timeouts.length} agotaron el presupuesto; ${report.errors.length} errores.`, '',
    `Bot visible: ${report.visiblePolicy.solved}/${report.visiblePolicy.tested} resueltos con una política heurística. No es una tasa de victoria humana.`, '',
    ...report.caveats.map(note => '- ' + note), '',
    '| Nivel | Par estimado | Segundos | Testigo | Mecánicas reales | Bot visible |', '|---|---:|---:|---:|---|---|',
    ...rows.map(row => `| ${row.n} | ${row.parEstimate ?? '—'} | ${row.seconds ?? '—'} | ${row.foundMoves ?? 'sin verificar'} | ${row.mechanics || 'base'} | ${row.visibleSolved === undefined ? 'no medido' : row.visibleSolved ? 'resuelto' : 'sin resolver'} |`), ''];
  fs.writeFileSync(path.join(out, phase + '.report.md'), markdown.join('\n'));
}
function contentHash(row) {
  if (!row?.level) return null;
  const { cols, rows, shelves, wrap = [], belt = 0, goal = null } = row.level;
  return hash({ cols, rows, shelves, wrap, belt, goal });
}
function comparison(before, after) {
  const old = new Map(before.results.map(row => [row.n, row]));
  const levels = after.results.map(row => {
    const prior = old.get(row.n), changedBoard = contentHash(prior) !== contentHash(row);
    const metrics = value => value ? { pieces: value.metrics?.pieces, types: value.metrics?.typeCount, maxLayers: value.metrics?.maxLayers,
      backPieces: value.metrics?.backPieces, deepPieces: value.metrics?.deepPieces, wrapped: value.metrics?.wrapped,
      mechanics: value.metrics?.mechanics, seconds: value.metrics?.seconds, margin: value.metrics?.margin,
      parEstimate: value.metrics?.parEstimate, foundMoves: value.oracle?.foundMoves,
      waitSecondsEstimate: value.oracle?.beltWaitEstimate?.seconds, generationMs: value.generationMs,
      visibleSolved: value.visible?.solved, role: value.campaignMeta?.role || value.level?.role || null,
      objective: value.campaignMeta?.objective || value.level?.objective || null,
      seed: value.generationRequests?.[0]?.seed ?? value.campaignMeta?.seed ?? value.level?.seed ?? null } : null;
    return { n: row.n, curated: row.oracle?.origin === 'campaign-witness', changedBoard,
      boardHashBefore: contentHash(prior), boardHashAfter: contentHash(row),
      changedBudget: prior?.metrics?.seconds !== row.metrics?.seconds,
      changedStars: JSON.stringify(prior?.metrics?.starLimits) !== JSON.stringify(row.metrics?.starLimits),
      before: metrics(prior), after: metrics(row) };
  });
  return { schemaVersion: 1, generatedAt: new Date().toISOString(), sourceBefore: before.sourceHash, sourceAfter: after.sourceHash,
    auditToolHashBefore: before.auditToolHash || null, auditToolHashAfter: after.auditToolHash || null,
    sameAuditor: !!before.auditToolHash && before.auditToolHash === after.auditToolHash,
    count: levels.length, changedBoards: levels.filter(row => row.changedBoard).map(row => row.n),
    unchangedBoards: levels.filter(row => !row.changedBoard).map(row => row.n), curatedLevels: levels.filter(row => row.curated).map(row => row.n),
    verifiedBefore: before.verifiedWithinBudget, verifiedAfter: after.verifiedWithinBudget,
    visibleBefore: before.visiblePolicy, visibleAfter: after.visiblePolicy,
    caveat: 'Comparación entre bots y métricas de contenido. No demuestra diversión, dificultad humana ni mínimos óptimos. Esperas de rotativa son estimaciones geométricas.', levels };
}
function saveComparison(out) {
  const files = ['baseline', 'after'].map(phase => path.join(out, phase + '.report.json'));
  if (!files.every(file => fs.existsSync(file))) return;
  const report = comparison(...files.map(file => JSON.parse(fs.readFileSync(file, 'utf8'))));
  fs.writeFileSync(path.join(out, 'comparison.json'), JSON.stringify(report, null, 2));
  const md = ['# Comparación de la campaña', '',
    `Testigos lógicos dentro del tiempo: antes ${report.verifiedBefore}; después ${report.verifiedAfter}.`, '',
    `${report.changedBoards.length} góndolas cambiadas; ${report.unchangedBoards.length} conservadas. ${report.curatedLevels.length} con testigo de catálogo.`, '', report.caveat, '',
    '| Nivel | Rol | Piezas antes/después | Tipos antes/después | Segundos antes/después | Capas antes/después | Bot visible antes/después |',
    '|---|---|---:|---:|---:|---:|---|',
    ...report.levels.map(row => `| ${row.n} | ${row.after.role || (row.curated ? 'curado' : 'procedural')} | ${row.before?.pieces ?? '—'}/${row.after.pieces ?? '—'} | ${row.before?.types ?? '—'}/${row.after.types ?? '—'} | ${row.before?.seconds ?? '—'}/${row.after.seconds ?? '—'} | ${row.before?.maxLayers ?? '—'}/${row.after.maxLayers ?? '—'} | ${row.before?.visibleSolved ?? '—'}/${row.after.visibleSolved ?? '—'} |`), ''];
  fs.writeFileSync(path.join(out, 'comparison.md'), md.join('\n'));
}
function reportStem(options) {
  if (options.numbers.length === 80) return options.phase;
  const label = options.numbers.length <= 12 ? options.numbers.join('-')
    : `${options.numbers[0]}-${options.numbers.at(-1)}-n${options.numbers.length}-${hash(options.numbers).slice(0, 8)}`;
  return options.phase + '.levels-' + label;
}
function cachedResult(prior, snapshot) {
  return !!prior && prior.status === 'complete' && prior.sourceHash === snapshot.sourceHash && prior.auditToolHash === snapshot.auditToolHash;
}
function preserveReport(out, stem, next) {
  const file = path.join(out, stem + '.report.json');
  if (!fs.existsSync(file)) return;
  const previous = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (previous.sourceHash === next.sourceHash && previous.auditToolHash === next.auditToolHash) return;
  const suffix = (previous.auditToolHash || 'legacy').slice(0, 12) + '.' + new Date().toISOString().replace(/[:.]/g, '-');
  for (const ending of ['.report.json', '.report.md', '.summary.csv']) {
    const from = path.join(out, stem + ending);
    if (fs.existsSync(from)) fs.copyFileSync(from, path.join(out, stem + '.' + suffix + ending));
  }
}
async function main(args) {
  const options = parseArgs(args); fs.mkdirSync(options.out, { recursive: true });
  const snapshotPath = path.join(options.out, options.phase + '.snapshot.json');
  if (options.fresh && fs.existsSync(snapshotPath)) {
    const previous = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));
    fs.copyFileSync(snapshotPath, path.join(options.out, options.phase + '.snapshot.' + previous.sourceHash.slice(0, 12) + '.json'));
  }
  const historical = !options.fresh && fs.existsSync(snapshotPath) ? JSON.parse(fs.readFileSync(snapshotPath, 'utf8')) : captureSnapshot();
  if (options.fresh || !fs.existsSync(snapshotPath)) fs.writeFileSync(snapshotPath, JSON.stringify(historical, null, 2));
  const snapshot = { ...historical, auditToolHash: auditToolHash() };
  // Las fuentes históricas permanecen intactas; esta copia identifica el auditor de la nueva medición.
  fs.writeFileSync(path.join(options.out, options.phase + '.audit-snapshot.json'), JSON.stringify(snapshot, null, 2));
  const directory = path.join(options.out, options.phase + '-levels'); fs.mkdirSync(directory, { recursive: true });
  const results = [], queue = options.numbers.slice();
  console.log(JSON.stringify({ event: 'start', phase: options.phase, sourceHash: snapshot.sourceHash, levels: queue.length, timeoutMs: options.timeoutMs }));
  await Promise.all(Array.from({ length: options.concurrency }, async () => {
    while (queue.length) {
      const n = queue.shift(), file = path.join(directory, 'level-' + String(n).padStart(3, '0') + '.json');
      let result;
      if (fs.existsSync(file)) { const prior = JSON.parse(fs.readFileSync(file, 'utf8')); if (cachedResult(prior, snapshot)) result = { ...prior, cacheHit: true }; }
      result ||= await runLevel(snapshot, n, options);
      fs.writeFileSync(file, JSON.stringify(result, null, 2)); results.push(result);
      console.log(JSON.stringify({ event: 'level', n, status: result.status, solved: result.oracle?.status, par: result.metrics?.parEstimate,
        seconds: result.metrics?.seconds, found: result.oracle?.foundMoves, visible: result.visible?.solved, completed: results.length, total: options.numbers.length }));
    }
  }));
  results.sort((a, b) => a.n - b.n);
  const report = summarize(results, snapshot, options), stem = reportStem(options);
  preserveReport(options.out, stem, report); saveReports(report, options.out, stem);
  if (options.numbers.length === 80) saveComparison(options.out);
  console.log(JSON.stringify({ event: 'complete', phase: options.phase, verified: report.verifiedWithinBudget, total: report.count,
    timeouts: report.timeouts, errors: report.errors, out: options.out })); return report;
}
module.exports = { parseArgs, runLevel, summarize, comparison, contentHash, reportStem, cachedResult, main };
if (require.main === module) main(process.argv.slice(2)).then(report => {
  if (report.verifiedWithinBudget !== report.count || report.errors.length || report.timeouts.length) process.exitCode = 2;
}).catch(error => { console.error(error.stack); process.exitCode = 1; });
