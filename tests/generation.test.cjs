const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { Worker: Thread } = require('node:worker_threads');
const source = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
function harness({ mode = 'actual', saved = null, app = false, fetch } = {}) {
  const storageKey = app ? 'kiosco-proc:user:persona' : 'kiosco-proc';
  const map = new Map(saved ? [[storageKey, JSON.stringify(saved)]] : []), elements = new Map(), blobs = new Map(), timers = new Map();
  const workers = [], starts = []; let timer = 0, nextBlob = 0, calls = 0, solverOnMain = 0, modalHTML = '';
  const element = id => { if (!elements.has(id)) elements.set(id, { textContent: '', classList: { contains: () => false, add() {} } }); return elements.get(id); };
  element('#engsrc').textContent = source('engine.js'); element('#gensrc').textContent = source('generator.js');
  class BrowserWorker {
    constructor(url) {
      workers.push(this);
      if (mode === 'actual') {
        const code = 'const {parentPort}=require("node:worker_threads"); let onmessage; const postMessage=data=>parentPort.postMessage(data);' +
          '(function(module){' + blobs.get(url).parts.join('') + '})(undefined); parentPort.on("message",data=>onmessage({data}));';
        this.thread = new Thread(code, { eval: true });
        this.thread.on('message', data => this.onmessage?.({ data }));
        this.thread.on('error', error => this.onerror?.({ message: error.message, preventDefault() {} }));
      }
    }
    postMessage(message) {
      calls++;
      if (this.thread) this.thread.postMessage(message);
      else if (mode === 'null') queueMicrotask(() => this.onmessage({ data: { id: message.id, r: null } }));
    }
    terminate() { this.stopped = true; if (this.thread) void this.thread.terminate(); }
  }
  const ctx = vm.createContext({
    APP: { app, userId: app ? 'persona' : null, hoy: () => '2026-12-16' }, TEST: null, PROC: null, P: { vistas: {} }, G: null,
    Date, Math, Map, Set, JSON, encodeURIComponent, console, URLSearchParams, AbortSignal,
    localStorage: { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k) },
    document: { addEventListener() {} }, addEventListener() {},
    setTimeout: (fn, ms) => { timers.set(++timer, { fn, ms }); return timer; }, clearTimeout: id => timers.delete(id),
    Worker: mode === 'unavailable' ? undefined : BrowserWorker,
    Blob: class { constructor(parts) { this.parts = parts; } },
    URL: { createObjectURL(blob) { const key = 'blob:' + ++nextBlob; blobs.set(key, blob); return key; }, revokeObjectURL: key => blobs.delete(key) },
    $: element, modal: html => { modalHTML = html; },
    fetch: fetch || (async () => { throw Error('should not use API in local mode'); }),
    matchMedia: () => ({ matches: false }), navigator: { hardwareConcurrency: 4 }, innerWidth: 390, innerHeight: 844,
    NAMES: { diario: 'Diario', mate: 'Mate', radio: 'Radio', sifon: 'Sifón', alfajor: 'Alfajor', casete: 'Casete', bondi: 'Bondi', pinguino: 'Pingüino', empanada: 'Empanada', ancho: 'Ancho', damajuana: 'Damajuana', pava: 'Pava', chupetin: 'Chupetín', joystick: 'Joystick', vinilo: 'Vinilo', balero: 'Balero', bombo: 'Bombo', pelota: 'Pelota', bandoneon: 'Bandoneón', subte: 'Subte', maquina: 'Máquina' },
    MECH: Object.fromEntries(['persiana', 'envuelto', 'rotativa', 'caja', 'caramelo', 'pedido'].map(name => [name, { name, title: name, vol: '', tip: name }])),
    TIPS: {}, NEW: {}, TITLES: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [i + 1, ['Título', '']])),
    HEADS: new Proxy({}, { get: (_, key) => typeof key === 'string' ? ['Título 1', 'Título 2'] : undefined }),
    starLims: () => ({ s3: 5 }), avLibre: () => true,
    VIDAS: { hay: () => true, sinVidas() {} },
    startLevel: (n, quiet, level, mode) => { starts.push({ n, quiet, level, mode }); },
    procGen: () => { solverOnMain++; throw Error('main-thread solver'); }
  });
  vm.runInContext(source('state.js') + '\nglobalThis.STATE=STATE;', ctx);
  vm.runInContext(source('levels.js'), ctx);
  ctx.CAMPAIGN=require('../src/campaign.js');
  vm.runInContext(source('journey.js'), ctx);
  vm.runInContext(source('adventure.js') + '\nglobalThis.PROC=PROC;', ctx);
  return { ctx, proc: ctx.PROC, workers, timers, elements, starts, map, storageKey,
    get calls() { return calls; }, get solverOnMain() { return solverOnMain; }, get modal() { return modalHTML; },
    close() { ctx.PROC.cancelGeneration(); } };
}

test('Worker sin respuesta vence a los 15 s, termina y no ejecuta solver en UI', async () => {
  const h = harness({ mode: 'timeout' }); const pending = h.proc.makeFija('2026-12-16');
  const timeout = [...h.timers.values()].find(timer => timer.ms === 15000); assert.ok(timeout);
  timeout.fn(); await assert.rejects(pending, /generation-timeout/);
  assert.equal(h.workers[0].stopped, true); assert.equal(h.solverOnMain, 0);
});

test('error de Worker y falta de soporte tienen salida recuperable sin solver síncrono', async () => {
  const broken = harness({ mode: 'timeout' }), pending = broken.proc.makeFija('2026-12-16');
  broken.workers[0].onerror({ preventDefault() {} }); await assert.rejects(pending, /generation-worker/);
  const absent = harness({ mode: 'unavailable' }); await assert.rejects(absent.proc.makeFija('2026-12-16'), /generation-worker/);
  assert.equal(broken.solverOnMain + absent.solverOnMain, 0);
});

