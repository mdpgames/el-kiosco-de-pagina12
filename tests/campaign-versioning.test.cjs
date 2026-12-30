'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const { Worker: Thread } = require('node:worker_threads');
const KE = require('../src/engine.js');
const read = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');
const copy = value => JSON.parse(JSON.stringify(value));
const settle = async () => { for (let n = 0; n < 30; n++) await Promise.resolve(); };
function slice(text, from, to) { const a = text.indexOf(from), b = text.indexOf(to, a); assert.ok(a >= 0 && b > a, from); return text.slice(a, b); }
function level(n, marker = 'guardado', overrides = {}) {
  return { n, cols: 2, rows: 2, av: 6, par: 1, seconds: 40, baseSeconds: 40, campaignVersion: 12, rulesVersion: 'time-v1', generatorVersion: 3, marker,
    shelves: [{ f: ['mate', 'mate', null], b: [], k: 0 }, { f: ['mate', null, null], b: [], k: 0 },
      { f: [null, null, null], b: [], k: 0 }, { f: [null, null, null], b: [], k: 0 }], ...overrides };
}
function puzzle(value) {
  return JSON.stringify(Object.fromEntries(['cols', 'rows', 'par', 'seconds', 'baseSeconds', 'shelves', 'wrap', 'belt'].filter(k => k in value).map(k => [k, value[k]])));
}

