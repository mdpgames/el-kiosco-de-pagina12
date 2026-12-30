/* Estado local por cuenta y cola de guardado. El servidor conserva schemaVersion: 1.
   Las claves sin dueño de versiones anteriores siguen siendo locales: nunca se importan a una cuenta. */
const STATE = (() => {
  const memory = new Map(), memoryOnly = new Set();
  const writer = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  const key = base => APP.app && APP.userId ? base + ':user:' + encodeURIComponent(APP.userId) : base;
  const hasFallback = () => typeof localStorage.persistentItem === 'function';
  const persistent = k => hasFallback() ? localStorage.persistentItem(k) : localStorage.getItem(k);
  function load(k) {
    if (!memoryOnly.has(k)) try {
      const value = localStorage.getItem(k);
      if (value === null) memory.delete(k); else memory.set(k, value);
      const storage = value === null ? 'missing' : !hasFallback() || persistent(k) === value ? 'local' : 'memory';
      return { value, storage };
    } catch (e) {}
    return { value: memory.get(k) ?? null, storage: memory.has(k) ? 'memory' : 'missing' };
  }
  const read = k => load(k).value, storage = k => load(k).storage;
  function write(k, value) {
    const text = String(value);
    memory.set(k, text);
    if (!TEST) try {
      localStorage.setItem(k, text);
      if (!hasFallback() || persistent(k) === text) { memoryOnly.delete(k); return 'local'; }
    } catch (e) {}
    memoryOnly.add(k);
    return 'memory';
  }
  function remove(k) {
    memory.delete(k);
    if (!TEST) try {
      localStorage.removeItem(k);
      if (!hasFallback() || persistent(k) === null) { memoryOnly.delete(k); return; }
    } catch (e) {}
    memoryOnly.add(k);
  }
  const parse = text => { try { return JSON.parse(text); } catch (e) { return null; } };
  const json = (k, fallback = null) => parse(read(k)) ?? fallback;
  const compare = (a, b) => (+a?.updatedAt || 0) - (+b?.updatedAt || 0) || (+a?.revision || 0) - (+b?.revision || 0) ||
    (String(a?.changeId || '') === String(b?.changeId || '') ? 0 : String(a?.changeId || '') > String(b?.changeId || '') ? 1 : -1);
  function mark(value) {
    value.updatedAt = Math.max(Date.now(), (+value.updatedAt || 0) + 1);
    value.revision = Math.max(0, +value.revision || 0) + 1;
    value.changeId = writer + ':' + value.revision;
    return value;
  }
  function shuffle(items, random) {
    const result = items.slice();
    for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]; }
    return result;
  }
  // Arranca detenida hasta reconciliar GET con lo local. Un POST solo borra la captura que confirmó.
  function queue({ storageKey, date, enabled = APP.app && !TEST, validate }) {
    const WAIT = [2000, 5000, 10000, 20000, 30000];
    const ackKey = storageKey + ':confirmado', repairKey = storageKey + ':reparar', rejectedKey = storageKey + ':rechazado';
    const permanent = new Set(['too-large', 'invalid', 'denied']), listeners = new Set();
    let active = false, busy = false, exiting = false, timer = 0, retry = null;
    let fingerprintText = null, fingerprintValue = '';

    const online = () => typeof navigator === 'undefined' || navigator.onLine !== false;
    const object = value => value && typeof value === 'object' && !Array.isArray(value);
    const unstamped = ({ updatedAt, revision, changeId, ...payload }) => payload;
    function inspect(text) {
      const value = parse(text);
      if (!object(value)) return null;
      try { return !validate || validate(value) === true ? value : null; } catch (e) { return null; }
    }
    function fingerprint(text) {
      if (text === fingerprintText) return fingerprintValue;
      const payload = unstamped(parse(text));
      if (object(payload.dia)) payload.dia = unstamped(payload.dia);
      const content = JSON.stringify(payload);
      let a = 2166136261, b = 0x9e3779b9;
      for (let i = 0; i < content.length; i++) {
        const c = content.charCodeAt(i);
        a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 2246822519);
      }
      fingerprintText = text;
      return fingerprintValue = (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36);
    }
    function newest(k) {
      const text = read(k);
      // Un fallo de cuota puede permitir leer una captura posterior escrita por otra pestaña.
      if (text && !TEST && memoryOnly.has(k)) try {
        const stored = persistent(k);
        if (compare(inspect(stored), inspect(text)) > 0) return stored;
      } catch (e) {}
      return text;
    }
    const pendingText = () => newest(storageKey);
    const rejected = text => {
      const entry = json(rejectedKey);
      return entry && permanent.has(entry.reason) && entry.capture === fingerprint(text) ? entry.reason : null;
    };
    function stopRetry() { clearTimeout(timer); timer = 0; retry = null; }
    function clearRejection(text) { if (rejected(text)) remove(rejectedKey); }
    function discard(text) {
      if (pendingText() === text) remove(storageKey);
      if (read(repairKey) === text) remove(repairKey);
      clearRejection(text);
      if (retry?.text === text) stopRetry();
    }
    function status(state) {
      if (!enabled) return { status: 'disabled', reason: null };
      const waiting = pendingText(), confirmed = newest(ackKey);
      const target = state === undefined ? waiting ?? confirmed : JSON.stringify(state);
      if (target === confirmed && inspect(confirmed) && (waiting !== target || read(repairKey) !== target))
        return { status: 'confirmed', reason: null };
      if (!target || waiting !== target || !inspect(waiting)) return { status: 'idle', reason: null };
      const reason = rejected(target);
      if (reason) return { status: 'rejected', reason };
      return { status: 'pending', reason: !online() ? 'offline' : retry?.text === target ? retry.reason : null };
    }
    function notify() {
      if (!listeners.size) return;
      const current = status();
      for (const listener of listeners) try { listener(current); } catch (e) {}
    }
    function subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }

    const initial = pendingText();
    if (initial !== null && !inspect(initial)) remove(storageKey);
    function save(state, defer = false) {
      if (!enabled) return;
      const text = JSON.stringify(state), acknowledged = newest(ackKey), waiting = pendingText();
      const capture = inspect(text), confirmed = inspect(acknowledged), stored = inspect(waiting);
      if (!capture || (confirmed && (text === acknowledged || (+capture.updatedAt && compare(capture, confirmed) <= 0)))) return;
      if (waiting !== text && !(stored && +stored.updatedAt && compare(stored, capture) > 0)) {
        stopRetry(); write(storageKey, text); notify();
      }
      if (active && !defer) void flush();
    }
    function problem(response, data) {
      if (response.ok && data?.saved === true) return null;
      if (response.status === 413) return 'too-large';
      if (data?.kind === 'invalid' || [400, 415, 422].includes(response.status)) return 'invalid';
      if ([401, 403].includes(response.status)) return 'denied';
      if (response.status === 429) return 'rate-limited';
      if (response.status === 408 || response.status === 504) return 'timeout';
      if (['auth', 'network', 'config', 'format'].includes(data?.kind)) return data.kind;
      return response.ok ? 'format' : 'server';
    }
    function repair(text) { write(repairKey, text); write(storageKey, text); }
    function accept(sent, state) {
      const acknowledged = newest(ackKey), confirmed = inspect(acknowledged);
      if (!confirmed || compare(state, confirmed) >= 0) {
        write(ackKey, sent); discard(sent);
      } else {
        // Un POST anterior puede terminar después de uno más nuevo, incluso de otra pestaña.
        const waiting = inspect(pendingText());
        if (!waiting || compare(waiting, confirmed) <= 0) repair(acknowledged);
      }
      notify();
      if (!busy) void flush();
    }
    function fail(sent, reason, keepalive) {
      if (pendingText() !== sent) { if (!busy) void flush(); return; }
      if (permanent.has(reason)) {
        write(rejectedKey, JSON.stringify({ capture: fingerprint(sent), reason }));
        stopRetry(); notify(); return;
      }
      // El navegador también puede impedir keepalive por su cuota de salida. La cola y el
      // reintento de la solicitud normal siguen siendo responsables de la captura.
      if (keepalive || rejected(sent)) return;
      const count = retry?.text === sent ? retry.count + 1 : 1;
      retry = { text: sent, count, reason };
      if (online() && count <= WAIT.length)
        timer = setTimeout(() => { timer = 0; void flush(); }, WAIT[count - 1]);
      notify();
    }
    async function flush(keepalive = false) {
      if (!enabled || !active || (keepalive ? exiting : busy)) return;
      const sent = pendingText(), state = inspect(sent);
      if (!state) return;
      const confirmed = inspect(newest(ackKey));
      if (confirmed && +state.updatedAt && compare(state, confirmed) <= 0 && read(repairKey) !== sent) { discard(sent); notify(); return; }
      if (retry && retry.text !== sent) stopRetry();
      if (!online() || rejected(sent) || timer || retry?.count > WAIT.length) return;
      if (keepalive) exiting = true; else busy = true;
      let reason;
      try {
        const options = { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ date, userId: APP.userId, state }) };
        if (keepalive) options.keepalive = true;
        else options.signal = AbortSignal.timeout(15000);
        const response = await fetch('api/game-state', options);
        const data = await response.json().catch(() => null);
        reason = problem(response, data);
      } catch (e) { reason = e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'timeout' : 'network'; }
      if (keepalive) exiting = false; else busy = false;
      if (reason) fail(sent, reason, keepalive); else accept(sent, state);
    }
    function adopt(state) {
      if (!enabled) return;
      const text = JSON.stringify(state), adopted = inspect(text);
      if (!adopted) return;
      const acknowledged = newest(ackKey), confirmed = inspect(acknowledged), waiting = pendingText(), capture = inspect(waiting);
      if (!confirmed || compare(adopted, confirmed) >= 0) {
        write(ackKey, text);
        if (capture && compare(capture, adopted) <= 0) discard(waiting);
      } else if (!capture || compare(capture, confirmed) <= 0) repair(acknowledged);
      notify();
    }
    function resume() { active = true; void flush(); }
    function exit() { void flush(true); }
    if (enabled) {
      addEventListener('online', () => { stopRetry(); notify(); if (active) void flush(); });
      addEventListener('offline', () => { clearTimeout(timer); timer = 0; notify(); });
      addEventListener('pagehide', exit);
      addEventListener('storage', event => { if (!event.key || [storageKey, ackKey, repairKey, rejectedKey].includes(event.key)) notify(); });
      document.addEventListener('visibilitychange', () => { if (document.hidden) exit(); else if (active) void flush(); });
    }
    return { save, adopt, resume, flush, exit, status, subscribe, get pending() { return inspect(pendingText()); } };
  }
  return { key, read, write, remove, storage, json, mark, compare, shuffle, queue };
})();