test('el generador diario que no encuentra solución agota tres intentos sin crear un tablero imposible',async()=>{
  const h=harness({mode:'null'});
  await assert.rejects(h.proc.makeFija('2026-12-21'),/generation-no-solution/);
  assert.equal(h.calls,3); assert.equal(h.starts.length,0); h.close();
});

test('cancelar carga no inicia una partida ni consume un intento al terminar el Worker', async () => {
  const h = harness({ mode: 'timeout', saved: { n: 14, done: {}, lv: {} } });
  const loading = h.proc.play();
  // Cancelar públicamente el trabajo conserva el tablero guardado; el rechazo se convierte en una tarjeta de recuperación.
  h.proc.cancelGeneration(); await loading;
  assert.equal(h.starts.length, 0); assert.equal(h.proc.S.n, 14); assert.equal(h.solverOnMain, 0);
});

test('los niveles anteriores se reconstruyen con reloj y conservan el avance', async () => {
  const current = { n: 14, av: 4, cols: 1, rows: 1, par: 9, moves: 12, shelves: [{ f: ['mate', null, null], b: [], k: 0 }] };
  const replay = { ...current, n: 27, savedMarker: 'original' };
  const h = harness({ mode: 'unavailable', saved: { n: 14, cur: current, done: { 27: 2 }, lv: { 27: replay } } });
  await h.proc.play(); await h.proc.replay(27);
  assert.equal(h.starts[0].level.av, 12); assert.ok(h.starts[1].level.seconds); assert.equal(h.proc.S.done[27],2); assert.equal(h.calls, 0);
});

test('abrir un nivel fijo invalida una generación previa que termina más tarde', async () => {
  const h = harness({ mode: 'timeout' }), old = h.proc.replay(74);
  await h.proc.replay(1);
  assert.equal(h.workers.length,0);
  await old;
  assert.equal(h.starts.length, 1); assert.equal(h.starts[0].n, 1); h.close();
});

test('guardar desde una pestaña atrasada conserva progreso y estrellas de otra pestaña offline', () => {
  const h = harness({ mode: 'unavailable', saved: { n: 1, done: {}, lv: {} } });
  h.map.set(h.storageKey, JSON.stringify({ n: 10, done: { 1: 3, 2: 0, 9: 2 }, lv: {}, sync: { updatedAt: 100, revision: 1 } }));
  h.proc.estrellas(0);
  const persisted = JSON.parse(h.map.get(h.storageKey));
  assert.equal(persisted.n, 10); assert.equal(persisted.done[1], 3); assert.equal(persisted.done[2], 0);
});

test('reset local gana a remoto de epoch anterior aunque el remoto tenga metadatos más nuevos', async () => {
  const posted = [];
  const h = harness({ mode: 'unavailable', app: true,
    saved: { n: 1, done: {}, lv: {}, resetAt: 200, sync: { updatedAt: 2000, revision: 1 } },
    fetch: async (_, options = {}) => {
      if (options.method === 'POST') { posted.push(JSON.parse(options.body)); return { ok: true, json: async () => ({ saved: true }) }; }
      return { ok: true, json: async () => ({ found: true, state: { schemaVersion: 1, partida_finalizada: false,
        updatedAt: 5000, revision: 3, adventure: { n: 20, done: { 1: 3 }, resetAt: 0 } } }) };
    }
  });
  await settle();
  assert.equal(h.proc.S.n, 1); assert.equal(h.proc.S.resetAt, 200); assert.deepEqual(Object.keys(h.proc.S.done), []);
  assert.equal(posted[0].state.adventure.resetAt, 200); assert.ok(posted[0].state.updatedAt > 5000);
});

test('merge Aventura conserva el avance local aun cuando la copia remota atrasada tiene fecha nueva', async () => {
  const posted = [];
  const h = harness({ mode: 'unavailable', app: true,
    saved: { n: 12, done: { 1: 3, 11: 0 }, lv: {}, sync: { updatedAt: 100, revision: 1 } },
    fetch: async (_, options = {}) => {
      if (options.method === 'POST') { posted.push(JSON.parse(options.body)); return { ok: true, json: async () => ({ saved: true }) }; }
      return { ok: true, json: async () => ({ found: true, state: { schemaVersion: 1, partida_finalizada: false,
        updatedAt: 5000, revision: 3, adventure: { n: 3, done: { 1: 2, 2: 3 }, resetAt: 0 } } }) };
    }
  });
  await settle();
  assert.equal(h.proc.S.n, 12); assert.equal(h.proc.S.done[1], 3); assert.equal(h.proc.S.done[2], 3); assert.equal(h.proc.S.done[11], 0);
  assert.equal(posted[0].state.adventure.n, 12); assert.ok(posted[0].state.updatedAt > 5000);
});

test('mismo número de nivel y misma fecha producen exactamente la misma góndola en dos contextos', { timeout: 30000 }, async () => {
  const a = harness(), b = harness();
  try {
    await Promise.all([a.proc.replay(74), b.proc.replay(74)]);
    assert.equal(JSON.stringify(a.starts[0].level), JSON.stringify(b.starts[0].level));
    assert.equal(a.starts[0].level.generatorVersion, 3);
    const [dayA, dayB] = await Promise.all([a.proc.makeFija('2026-12-16'), b.proc.makeFija('2026-12-16')]);
    assert.equal(JSON.stringify(dayA), JSON.stringify(dayB)); assert.equal(dayA.ver, 'v3');
    assert.equal(a.solverOnMain + b.solverOnMain, 0);
  } finally { a.close(); b.close(); }
});