function harness({ saved, day, outbox, app = false, remote, actualWorker = false, deferredWorker = false, catalog = { 14: level(14, 'catálogo') }, activeCatalog = 1, editions = {}, clock = Date } = {}) {
  const date = day?.fecha || '2026-12-16';
  const key = app ? 'kiosco-proc:user:persona' : 'kiosco-proc', dayKey = app ? 'kiosco-dia:user:persona:date:' + date : 'kiosco-dia';
  const storage = new Map(), elements = new Map(), blobs = new Map(), timers = new Map(), workers = [], replies = [], starts = [], posts = [], catalogCalls = [];
  if (saved !== undefined) storage.set(key, JSON.stringify(saved)); if (day) storage.set(dayKey, JSON.stringify(day));
  if (outbox) storage.set(app ? 'kiosco-proc-pendiente:user:persona' : 'kiosco-proc-pendiente', JSON.stringify(outbox));
  let serial = 0, workerCalls = 0, modalHTML = '', context;
  const element = id => {
    if (!elements.has(id)) elements.set(id, { textContent: '', classList: { contains: () => false, add() {}, remove() {} } });
    return elements.get(id);
  };
  element('#engsrc').textContent = read('engine.js'); element('#gensrc').textContent = read('generator.js');
  class Worker {
    constructor(url) {
      workers.push(this);
      if (actualWorker) {
        const code = 'const {parentPort}=require("node:worker_threads");let onmessage;const postMessage=x=>parentPort.postMessage(x);' +
          '(function(module){' + blobs.get(url).parts.join('') + '})(undefined);parentPort.on("message",x=>onmessage({data:x}));';
        this.thread = new Thread(code, { eval: true });
        this.thread.on('message', data => this.onmessage?.({ data }));
        this.thread.on('error', error => this.onerror?.({ message: error.message, preventDefault() {} }));
      }
    }
    postMessage(message) {
      workerCalls++;
      if (this.thread) this.thread.postMessage(message);
      else {
        const reply = () => {
        const q = message.q, sh = Array.from({ length: q.cols * q.rows + (q.belt || 0) }, (_, i) => ({
          f: i === 0 ? ['mate', 'mate', null] : i === 1 ? ['mate', null, null] : [null, null, null], b: [], k: 0
        }));
        this.onmessage({ data: { id: message.id, r: { sh, par: 1, wrap: [] } } });
        };
        if (deferredWorker) replies.push(reply); else queueMicrotask(reply);
      }
    }
    terminate() { this.terminated = true; if (this.thread) void this.thread.terminate(); }
  }
  const campaign = require('../src/campaign.js');
  context = vm.createContext({
    PROC: null, CAMPAIGN: campaign, TEST: null, G: null, P: { vistas: {} }, Date: clock, Math, JSON, Set, Map, console,
    APP: { app, userId: app ? 'persona' : null, fecha: date, hoy: () => date },
    P12: { prueba: false, asociado: true, enviar() {}, resultado() {} },
    localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) },
    document: { addEventListener() {} }, addEventListener() {}, matchMedia: () => ({ matches: false }), navigator: { hardwareConcurrency: 4 }, innerWidth: 390, innerHeight: 844,
    setTimeout: (fn, ms) => { timers.set(++serial, { fn, ms }); return serial; }, clearTimeout: id => timers.delete(id), setInterval: () => 0,
    URLSearchParams, AbortSignal, Blob: class { constructor(parts) { this.parts = parts; } }, Worker,
    URL: { createObjectURL(blob) { const id = 'blob:' + ++serial; blobs.set(id, blob); return id; }, revokeObjectURL: id => blobs.delete(id) },
    $: element, modal: html => { modalHTML = html; }, avLibre: () => true,
    VIDAS: { hay: () => true, sinVidas() {} }, SND: { play() {} }, LOG() {},
    fetch: async (_url, options = {}) => {
      if (options.method === 'POST') { posts.push(JSON.parse(options.body)); return { ok: true, json: async () => ({ saved: true }) }; }
      return { ok: true, json: async () => remote ? { found: true, state: copy(remote) } : { found: false } };
    },
    startLevel(n, quiet, L, mode) { starts.push({ n, quiet, level: L, mode }); context.G = { n, L, mode, used: 0, hints: 3, sh: [] }; }
  });
  vm.runInContext(read('tutorial-content.js') + '\n' + read('levels.js'), context);
  const setup = read('setup.js');
  vm.runInContext(slice(setup, 'const NAMES =', 'const COLORS =') + slice(setup, 'const TIPS =', '/* ---------- progreso ---------- */'), context);
  vm.runInContext(read('state.js') + '\nglobalThis.STATE=STATE;', context);
  vm.runInContext(read('journey.js'), context);
  vm.runInContext(read('adventure.js') + '\nglobalThis.PROC=PROC;', context);
  return {
    c: context, proc: context.PROC, storage, key, starts, posts, catalogCalls, get workerCalls() { return workerCalls; }, get modal() { return modalHTML; },
    get terminatedWorkers() { return workers.filter(worker => worker.terminated).length; },
    releaseWorkers() { while (replies.length) replies.shift()(); },
    daily() { vm.runInContext(read('daily-save.js') + '\n' + read('daily.js') + '\nglobalThis.DIA=DIA;', context); return context.DIA; },
    close() { context.PROC.cancelGeneration(); }
  };
}

test('al cambiar de edición descarta posiciones con tope de acciones y mantiene el avance y las estrellas', async () => {
  const old = level(14, 'previo', {campaignVersion:4, seconds:undefined, moves:12, rulesVersion:'av-stars-v2'});
  const h=harness({saved:{n:14,cur:old,done:{1:3,13:0},lv:{1:{...old,n:1}},levelVersions:{1:4,14:4}}});
  try {
    await h.proc.play(true);await h.proc.replay(1);
    assert.equal(h.proc.S.n,14);assert.equal(h.proc.S.done[1],3);assert.equal(h.proc.S.done[13],0);
    assert.equal(h.starts.length,2);assert.equal(h.workerCalls,0);
    for(const {level:L} of h.starts){
      assert.equal(L.campaignVersion,12);assert.equal(L.rulesVersion,'time-v1');
      assert.ok(L.seconds>0);assert.equal(L.moves,undefined);assert.equal(L.marker,undefined);
    }
  }finally{h.close();}
});

test('las posiciones con reloj conservan tablero y prórroga',async()=>{
  const current=level(14,'local',{seconds:55}), replay=level(7,'guardado');
  const h=harness({saved:{n:14,cur:current,done:{7:2},lv:{7:replay}}});
  try{
    await h.proc.play(true);await h.proc.replay(7);
    assert.deepEqual(copy(h.starts[0].level),current);
    assert.deepEqual(copy(h.starts[1].level),replay);
  }finally{h.close();}
});

