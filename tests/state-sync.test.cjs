const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/state.js'), 'utf8');
const date = '2026-12-16', userId = 'usuario-ficticio';
const stamped = (n, points = n) => ({ schemaVersion: 1, partida_finalizada: true, fecha: date,
  updatedAt: n, revision: n, changeId: `captura:${n}`, dia: { fecha: date, updatedAt: n, revision: n, changeId: `captura:${n}` },
  result: { medal: 'bronze', score: points, points, moves: 1 } });
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const response = (status, json) => ({ status, ok: status >= 200 && status <= 299, json: async () => json });

function harness({ map = new Map(), app = true, testing = false, facade = false, fetch, online = true } = {}) {
  const events = new Map(), timers = new Map(), requests = [], adapter = new Map();
  const access = { read: true, write: true };
  let timer = 0;
  const addEventListener = (name, fn) => {
    if (!events.has(name)) events.set(name, []);
    events.get(name).push(fn);
  };
  const ctx = vm.createContext({ APP: { app, userId }, TEST: testing, AbortSignal,
    navigator: { onLine: online }, addEventListener, document: { hidden: false, addEventListener },
    localStorage: {
      getItem(k) { if (access.read) return map.get(k) ?? (facade ? adapter.get(k) ?? null : null); if (facade) return adapter.get(k) ?? null; throw Error('blocked'); },
      setItem(k, v) { if (facade) adapter.set(k, v); if (access.write) map.set(k, v); else if (!facade) throw Error('quota'); },
      removeItem(k) { adapter.delete(k); if (access.write) map.delete(k); else if (!facade) throw Error('quota'); },
      ...(facade ? { persistentItem: k => access.read ? map.get(k) ?? null : undefined } : {})
    },
    setTimeout: (fn, ms) => { timers.set(++timer, { fn, ms }); return timer; },
    clearTimeout: k => timers.delete(k),
    fetch(url, options) {
      requests.push({ url, options, body: JSON.parse(options.body) });
      return fetch ? fetch(url, options) : Promise.resolve(response(200, { saved: true }));
    }
  });
  const STATE = vm.runInContext(source + '\nSTATE;', ctx);
  function next() {
    const [id, { fn, ms }] = timers.entries().next().value;
    timers.delete(id); fn(); return ms;
  }
  const emit = (event, data) => events.get(event)?.forEach(fn => fn(data));
  const queue = options => STATE.queue({ storageKey: 'cola', date, ...options });
  return { STATE, ctx, map, access, requests, timers, next, emit, queue };
}

test('distingue la última escritura real de copias en memoria, incluyendo una fachada de almacenamiento', () => {
  const native = harness();
  assert.equal(native.STATE.storage('k'), 'missing');
  assert.equal(native.STATE.write('k', ''), 'local');
  assert.equal(native.STATE.read('k'), '');
  native.map.delete('k');
  assert.equal(native.STATE.storage('k'), 'missing');
  native.access.read = false;
  assert.equal(native.STATE.read('k'), null, 'la copia ya borrada no reaparece al perder acceso');

  const wrapped = harness({ facade: true });
  assert.equal(wrapped.STATE.write('k', 'persistido'), 'local');
  wrapped.access.write = false;
  assert.equal(wrapped.STATE.write('k', 'sólo memoria'), 'memory');
  assert.equal(wrapped.STATE.storage('k'), 'memory');
  assert.equal(wrapped.STATE.read('k'), 'sólo memoria');
  assert.equal(wrapped.map.get('k'), 'persistido');
  wrapped.access.read = false;
  wrapped.STATE.remove('k');
  wrapped.access.read = true;
  assert.equal(wrapped.STATE.read('k'), null, 'el borrado sin acceso se mantiene durante la sesión');
  const testMode = harness({ testing: true });
  assert.equal(testMode.STATE.write('k', 'sesión de prueba'), 'memory');
  assert.equal(testMode.map.has('k'), false);
});

test('confirma la captura exacta sólo con un ACK válido y conserva el contrato del resultado', async () => {
  let resolve;
  const h = harness({ fetch: () => new Promise(r => { resolve = r; }) }), q = h.queue(), state = stamped(1);
  const notices = [], unsubscribe = q.subscribe(s => notices.push(s.status));
  q.save(state);
  assert.equal(q.status(state).status, 'pending');
  assert.equal(q.status(stamped(1, 9)).status, 'idle', 'una revisión sola no confirma otro resultado');
  q.resume();
  assert.deepEqual(h.requests[0].body, { date, userId, state });
  resolve(response(200, { saved: 'sí' })); await settle();
  assert.equal(q.status(state).status, 'pending');
  assert.equal(q.status(state).reason, 'format');
  h.next(); resolve(response(200, { saved: true })); await settle();
  assert.equal(q.status(state).status, 'confirmed');
  assert.equal(q.pending, null);
  assert.deepEqual(notices, ['pending', 'pending', 'confirmed']);
  unsubscribe(); q.save(stamped(2), true);
  assert.equal(notices.length, 3);
  assert.equal(harness({ app: false }).queue().status().status, 'disabled');
});

