const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const response = data => ({ ok: true, json: async () => data });
function harness({ map = new Map(), app = true, user = 'persona/1', fetch = async () => response({ saved: true }), blocked = false } = {}) {
  const events = new Map(), timers = new Map(); let timer = 0;
  const ctx = vm.createContext({
    APP: { app, userId: app ? user : null, fecha: '2026-12-16', hoy: () => '2026-12-16' }, TEST: null,
    localStorage: { getItem: k => { if (blocked) throw Error('blocked'); return map.get(k) ?? null; },
      setItem: (k, v) => { if (blocked) throw Error('blocked'); map.set(k, v); }, removeItem: k => map.delete(k) },
    Date, Math, Map, JSON, encodeURIComponent, URLSearchParams, AbortSignal, console,
    fetch, setTimeout: (fn, ms) => { timers.set(++timer, { fn, ms }); return timer; }, clearTimeout: id => timers.delete(id),
    setInterval: () => 0,
    addEventListener: (name, fn) => { if (!events.has(name)) events.set(name, []); events.get(name).push(fn); },
    document: { hidden: false, addEventListener: (name, fn) => { if (!events.has(name)) events.set(name, []); events.get(name).push(fn); } },
    P12: { prueba: false, asociado: false }, PROC: {}, G: null, HOME: { show() {} }
  });
  vm.runInContext(source('state.js') + '\nglobalThis.STATE = STATE;', ctx);
  return { ctx, state: ctx.STATE, map, events, timers,
    daily() { vm.runInContext(source('daily-save.js') + '\n' + source('daily.js') + '\nglobalThis.DIA = DIA;', ctx); return ctx.DIA; } };
}
const stamped = n => ({ schemaVersion: 1, partida_finalizada: false, updatedAt: n, revision: n, value: n });
const dayKey = (h, date = '2026-12-16') => h.state.key('kiosco-dia') + ':date:' + date;

test('cuentas aisladas, legacy local intacto y almacenamiento bloqueado conserva memoria', () => {
  const map = new Map([['kiosco-proc', '{"n":18}']]);
  const a = harness({ map }), b = harness({ map, user: 'segunda' }), local = harness({ map, app: false });
  assert.equal(a.state.key('kiosco-proc'), 'kiosco-proc:user:persona%2F1');
  assert.equal(a.state.read(a.state.key('kiosco-proc')), null);
  assert.equal(b.state.read(b.state.key('kiosco-proc')), null);
  assert.equal(local.state.read(local.state.key('kiosco-proc')), '{"n":18}');
  const locked = harness({ blocked: true });
  locked.state.write('clave', 'partida'); assert.equal(locked.state.read('clave'), 'partida');
  locked.state.remove('clave'); assert.equal(locked.state.read('clave'), null);
});

test('cola pendiente sobrevive recarga y se reintenta tras un fallo', async () => {
  const map = new Map(); let attempts = 0;
  const first = harness({ map, fetch: async () => { attempts++; throw Error('offline'); } });
  const q = first.state.queue({ storageKey: 'cola', date: '2026-12-16' });
  q.save(stamped(1)); assert.equal(attempts, 0); assert.ok(map.has('cola'));
  q.resume(); await settle(); assert.equal(attempts, 1); assert.ok(map.has('cola'));
  const restored = harness({ map }); const next = restored.state.queue({ storageKey: 'cola', date: '2026-12-16' });
  assert.equal(next.pending.value, 1); next.resume(); await settle();
  assert.equal(next.pending, null); assert.equal(map.has('cola'), false); assert.ok(map.has('cola:confirmado'));
});

test('ACK de captura anterior no borra una nueva mientras hay un POST en curso', async () => {
  const requests = [], h = harness({ fetch: (_, options) => new Promise(resolve => requests.push({ options, resolve })) });
  const q = h.state.queue({ storageKey: 'cola', date: '2026-12-16' });
  q.save(stamped(1)); q.resume(); q.save(stamped(2));
  assert.equal(requests.length, 1);
  requests[0].resolve(response({ saved: true })); await settle();
  assert.equal(q.pending.value, 2); assert.equal(requests.length, 2);
  assert.equal(JSON.parse(requests[1].options.body).state.value, 2);
  requests[1].resolve(response({ saved: true })); await settle(); assert.equal(q.pending, null);
});

