'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const ROOT = path.resolve(__dirname, '..');
const hash = value => crypto.createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');
const plain = value => JSON.parse(JSON.stringify(value));
function auditToolHash() {
  const files = fs.readdirSync(__dirname).filter(name => /^level-audit.*\.cjs$/.test(name)).sort();
  return hash(Object.fromEntries(files.map(name => [name, hash(fs.readFileSync(path.join(__dirname, name), 'utf8'))])));
}

function captureSnapshot(root = ROOT) {
  const sources = {};
  for (const name of fs.readdirSync(path.join(root, 'src')).filter(name => name.endsWith('.js')).sort())
    sources[name] = fs.readFileSync(path.join(root, 'src', name), 'utf8');
  const hashes = Object.fromEntries(Object.entries(sources).map(([name, source]) => [name, hash(source)]));
  return { schemaVersion: 1, capturedAt: new Date().toISOString(), sourceRoot: root, sourceHash: hash(hashes), auditToolHash: auditToolHash(), hashes, sources };
}

function createRuntime(snapshot, { generationTimeoutMs = 15000, onRequest = () => {} } = {}) {
  const solutions = new Map(), requests = [], local = new Map(), { sources } = snapshot;
  const context = vm.createContext({
    console, Date, Math, Map, Set, WeakSet, JSON, Promise, URLSearchParams, AbortSignal,
    APP: { app: false, userId: null, hoy: () => '2026-12-16' }, TEST: null, PROC: null, G: null,
    P: { vistas: {} }, P12: { asociado: true, prueba: true },
    localStorage: { getItem: key => local.get(key) ?? null, setItem: (key, value) => local.set(key, value), removeItem: key => local.delete(key) },
    document: { addEventListener() {} }, addEventListener() {},
    navigator: { hardwareConcurrency: 4 }, innerWidth: 390, innerHeight: 844, matchMedia: () => ({ matches: false }),
    performance: { now: () => performance.now() },
    setTimeout: (fn, ms) => setTimeout(fn, ms === 15000 ? generationTimeoutMs : ms), clearTimeout,
    avLibre: () => true, VIDAS: { hay: () => true }, modal() {},
    $: selector => ({ textContent: selector === '#engsrc' ? sources['engine.js'] : selector === '#gensrc' ? sources['generator.js'] : '' }),
    Blob: class { constructor(parts) { this.parts = parts; } },
    URL: { createObjectURL: () => 'blob:audit', revokeObjectURL() {} },
    fetch: async () => { throw Error('La auditoría no usa red.'); }
  });
  for (const name of ['engine.js', 'generator.js', 'levels.js']) vm.runInContext(sources[name], context, { filename: name });
  const E = context.KE;
  const originalSolve = E.solve;
  E.solve = function (state, width, depth) {
    const result = originalSolve(state, width, depth);
    if (result) {
      const key = stateHash(state), previous = solutions.get(key);
      if (!previous || result.length < previous.length) solutions.set(key, plain(result));
    }
    return result;
  };
  // El generador del Worker usa exactamente engine.js/generator.js de este snapshot.
  // El proceso padre ejecuta esta VM en un worker_threads cancelable: no existe un solver de reemplazo.
  context.Worker = class {
    postMessage(message) {
      requests.push(plain(message.q));
      onRequest(plain(message.q), plain(requests));
      setImmediate(() => {
        try { this.onmessage?.({ data: { id: message.id, r: context.procGen(E, message.q) } }); }
        catch (error) { this.onerror?.({ message: error.message, preventDefault() {} }); }
      });
    }
    terminate() {}
  };
  const start = sources['setup.js'].indexOf('const NAMES ='), end = sources['setup.js'].indexOf('/* ---------- progreso');
  if (start < 0 || end <= start) throw Error('No se encontró el bloque de datos del setup actual.');
  if (sources['tutorial-content.js']) vm.runInContext(sources['tutorial-content.js'], context, { filename: 'tutorial-content.js' });
  vm.runInContext(sources['setup.js'].slice(start, end), context, { filename: 'setup-data.js' });
  vm.runInContext(sources['state.js'], context, { filename: 'state.js' });
  if (sources['campaign.js']) vm.runInContext(sources['campaign.js'], context, { filename: 'campaign.js' });
  if (sources['journey.js']) vm.runInContext(sources['journey.js'], context, { filename: 'journey.js' });
  const anchor = 'return { ir, estrellas, replay';
  if (!sources['adventure.js'].includes(anchor)) throw Error('Cambió la interfaz de PROC; actualizar el cargador de auditoría.');
  const instrumented = sources['adventure.js'].replace(anchor, 'return { __auditMake: make, ir, estrellas, replay');
  vm.runInContext(instrumented, context, { filename: 'adventure.js' });
  return { E, context, solutions, requests,
    make: (n, version) => context.PROC.__auditMake(n, version),
    starLimits: seconds => vm.runInContext('starLims', context)(seconds),
    curatedSolution: n => sources['campaign.js'] ? vm.runInContext('typeof CAMPAIGN !== "undefined" ? CAMPAIGN.starSolution || CAMPAIGN.solution : null', context)?.(n) : null,
    campaignMeta: n => sources['campaign.js'] ? vm.runInContext('typeof CAMPAIGN !== "undefined" && CAMPAIGN.meta ? CAMPAIGN.meta : null', context)?.(n) : null,
    close() { context.PROC.cancelGeneration(); } };
}

function initialState(level, E) {
  return E.clone({ m: 0, g: 0, goal: level.goal || null, cols: level.cols, rows: level.rows, sh: level.shelves });
}
function stateHash(state) {
  return hash({ cols: state.cols, rows: state.rows, goal: state.goal || null,
    sh: state.sh.map(shelf => ({ f: shelf.f, b: shelf.b, k: shelf.k || 0 })) });
}

module.exports = { ROOT, hash, plain, auditToolHash, captureSnapshot, createRuntime, initialState, stateHash };