test('estado de guardado usa la clave local de Aventura y confirma la captura de la cuenta', async () => {
  const saved = { n: 14, done: {}, lv: {}, levelVersions: {} };
  const local = harness({ saved }), cloud = harness({ saved, app: true });
  const observed = [];
  const unsubscribe = cloud.proc.onSaveStatus(() => observed.push(cloud.proc.saveStatus().status));
  try {
    assert.deepEqual(copy(local.proc.saveStatus()), { local: 'local', status: 'disabled', reason: null });
    await settle();
    assert.deepEqual(copy(cloud.proc.saveStatus()), { local: 'local', status: 'confirmed', reason: null });
    assert.ok(observed.includes('confirmed'));
    unsubscribe(); const count = observed.length;
    cloud.proc.reset(); await settle();
    assert.equal(observed.length, count);
  } finally { unsubscribe(); local.close(); cloud.close(); }
});

test('Aventura abre con guardados locales nulos y contenedores malformados', async () => {
  const malformed = { n: null, cur: null, lv: null, done: null, seen: null, cal: null, recent: null, sync: null,
    levelVersions: null, levelRecords: null, bestAttempts: null, debugGranted: null, extra: null, diaN: null, fails: null };
  for (const saved of [null, [], malformed]) {
    const h = harness({ saved, catalog: { 1: level(1, 'primer nivel', { cal: true }) } });
    try {
      assert.equal(h.proc.journey().current, 1);
      await h.proc.play(true); h.proc.done(true, 0);
      assert.equal(h.starts[0].n, 1); assert.equal(h.proc.S.done[1], 0);
      assert.equal(h.proc.S.extra, 0); assert.equal(h.proc.S.cal.length, 1);
      assert.deepEqual(copy(h.proc.S.seen), {}); assert.ok(Number.isSafeInteger(h.proc.S.sync.updatedAt));
    } finally { h.close(); }
  }
});

test('conserva victorias, niveles y aprendizaje sanos de una copia local parcialmente dañada', async () => {
  const original = level(1, 'conservar posición', { campaignVersion: 12 });
  const bad = level(2, 'rotativa corrupta', { belt: 1 });
  const h = harness({ saved: { n: 'incorrecto', done: { 1: 0, 2: 2, 3: null, '04': 3, wrong: 2 }, lv: { 1: original, 2: bad },
    cur: level(3, 'envoltorio inválido', { wrap: ['incorrecto'] }), cal: [.5, null, .7, 2], recent: [3, null, 8, -1],
    seen: { mate: 3, radio: null, diario: -1, otro: 10 }, extra: '9', fails: -1, diaN: 2, D: 'mal', effP: 0,
    sync: { updatedAt: 'mucho', revision: 8, changeId: null, schemaVersion: 99 }, resetAt: 'incorrecto', custom: 'marcador heredado' } });
  try {
    const local = copy(h.proc.S);
    assert.equal(local.n, 3); assert.equal(local.cur, null);
    assert.deepEqual(local.done, { 1: 0, 2: 2 }); assert.deepEqual(local.lv, { 1: original });
    assert.deepEqual(local.cal, [.5, .7]); assert.deepEqual(local.recent, [3, 8]); assert.deepEqual(local.seen, { mate: 3 });
    assert.deepEqual(local.sync, { revision: 8 });
    assert.equal(local.extra, 0); assert.equal(local.fails, 0); assert.equal(local.diaN, 2); assert.equal(local.resetAt, 0);
    assert.equal(local.custom, 'marcador heredado');
    await h.proc.play(true); await h.proc.replay(1);
    assert.equal(h.starts[0].n, 3); assert.equal(h.starts[1].level.marker, original.marker);
  } finally { h.close(); }
});