test('salir manda keepalive aunque el mismo estado ya esté viajando por POST', async () => {
  const requests = [], h = harness({ fetch: (_, options) => new Promise(resolve => requests.push({ options, resolve })) });
  const q = h.state.queue({ storageKey: 'cola', date: '2026-12-16' });
  q.save(stamped(1)); q.resume(); h.events.get('pagehide')[0]();
  assert.equal(requests.length, 2); assert.equal(requests[1].options.keepalive, true);
  assert.equal(JSON.parse(requests[1].options.body).state.value, 1);
  requests.forEach(request => request.resolve(response({ saved: true }))); await settle();
});

test('pestaña vieja no reenvía su captura después de que otra confirmó una nueva', async () => {
  const map = new Map(), oldRequests = [];
  const old = harness({ map, fetch: async (_, options) => { oldRequests.push(options); return response({ saved: true }); } });
  const a = old.state.queue({ storageKey: 'cola', date: '2026-12-16' }); a.save(stamped(1));
  const recent = harness({ map }), b = recent.state.queue({ storageKey: 'cola', date: '2026-12-16' });
  b.save(stamped(2)); b.resume(); await settle();
  a.resume(); a.save(stamped(1)); old.events.get('online')[0](); await settle();
  assert.equal(oldRequests.length, 0); assert.equal(map.has('cola'), false);
});

test('ACK de otra pestaña respeta el pendiente más nuevo y transmite esa captura', async () => {
  const map = new Map(), requests = [];
  const old = harness({ map, fetch: (_, options) => new Promise(resolve => requests.push({ options, resolve })) });
  const a = old.state.queue({ storageKey: 'cola', date: '2026-12-16' }); a.save(stamped(1)); a.resume();
  const recent = harness({ map }), b = recent.state.queue({ storageKey: 'cola', date: '2026-12-16' }); b.save(stamped(2));
  requests[0].resolve(response({ saved: true })); await settle();
  assert.equal(JSON.parse(map.get('cola')).value, 2);
  assert.equal(JSON.parse(requests[1].options.body).state.value, 2);
  requests[1].resolve(response({ saved: true })); await settle();
});

test('ACK viejo posterior a keepalive nuevo vuelve a enviar lo último confirmado', async () => {
  const requests = [], h = harness({ fetch: (_, options) => new Promise(resolve => requests.push({ options, resolve })) });
  const q = h.state.queue({ storageKey: 'cola', date: '2026-12-16' });
  q.save(stamped(1)); q.resume(); q.save(stamped(2)); q.exit();
  requests[1].resolve(response({ saved: true })); await settle();
  requests[0].resolve(response({ saved: true })); await settle();
  assert.equal(requests.length, 3); assert.equal(JSON.parse(requests[2].options.body).state.value, 2);
  requests[2].resolve(response({ saved: true })); await settle(); assert.equal(q.pending, null);
});

function dailyState(used, updatedAt = 0, fecha = '2026-12-16') {
  const shelves = [
    { f: ['mate', 'mate', null], b: [], k: 0 }, { f: ['mate', null, null], b: [], k: 0 }
  ];
  const L = { fecha, cols: 2, rows: 1, par: 1, seconds: 60, ver:'v3', generatorVersion:3, rulesVersion:'daily-time-v1', shelves };
  let id = 0;
  const sh = shelves.map(({ f, ...rest }) => ({ ...rest, f: f.map(t => t ? { id: id++, t, w: false } : null) }));
  return { fecha, updatedAt, revision: used, jugadas: [{ estado: 'jugando' }],
    enCurso: { k: 0, L, snap: { sh, used, elapsedMs: used*1000, score: 0, m: 0, g: 0 }, hints: 2 } };
}
test('diario conserva movimientos offline más nuevos que el remoto y mantiene schema/contrato', async () => {
  const map = new Map(), posted = []; const local = dailyState(8, 200), remote = dailyState(3, 100);
  const h = harness({ map, fetch: async (_, options = {}) => {
    if (options.method === 'POST') { posted.push(JSON.parse(options.body)); return response({ saved: true }); }
    return response({ found: true, savedAt: '2026-12-16T10:00:00Z', state: { schemaVersion: 1, dia: remote } });
  } });
  map.set(h.state.key('kiosco-dia'), JSON.stringify(local));
  const daily = h.daily(); await daily.cargar(); await settle();
  assert.equal(h.state.json(dayKey(h)).enCurso.snap.used, 8);
  assert.equal(posted[0].state.schemaVersion, 1); assert.equal(posted[0].state.dia.enCurso.snap.used, 8);
  assert.equal(posted[0].state.result, null); assert.equal(posted[0].userId, 'persona/1');
});