for (const [code, reason] of [[413, 'too-large'], [400, 'invalid']]) {
  test(`un rechazo ${code} queda aislado aunque se vuelva a abrir la partida y se renueve su revisión`, async () => {
    const state = stamped(1, 200), otherStamp = stamped(2, 200);
    const h = harness({ fetch: async () => response(code, { kind: 'invalid', error: 'mensaje de cuenta y credenciales ficticias' }) });
    h.STATE.write('partida', JSON.stringify(state));
    const q = h.queue(); q.save(state); q.resume(); await settle();
    assert.equal(q.status(state).status, 'rejected');
    assert.equal(q.status(state).reason, reason);
    assert.equal(h.STATE.json('partida').result.points, 200);
    assert.equal(q.pending.result.points, 200);
    assert.equal(h.timers.size, 0);
    const log = h.map.get('cola:rechazado');
    assert.deepEqual(Object.keys(JSON.parse(log)).sort(), ['capture', 'reason']);
    assert.doesNotMatch(log, /credenciales|usuario-ficticio|captura:1/);

    const reload = harness({ map: h.map }), current = reload.queue();
    assert.equal(current.status(state).status, 'rejected');
    current.resume(); current.save(otherStamp); current.exit(); reload.emit('online'); await settle();
    assert.equal(reload.requests.length, 0, 'cambiar metadatos de revisión no reenvía el contenido rechazado');
    assert.equal(current.status(otherStamp).status, 'rejected');
    const repaired = stamped(3, 210);
    current.save(repaired); await settle();
    assert.equal(reload.requests.length, 1);
    assert.equal(current.status(repaired).status, 'confirmed');
  });
}

test('aplica un máximo de reintentos temporales y vuelve a enviar al recuperar una conexión', async () => {
  let down = true;
  const h = harness({ online: false, fetch: async () => {
    if (down) throw Error('texto sensible de red'); return response(200, { saved: true });
  } }), q = h.queue(), state = stamped(1);
  q.save(state); q.resume();
  assert.equal(q.status().reason, 'offline');
  assert.equal(h.requests.length, 0);
  h.ctx.navigator.onLine = true; h.emit('online'); await settle();
  for (const delay of [2000, 5000, 10000, 20000, 30000]) {
    const requests = h.requests.length; q.save(state); q.resume(); q.exit();
    assert.equal(h.requests.length, requests, 'los eventos no saltan el intervalo fijado');
    assert.equal(h.next(), delay); await settle();
  }
  assert.equal(h.requests.length, 6);
  assert.equal(h.timers.size, 0);
  q.save(state); q.resume(); q.exit(); await settle();
  assert.equal(h.requests.length, 6, 'la persistencia periódica no rearma un reintento agotado');
  assert.equal(q.status().reason, 'network');
  assert.equal(q.pending.result.points, 1);

  h.ctx.navigator.onLine = false; h.emit('offline');
  down = false; h.ctx.navigator.onLine = true; h.emit('online'); await settle();
  assert.equal(h.requests.length, 7);
  assert.equal(q.status(state).status, 'confirmed');
});

test('una captura rechazada tarde no bloquea el intento más nuevo', async () => {
  const resolves = [], h = harness({ fetch: () => new Promise(r => resolves.push(r)) }), q = h.queue();
  q.save(stamped(1)); q.resume(); q.save(stamped(2));
  resolves[0](response(413, { kind: 'invalid' })); await settle();
  assert.equal(h.map.has('cola:rechazado'), false);
  assert.equal(q.pending.result.points, 2);
  assert.equal(h.requests[1].body.state.revision, 2);
  resolves[1](response(200, { saved: true })); await settle();
  assert.equal(q.status(stamped(2)).status, 'confirmed');
});

test('el validador protege lecturas, capturas nuevas y adopciones de la cola', async () => {
  const h = harness(), valid = stamped(1), bad = { ...stamped(9), result: { medal: 'wrong' } };
  const validate = s => {
    if (s.result?.medal === 'wrong') throw Error('estructura rota');
    return s.result?.medal === 'bronze' && s.result.points >= 0;
  };
  h.map.set('cola', JSON.stringify(bad)); h.map.set('partida', JSON.stringify(valid));
  const q = h.queue({ validate }); q.resume();
  assert.equal(q.pending, null);
  assert.equal(h.STATE.json('partida').result.points, 1);
  q.save(bad); q.adopt(bad);
  assert.equal(q.status(bad).status, 'idle');
  assert.equal(h.requests.length, 0);
  assert.equal(h.map.has('cola:confirmado'), false);

  h.map.set('cola', JSON.stringify(bad)); await q.flush();
  assert.equal(h.requests.length, 0, 'una pestaña que comparte almacenamiento tampoco puede enviar un pendiente inválido');
  q.save(valid); await settle();
  assert.equal(h.requests.length, 1);
  assert.equal(q.status(valid).status, 'confirmed');
});