test('conserva una góndola vieja y normaliza metadatos inseguros sin alterar su composición', async () => {
  const current = level(14, 'vieja local', { title: '<etiqueta>', tip: null, campaignVersion: 12 });
  delete current.shelves[1].k;
  const h = harness({ saved: { n: null, cur: current, done: { 1: 3 }, lv: {} } });
  try {
    await h.proc.play(true);
    const { level: played, n } = h.starts[0];
    assert.equal(n, 14); assert.equal(played.marker, current.marker); assert.equal(played.title, undefined); assert.equal(played.tip, null);
    assert.equal(played.shelves[1].k, 0); assert.deepEqual(copy(played.shelves[1].f), current.shelves[1].f);
    assert.equal(h.workerCalls, 0);
  } finally { h.close(); }
});

test('admite progreso local heredado de cuando había 300 niveles', async () => {
  const h = harness({ saved: { n: 301, done: { 1: 1, 80: 0, 300: 3 }, lv: {}, cur: level(300) } });
  try {
    assert.equal(h.proc.S.n, 81); assert.equal(h.proc.S.cur, null);
    assert.deepEqual(copy(h.proc.S.done), { 1: 1, 80: 0 }); assert.equal(h.proc.journey().won, 2);
  } finally { h.close(); }
});

const settledProgress = { n: 14, done: { 13: 0 }, levelVersions: { 14: 12 }, levelRecords: { '13@0': 0 },
  bestAttempts: {}, debugGranted: { 13: false }, resetAt: 0 };
const remoteCapture = adventure => ({ schemaVersion: 1, partida_finalizada: false, updatedAt: 900, revision: 2, adventure });
const corruptCaptures = () => [
  { ...remoteCapture({ n: 1, done: {}, resetAt: 200 }), schemaVersion: null },
  { ...remoteCapture({ n: 1, done: {}, resetAt: 200 }), schemaVersion: 2 },
  ...[0, null, '14', 1.5, 82].map(n => remoteCapture({ n, done: {}, resetAt: 200 })),
  ...[null, [], { 1: 4 }, { '02': 2 }].map(done => remoteCapture({ n: 1, done, resetAt: 200 })),
  ...[null, -1, '200', 1.5, Number.MAX_SAFE_INTEGER].map(resetAt => remoteCapture({ n: 1, done: {}, resetAt }))
];

test('GET remoto inválido ignora toda la captura sin tocar copia local ni disparar un POST', async () => {
  for (const remote of corruptCaptures()) {
    const saved = { ...settledProgress, cur: level(14, 'actual sano', { campaignVersion: 12 }), lv: {} };
    const h = harness({ app: true, saved, remote });
    try {
      await settle();
      assert.equal(h.proc.S.n, 14); assert.equal(h.proc.S.done[13], 0); assert.equal(h.proc.S.cur.marker, 'actual sano');
      assert.deepEqual(JSON.parse(h.storage.get(h.key)), saved); assert.equal(h.posts.length, 0);
    } finally { h.close(); }
  }
});

test('una captura inválida en la cola no se restaura ni sale por la red', async () => {
  for (const outbox of corruptCaptures()) {
    const saved = { ...settledProgress, cur: level(14, 'actual sano', { campaignVersion: 12 }), lv: {} };
    const h = harness({ app: true, saved, outbox, remote: remoteCapture(settledProgress) });
    try {
      await settle();
      assert.equal(h.proc.S.n, 14); assert.equal(h.proc.S.done[13], 0); assert.equal(h.proc.S.cur.marker, 'actual sano');
      assert.equal(h.storage.has('kiosco-proc-pendiente:user:persona'), false); assert.equal(h.posts.length, 0);
    } finally { h.close(); }
  }
});

test('carga remota anterior sin resetAt ni descriptores mantiene la victoria con cero estrellas', async () => {
  const h = harness({ app: true, remote: remoteCapture({ n: 2, done: { 1: 0 } }) });
  try {
    await settle();
    assert.equal(h.proc.S.n, 2); assert.equal(h.proc.S.done[1], 0); assert.equal(h.proc.S.resetAt, 0);
    assert.equal(h.proc.S.levelVersions[1], undefined);
  } finally { h.close(); }
});