test('borrar progreso durante GET no revive una partida remota anterior', async () => {
  const map = new Map(); let resolveGet;
  const h = harness({ map, fetch: (_, options = {}) => options.method === 'POST'
    ? Promise.resolve(response({ saved: true })) : new Promise(resolve => { resolveGet = resolve; }) });
  map.set(h.state.key('kiosco-dia'), JSON.stringify(dailyState(4, 100)));
  const daily = h.daily(), loading = daily.cargar(); daily.reset();
  resolveGet(response({ found: true, state: { schemaVersion: 1, dia: dailyState(6, 200) } }));
  await loading; await settle();
  assert.equal(h.state.json(dayKey(h)).jugadas.length, 0);
});

test('diario migra solo claves antiguas que ya identifican la misma cuenta', () => {
  const map = new Map([['kiosco-dia', JSON.stringify(dailyState(12))],
    ['kiosco-dia:persona/1', JSON.stringify(dailyState(4))]]);
  const h = harness({ map }); h.daily();
  assert.equal(h.state.json(dayKey(h)).enCurso.snap.used, 4);
  assert.equal(JSON.parse(map.get('kiosco-dia')).enCurso.snap.used, 12);
  const other = harness({ map, user: 'otra' }); other.daily();
  assert.equal(other.state.json(dayKey(other)), null);
});

test('un userId con prefijo user: no importa el namespace moderno de otra cuenta', () => {
  const map = new Map([['kiosco-dia:user:foo', JSON.stringify(dailyState(9))], ['kiosco-record:user:foo', '{"siempre":{"puntos":900}}']]);
  const h = harness({ map, user: 'user:foo' }); const daily = h.daily();
  assert.equal(h.state.json(dayKey(h)), null); assert.equal(daily.records().siempre.puntos, 0);
});

test('archivo e hoy guardan partidas distintas por fecha dentro de una misma cuenta', () => {
  const map = new Map(), h = harness({ map });
  map.set(dayKey(h), JSON.stringify(dailyState(8, 200)));
  map.set(dayKey(h, '2026-12-15'), JSON.stringify(dailyState(3, 100, '2026-12-15')));
  h.ctx.APP.fecha = '2026-12-15'; h.daily();
  assert.equal(h.state.json(dayKey(h)).enCurso.snap.used, 8);
  assert.equal(h.state.json(dayKey(h, '2026-12-15')).enCurso.snap.used, 3);
});

test('diario recupera la cola persistida antes del GET y conserva la partida iniciada', async () => {
  const map = new Map(), h = harness({ map });
  map.set(dayKey(h), JSON.stringify(dailyState(3, 100)));
  map.set(h.state.key('kiosco-dia-pendiente') + ':2026-12-16', JSON.stringify({ ...stamped(200), dia: dailyState(8, 200) }));
  const daily = h.daily(); let started;
  h.ctx.startLevel = (n, quiet, level, mode) => { started = { n, quiet, level, mode }; h.ctx.G = {}; };
  h.ctx.PROC.makeFija = () => { throw Error('must retain started board'); };
  await daily.play();
  assert.equal(h.ctx.G.used, 8); assert.equal(started.quiet, true); assert.equal(started.level.fecha, '2026-12-16');
});

test('navegar fuera de una carga diaria impide que su resultado tardío abra otra partida', async () => {
  const h = harness(); let resolveGeneration, starts = 0;
  h.ctx.PROC.generationLoading = () => {};
  h.ctx.PROC.makeFija = () => new Promise(resolve => { resolveGeneration = resolve; });
  h.ctx.startLevel = () => { starts++; };
  const daily = h.daily(), pending = daily.play(); daily.cancelPending();
  resolveGeneration({ fecha: '2026-12-16' }); await pending;
  assert.equal(starts, 0);
});
