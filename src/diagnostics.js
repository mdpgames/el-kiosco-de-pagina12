/* Diagnósticos de sólo datos. El entorno de prueba nace aislado en setup antes de leer progreso.
   Un JSON importado se verifica con KE; nunca se evalúa ni se aplica a una cuenta o partida. */
const DIAG = (() => {
  const SCHEMA = 'kiosco-diagnostic', VERSION = 3, MAX_TEXT = 1024 * 1024, MAX_ACTIONS = 2000, MAX_HISTORY = 128, MAX_HINTS = 128;
  const MODES = ['av', 'dia', 'test', 'tut'], REASONS = ['time', 'stuck', 'quit'];
  const BELT_MODES = ['none', 'manual', 'automatic'];
  const HINT_REASONS = ['shown', 'budget', 'no-route', 'invalid-route', 'not-ready', 'not-visible', 'belt-timeout',
    'worker-unavailable', 'worker-error', 'worker-timeout', 'cancelled', 'stale', 'presentation'];
  let owner = null, trace = null, imported = null;
  const copy = value => JSON.parse(JSON.stringify(value));
  const integer = (n, min = 0, max = 1e9) => Number.isSafeInteger(n) && n >= min && n <= max;
  const active = () => typeof DEBUG_SCOPE !== 'undefined' && DEBUG_SCOPE.active === true;
  const current = () => typeof G !== 'undefined' ? G : null;
  function fingerprint(value) {
    const stable = v => Array.isArray(v) ? '[' + v.map(stable).join(',') + ']' : v && typeof v === 'object'
      ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}' : JSON.stringify(v);
    const text = typeof value === 'string' ? value : stable(value);
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16).padStart(8, '0');
  }
  function engineFingerprint() {
    return fingerprint(Object.keys(KE).filter(k => typeof KE[k] === 'function').sort().map(k => k + ':' + KE[k].toString()).join('\n'));
  }
  function state(g, board = g) {
    return { m: board.m || 0, g: board.g || 0, goal: null, cols: g.L.cols, rows: g.L.rows,
      sh: board.sh.map(x => ({ f: x.f.map(it => it ? it.t : null), b: x.b.map(row => row.map(it => it ? it.t : null)), k: x.k || 0 })) };
  }
  function counters(g) {
    return { used: g.used || 0, seconds: g.L.seconds || 0, elapsedMs: g.elapsedMs || 0, score: g.score || 0, pen: g.pen || 0, hints: g.hints || 0, undos: g.undos || 0 };
  }
  function metadata(g) {
    const L = g.L, info = typeof PROC !== 'undefined' && PROC && PROC.versionInfo ? PROC.versionInfo() : {};
    const number = n => integer(n) ? n : null;
    const text = t => typeof t === 'string' && t.length <= 128 ? t : null;
    return { levelId: text(L.levelId), seed: Number.isSafeInteger(L.seed) ? L.seed : null,
      campaignVersion: number(L.campaignVersion), generatorVersion: number(L.generatorVersion ?? info.generatorVersion),
      rulesVersion: text(L.rulesVersion || info.rulesVersion), dailyVersion: text(L.ver || info.dailyVersion),
      adventureVersion: number(L.av), fixedVersion: number(L.fijo), par: L.par || 0, pts: L.pts || 100,
      mechs: (Array.isArray(L.mechs) ? L.mechs : []).filter(m => typeof m === 'string' && m.length <= 32).slice(0, 12) };
  }
  function beltMode(g = current()) {
    if (!(g?.nb || g?.L?.belt)) return 'none';
    return typeof BELT !== 'undefined' && BELT?.manual?.() ? 'manual' : 'automatic';
  }
  function baseline(g) {
    const wrapped = [];
    g.sh.forEach((s, i) => [s.f, ...s.b].forEach((row, layer) => row.forEach((it, slot) => { if (it && it.w) wrapped.push([i, layer, slot]); })));
    const history = (g.hist || []).slice(-MAX_HISTORY).filter(entry => Array.isArray(entry.sh) && integer(entry.used))
      .map(entry => ({ state: state(g, entry), used: entry.used }));
    return { state: state(g), counters: counters(g), wrapped, history };
  }
  function begin(g = current(), resumed = false) {
    if (!g || !g.L || !g.sh || !MODES.includes(g.mode)) { owner = null; trace = null; return false; }
    owner = g;
    trace = { schema: SCHEMA, schemaVersion: VERSION, createdAt: new Date().toISOString(), sandbox: active(),
      engine: { ruleSet: 'kiosco-ke-1', fingerprint: engineFingerprint() },
      context: { mode: g.mode, n: g.n, date: /^\d{4}-\d{2}-\d{2}$/.test(g.L.fecha || '') ? g.L.fecha : null, resumed: resumed === true,
        build: typeof document !== 'undefined' ? document.querySelector?.('meta[name="application-version"]')?.content || null : null },
      level: metadata(g), baseline: baseline(g), actions: [], hints: [], truncated: false, synthetic: false };
    return true;
  }
  function prepare() {
    const g = current();
    if (!g) return null;
    if (owner !== g || !trace) begin(g);
    // startLevel puede ser seguido por restauración de una partida del día. La primera acción fija su base exacta.
    if (trace && !trace.actions.length) trace.baseline = baseline(g);
    return trace;
  }
  function append(action, synthetic = false) {
    const t = prepare(); if (!t) return false;
    if (t.actions.length >= MAX_ACTIONS) { t.truncated = true; return false; }
    t.actions.push(action); if (synthetic) t.synthetic = true;
    return true;
  }
  function event(name, data = {}) {
    if (!current()) return;
    if (name === 'mover') append({ type: 'move', move: [data.a, data.sa, data.b, data.sb] });
    else if (name === 'deshacer') append({ type: 'undo' });
    else if (name === 'pista' && coordinates(data.mv)) append({ type: 'hint', move: data.mv.slice() });
    else if (name === 'gana') append({ type: 'result', outcome: 'win' });
    else if (name === 'pierde' || name === 'abandona') append({ type: 'result', outcome: REASONS.includes(data.motivo) ? data.motivo : name === 'abandona' ? 'quit' : 'time' });
  }
  const coordinates = move => Array.isArray(move) && move.length === 4 && move.every((n, i) => integer(n, 0, i % 2 ? 2 : 63));
  function hint(g, { budget, repeat, reason, move, belt }) {
    if (!g || current() !== g || !integer(budget) || !HINT_REASONS.includes(reason)) return;
    const t = prepare(); if (!t) return;
    if (t.hints.length >= MAX_HINTS) t.hints.shift();
    t.hints.push({ action: t.actions.length, budget, repeat: !!repeat, reason, move: coordinates(move) ? move.slice() : null,
      belt: BELT_MODES.includes(belt) ? belt : beltMode(g) });
  }
  function lastHint() { return owner === current() && trace?.hints.length ? copy(trace.hints.at(-1)) : null; }
  function record(type, data = {}) {
    if (!active()) return false;
    if (type === 'force-win' && integer(data.stars, 0, 3)) return append({ type, stars: data.stars }, true);
    if (type === 'force-loss' && REASONS.includes(data.reason)) return append({ type, reason: data.reason }, true);
    if (type === 'adjust' && ['seconds', 'hints', 'undos', 'score'].includes(data.field) && integer(data.value)) return append({ type, field: data.field, value: data.value }, true);
    return false;
  }
  function data() {
    const t = prepare(), g = current();
    if (!t || !g) return null;
    return copy({ ...t, final: { state: state(g), counters: counters(g), result: g.resultHandled || null,
      won: !!g.won, busy: !!(g.lock && g.lock.size), hash: fingerprint(state(g)) } });
  }
  function object(value, keys, label) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)
      throw new Error(label + ': objeto inválido');
    if (Object.keys(value).some(k => !keys.includes(k))) throw new Error(label + ': campo desconocido');
    return value;
  }
  function checkedState(value) {
    object(value, ['m', 'g', 'goal', 'cols', 'rows', 'sh'], 'Estado');
    if (!integer(value.m, 0, 100000) || !integer(value.g, 0, 100000) || !integer(value.cols, 1, 8) || !integer(value.rows, 1, 8) ||
      !Array.isArray(value.sh) || value.sh.length < value.cols * value.rows || value.sh.length > 64) throw new Error('Dimensiones de estado inválidas');
    const products = new Set([...Object.keys(NAMES), KE.BOX, KE.WILD]);
    const row = r => { if (!Array.isArray(r) || r.length !== 3 || r.some(t => t !== null && !products.has(t))) throw new Error('Producto o fila inválido'); };
    value.sh.forEach(s => {
      object(s, ['f', 'b', 'k'], 'Estante'); row(s.f);
      if (!Array.isArray(s.b) || s.b.length > 16 || !integer(s.k, 0, 100000)) throw new Error('Capas o persiana inválidas');
      s.b.forEach(row);
    });
    if (value.goal !== null) throw new Error('Este diagnóstico usa pedidos, que ya no existen');
    return value;
  }
  function checkedCounters(c) {
    object(c, ['used', 'seconds', 'elapsedMs', 'score', 'pen', 'hints', 'undos'], 'Contadores');
    if (['used', 'seconds', 'elapsedMs', 'score', 'pen', 'hints', 'undos'].some(k => !integer(c[k])) || c.seconds > 3600 || c.elapsedMs > c.seconds*1000) throw new Error('Contador inválido');
  }
  function validate(input) {
    if (typeof input === 'string' && input.length > MAX_TEXT) throw new Error('El diagnóstico supera 1 MB');
    const d = typeof input === 'string' ? JSON.parse(input) : JSON.parse(JSON.stringify(input));
    object(d, ['schema', 'schemaVersion', 'createdAt', 'sandbox', 'engine', 'context', 'level', 'baseline', 'actions', 'hints', 'truncated', 'synthetic', 'final'], 'Diagnóstico');
    if (d.schema !== SCHEMA || d.schemaVersion !== VERSION || typeof d.createdAt !== 'string' || d.createdAt.length > 40 || !Number.isFinite(Date.parse(d.createdAt)) ||
      typeof d.sandbox !== 'boolean' || typeof d.synthetic !== 'boolean' || typeof d.truncated !== 'boolean') throw new Error('Versión o cabecera inválida');
    object(d.engine, ['ruleSet', 'fingerprint'], 'Motor');
    if (d.engine.ruleSet !== 'kiosco-ke-1' || !/^[0-9a-f]{8}$/.test(d.engine.fingerprint)) throw new Error('Motor inválido');
    object(d.context, ['mode', 'n', 'date', 'resumed', 'build'], 'Contexto');
    if (!MODES.includes(d.context.mode) || !integer(d.context.n, d.context.mode === 'tut' ? 0 : 1, 1000) || d.context.date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(d.context.date) ||
      d.context.resumed !== undefined && typeof d.context.resumed !== 'boolean' ||
      d.context.build != null && (typeof d.context.build !== 'string' || !/^[0-9A-Za-z.+-]{1,40}$/.test(d.context.build))) throw new Error('Contexto inválido');
    object(d.level, ['levelId', 'seed', 'campaignVersion', 'generatorVersion', 'rulesVersion', 'dailyVersion', 'adventureVersion', 'fixedVersion', 'par', 'pts', 'mechs'], 'Nivel');
    for (const k of ['levelId', 'rulesVersion', 'dailyVersion']) if (d.level[k] !== null && (typeof d.level[k] !== 'string' || d.level[k].length > 128)) throw new Error('Identificador inválido');
    for (const k of ['campaignVersion', 'generatorVersion', 'adventureVersion', 'fixedVersion']) if (d.level[k] !== null && !integer(d.level[k])) throw new Error('Versión de nivel inválida');
    if (d.level.seed !== null && !Number.isSafeInteger(d.level.seed) || !integer(d.level.par) || !integer(d.level.pts, 1, 100000) || !Array.isArray(d.level.mechs) || d.level.mechs.length > 12 || d.level.mechs.some(m => typeof m !== 'string' || m.length > 32)) throw new Error('Datos de nivel inválidos');
    object(d.baseline, ['state', 'counters', 'wrapped', 'history'], 'Base'); checkedState(d.baseline.state); checkedCounters(d.baseline.counters);
    if (!Array.isArray(d.baseline.wrapped) || d.baseline.wrapped.length > 3264) throw new Error('Envueltos inválidos');
    d.baseline.wrapped.forEach(p => {
      if (!Array.isArray(p) || p.length !== 3 || !integer(p[0], 0, d.baseline.state.sh.length - 1) || !integer(p[1], 0, d.baseline.state.sh[p[0]].b.length) || !integer(p[2], 0, 2)) throw new Error('Posición envuelta inválida');
      const s = d.baseline.state.sh[p[0]], row = p[1] ? s.b[p[1] - 1] : s.f;
      if (row[p[2]] === null) throw new Error('Envuelto sin producto');
    });
    if (d.baseline.history !== undefined || d.schemaVersion === VERSION) {
      const history = d.baseline.history, origin = d.baseline.state;
      if (!Array.isArray(history) || history.length > MAX_HISTORY || history.length > d.baseline.counters.used) throw new Error('Historial de base inválido');
      history.forEach((entry, i) => {
        object(entry, ['state', 'used'], 'Historial de base'); checkedState(entry.state);
        const s = entry.state;
        if (!integer(entry.used, 0, d.baseline.counters.used - 1) || i && entry.used <= history[i - 1].used ||
          s.cols !== origin.cols || s.rows !== origin.rows || s.sh.length !== origin.sh.length ||
          s.sh.some((x, k) => x.k !== origin.sh[k].k)) throw new Error('Historial de base inválido');
      });
    }
    if (!Array.isArray(d.actions) || d.actions.length > MAX_ACTIONS) throw new Error('Demasiadas acciones');
    d.actions.forEach(a => {
      if (!a || typeof a !== 'object' || Array.isArray(a)) throw new Error('Acción inválida');
      if (a.type === 'move') { object(a, ['type', 'move'], 'Movimiento'); if (!coordinates(a.move)) throw new Error('Movimiento inválido'); }
      else if (a.type === 'undo') object(a, ['type'], 'Acción');
      else if (a.type === 'hint') { object(a, ['type', 'move'], 'Pista'); if (a.move !== undefined && !coordinates(a.move)) throw new Error('Pista inválida'); }
      else if (a.type === 'force-win') { object(a, ['type', 'stars'], 'Victoria de prueba'); if (!integer(a.stars, 0, 3)) throw new Error('Estrellas inválidas'); }
      else if (a.type === 'force-loss') { object(a, ['type', 'reason'], 'Derrota de prueba'); if (!REASONS.includes(a.reason)) throw new Error('Motivo inválido'); }
      else if (a.type === 'adjust') { object(a, ['type', 'field', 'value'], 'Ajuste'); if (!['seconds', 'hints', 'undos', 'score'].includes(a.field) || !integer(a.value, 0, 1000000000) || a.field === 'seconds' && !a.value) throw new Error('Ajuste inválido'); }
      else if (a.type === 'result') { object(a, ['type', 'outcome'], 'Resultado'); if (!['win', ...REASONS].includes(a.outcome)) throw new Error('Resultado inválido'); }
      else throw new Error('Acción desconocida');
    });
    if (d.hints !== undefined || d.schemaVersion === VERSION) {
      if (!Array.isArray(d.hints) || d.hints.length > MAX_HINTS) throw new Error('Demasiadas consultas de pista');
      d.hints.forEach(entry => {
        object(entry, ['action', 'budget', 'repeat', 'reason', 'move', 'belt'], 'Consulta de pista');
        if (!integer(entry.action, 0, d.actions.length) || !integer(entry.budget) || typeof entry.repeat !== 'boolean' || !HINT_REASONS.includes(entry.reason) ||
          !BELT_MODES.includes(entry.belt) || entry.move !== null && !coordinates(entry.move) || entry.reason === 'shown' && entry.move === null) throw new Error('Consulta de pista inválida');
      });
    }
    object(d.final, ['state', 'counters', 'result', 'won', 'busy', 'hash'], 'Final'); checkedState(d.final.state); checkedCounters(d.final.counters);
    if (d.final.result !== null && !['win', ...REASONS].includes(d.final.result) || typeof d.final.won !== 'boolean' || typeof d.final.busy !== 'boolean' || !/^[0-9a-f]{8}$/.test(d.final.hash)) throw new Error('Final inválido');
    if (JSON.stringify(d).length > MAX_TEXT) throw new Error('El diagnóstico supera 1 MB');
    return d;
  }
  function legal(s, [a, sa, b, sb]) {
    const x = s.sh[a], y = s.sh[b];
    return a !== b && !!x && !!y && x.k <= s.m && y.k <= s.m && x.f[sa] !== null && x.f[sa] !== KE.BOX && x.f[sa] !== KE.WILD && y.f[sb] === null;
  }
  function verify(input) {
    const errors = [], notes = []; let d;
    try { d = validate(input); } catch (error) { return { ok: false, solution: false, synthetic: false, errors: [error.message], notes }; }
    const result = { ok: false, solution: false, synthetic: d.synthetic || d.actions.some(a => a.type.startsWith('force-') || a.type === 'adjust'), errors, notes };
    if (d.engine.fingerprint !== engineFingerprint()) errors.push('El motor de este diagnóstico difiere del motor actual');
    if (d.truncated) errors.push('La secuencia fue truncada');
    if (d.final.busy) errors.push('El tablero todavía estaba resolviendo una venta');
    let s = KE.clone(d.baseline.state), used = d.baseline.counters.used, seconds = d.baseline.counters.seconds;
    const history = (d.baseline.history || []).slice(); let forced = null, recordedResult = null;
    for (let i = 0; !errors.length && i < d.actions.length; i++) {
      const a = d.actions[i];
      if (a.type === 'move') {
        if (recordedResult || forced) { errors.push(`Acción ${i + 1}: movimiento después del resultado`); break; }
        if (!legal(s, a.move)) { errors.push(`Acción ${i + 1}: movimiento ilegal`); break; }
        history.push({ state: KE.clone(s), used }); KE.move(s, ...a.move); used++;
      } else if (a.type === 'undo') {
        const previous = history.pop(); if (!previous) { errors.push(`Acción ${i + 1}: deshacer fuera de la base grabada`); break; }
        s = previous.state;
      }
      else if (a.type === 'adjust' && a.field === 'seconds') seconds = a.value;
      else if (a.type === 'force-win') forced = 'win';
      else if (a.type === 'force-loss') forced = a.reason;
      else if (a.type === 'result') recordedResult = a.outcome;
    }
    if (fingerprint(s) !== fingerprint(d.final.state) || d.final.hash !== fingerprint(d.final.state)) errors.push('El replay del motor no coincide con el tablero exportado');
    if (used !== d.final.counters.used || seconds !== d.final.counters.seconds) errors.push('Las acciones o la duración no coinciden con el diagnóstico');
    if (d.final.won && !forced && !KE.solved(s)) errors.push('El resultado declara victoria pero el objetivo no está completo');
    if (d.final.result === 'stuck' && !forced && !KE.stuck(s)) errors.push('El resultado declara bloqueo pero quedan movimientos válidos');
    if (d.final.result === 'time' && !forced && d.final.counters.elapsedMs < seconds*1000) errors.push('El resultado declara fin de tiempo antes del límite');
    if (forced && d.final.result && forced !== d.final.result) errors.push('El resultado forzado no coincide con el observado');
    if (recordedResult && d.final.result && recordedResult !== d.final.result) errors.push('El resultado grabado no coincide con el observado');
    if (d.final.won !== (d.final.result === 'win')) errors.push('Las marcas del resultado son inconsistentes');
    if (result.synthetic) notes.push('Prueba sintética: no acredita una solución natural ni premios');
    if (d.baseline.counters.used) notes.push('La secuencia empieza desde una partida ya empezada');
    if (d.baseline.history?.length) notes.push('Los estados anteriores a la grabación se toman del guardado para reproducir Deshacer');
    notes.push('Se verifican reglas del tablero y movimientos; puntos, ayudas, envolturas y tiempos visuales son datos observados');
    result.ok = !errors.length;
    result.solution = result.ok && !result.synthetic && d.final.won && KE.solved(s) && d.final.counters.elapsedMs <= seconds*1000 && d.baseline.counters.used === 0;
    result.steps = d.actions.filter(a => a.type === 'move').length;
    result.used = used; result.remaining = seconds - Math.floor(d.final.counters.elapsedMs/1000); result.hash = fingerprint(s);
    return result;
  }
  function importJSON(text) {
    if (typeof text !== 'string') throw new Error('El diagnóstico debe ser texto JSON');
    const parsed = validate(text), verification = verify(parsed);
    imported = { data: parsed, verification }; return copy(imported);
  }
  function download() {
    const capture = data(); if (!capture) return { ok: false, errors: ['No hay partida para exportar'] };
    const verification = verify(capture), payload = JSON.stringify(capture, null, 2);
    const blob = new Blob([payload], { type: 'application/json' }), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = `kiosco-diagnostico-${capture.context.mode}-${capture.context.n}.json`;
    a.hidden = true; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    return verification;
  }
  return { get active() { return active(); }, get imported() { return imported ? copy(imported) : null; },
    ensureSandbox() { if (active()) return true; if (typeof DEBUG_SCOPE !== 'undefined' && DEBUG_SCOPE.enter) DEBUG_SCOPE.enter(); return false; },
    exitSandbox() { if (typeof DEBUG_SCOPE !== 'undefined' && DEBUG_SCOPE.exit) DEBUG_SCOPE.exit(); },
    begin, event, record, data, verify, importJSON, download, fingerprint, hint, lastHint, beltMode, maxText: MAX_TEXT };
})();