test('el aviso de 25 minutos sólo informa el tiempo de juego', () => {
  let now = 1000;
  class Clock extends Date { static now() { return now; } }
  const h = harness({ clock: Clock });
  try {
    assert.equal(h.proc.breakNote(), '');
    now += 25 * 60000;
    assert.equal(h.proc.breakNote(), '<p>Llevás 25 minutos jugando.</p>');
    assert.equal(h.proc.breakNote(), '');
  } finally { h.close(); }
});

test('reintentos por tiempo sobre el mismo nivel, sin cambiar las metas ni acumular sin límite',async()=>{
  const h=harness({saved:{n:14,cur:level(14),done:{}}});
  try{
    for(let i=0;i<8;i++){
      await h.proc.play(true);
      h.c.G.resultHandled='time';
      h.proc.done(false); await settle();
      assert.equal(h.proc.S.cur.baseSeconds,40);
      assert.equal(h.proc.S.cur.seconds,40+Math.min(2,Math.floor((i+1)/2))*5);
    }
  }finally{h.close();}
});
test('salir a propósito no da tiempo adicional',async()=>{
  const h=harness({saved:{n:14,cur:level(14),done:{}}});
  try{
    for(let i=0;i<3;i++){await h.proc.play(true);h.c.G.resultHandled='quit';h.proc.done(false);await settle();}
    assert.equal(h.proc.S.cur.seconds,40);
  }finally{h.close();}
});

test('avanzar por GET archiva el tablero local anterior antes de cambiar el actual', async () => {
  const old = level(14, 'no reemplazar', { seconds: 48, baseSeconds: 40 });
  const h = harness({ app: true, saved: { n: 14, cur: old, done: {}, lv: {} },
    remote: { schemaVersion: 1, partida_finalizada: false, updatedAt: 1000, adventure: { n: 25, done: { 14: 2, 24: 0 }, resetAt: 0 } } });
  try { await settle(); assert.equal(h.proc.S.n, 25); assert.equal(h.proc.S.cur, null); assert.equal(puzzle(h.proc.S.lv[14]), puzzle(old)); }
  finally { h.close(); }
});

test('cola pendiente y cliente remoto anterior no pierden pins explícitos de catálogo', async () => {
  const h = harness({ app: true, saved: { n: 1, done: {}, lv: {} },
    outbox: { schemaVersion: 1, partida_finalizada: false, updatedAt: 900, revision: 2,
      adventure: { n: 15, done: { 14: 0 }, levelVersions: { 14: 12 }, levelRecords: { '14@12': 0 }, resetAt: 0 } },
    remote: { schemaVersion: 1, partida_finalizada: false, updatedAt: 100,
      adventure: { n: 15, done: { 14: 0 }, resetAt: 0 } } });
  try {
    await settle(); assert.equal(h.proc.S.levelVersions[14],12); assert.equal(h.proc.S.levelRecords['14@12'], 0);
    assert.ok(h.posts.some(post => post.state.adventure.levelVersions[14] === 12));
  } finally { h.close(); }
});

test('un borrado remoto más nuevo elimina también tableros y descriptores de la época anterior', async () => {
  const h = harness({ app: true, saved: { n: 20, resetAt: 100, cur: level(20), lv: { 14: level(14) },
    done: { 14: 3 }, levelVersions: { 14: 0, 20: 0 }, levelRecords: { '14@0': 3 } },
    remote: { schemaVersion: 1, partida_finalizada: false, updatedAt: 1200,
      adventure: { n: 1, done: {}, resetAt: 200, levelVersions: {}, levelRecords: {} } } });
  try {
    await settle(); assert.equal(h.proc.S.n, 1); assert.equal(h.proc.S.resetAt, 200); assert.equal(h.proc.S.cur, null);
    for (const key of ['lv', 'done', 'levelVersions', 'levelRecords']) assert.equal(JSON.stringify(h.proc.S[key]), '{}', key);
    const stored = JSON.parse(h.storage.get(h.key));
    assert.equal(stored.resetAt, 200); assert.deepEqual(stored.levelVersions, {}); assert.deepEqual(stored.levelRecords, {});
  } finally { h.close(); }
});

test('un resultado tardío anterior al borrado no revive progreso ni modifica el modelo', async () => {
  const h = harness({ saved: { n: 14, cur: level(14), done: {}, lv: {} } });
  try {
    await h.proc.play(true); h.proc.begin(); h.proc.reset();
    const fresh = JSON.stringify(h.proc.S);
    h.proc.done(true, 3); h.proc.done(false, 0); h.proc.learnDia(true, 3, false);
    assert.equal(JSON.stringify(h.proc.S), fresh); assert.equal(h.proc.S.n, 1);
    for (const key of ['done', 'lv', 'levelVersions', 'levelRecords']) assert.equal(JSON.stringify(h.proc.S[key]), '{}', key);
    await h.proc.play(true); h.proc.begin(); h.proc.done(true, 2);
    assert.equal(h.proc.S.n, 2); assert.equal(h.proc.S.done[1], 2); assert.equal(h.proc.S.levelRecords['1@12'], 2);
  } finally { h.close(); }
});

test('borrar antes de resolver una preparación del mismo número invalida su época', async () => {
  const h = harness({ saved: { n: 1, done: {}, lv: {}, levelVersions: { 1: 0 } } });
  try {
    const loading = h.proc.play(true); h.proc.reset(); await loading; await settle();
    assert.equal(h.starts.length, 0); assert.equal(h.proc.S.n, 1); assert.equal(h.proc.S.cur, null);
    assert.equal(JSON.stringify(h.proc.S.levelVersions), '{}');
  } finally { h.close(); }
});

test('el intermediario de producción reenvía descriptores extra bajo schemaVersion uno', async () => {
  const runtime = JSON.parse(fs.readFileSync(path.join(__dirname, '../runtime-config.json'), 'utf8'));
  const state = { schemaVersion: 1, partida_finalizada: false, adventure: { n: 15, done: { 14: 0 }, levelVersions: { 14: 12 }, levelRecords: { '14@12': 0 }, resetAt: 0 } };
  let forwarded, body, status;
  const c = vm.createContext({ module: { exports: {} }, Buffer, URL, URLSearchParams, AbortSignal, Date,
    process: { env: { DAILY_PASSWORD_API_JWT_SECRET: 'clave-sólo-para-esta-prueba', P12_API_BASE_URL: 'https://example.invalid/api' } },
    require: name => name === 'node:crypto' ? require('node:crypto') : runtime,
    fetch: async (_url, options) => { forwarded = JSON.parse(options.body); return { status: 200, headers: { get: () => 'application/json' }, json: async () => ({ ...forwarded, savedAt: '2026-12-16T12:00:00Z' }) }; } });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../api/game-state.js'), 'utf8'), c);
  const res = { set statusCode(value) { status = value; }, setHeader() {}, end(text) { body = JSON.parse(text); } };
  await c.module.exports({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ date: '2000-01-01', userId: 'persona', state }) }, res);
  assert.equal(status, 200); assert.equal(body.saved, true); assert.deepEqual(forwarded.state, state);
});


for (const edition of [5,6,7,8]) test('un nivel de la edición '+edition+' se cambia por el actual y conserva el tiempo ganado', async () => {
  const v5=level(47,'anterior',{campaignVersion:edition,av:edition,levelId:'av:v'+edition+':47',baseSeconds:215,seconds:225});
  const h=harness({saved:{n:47,cur:v5,done:{46:2},lv:{},levelVersions:{47:edition}}});
  try {
    await h.proc.play(true);
    const L=h.starts[0].level,active=require('../src/campaign.js').get(47);
    assert.equal(L.campaignVersion,12);assert.equal(L.seed,active.seed);
    assert.equal(L.seconds,active.seconds+10);assert.equal(L.rewardClock.base,active.seconds);
    assert.equal(h.proc.S.done[46],2);
  } finally {h.close();}
});
