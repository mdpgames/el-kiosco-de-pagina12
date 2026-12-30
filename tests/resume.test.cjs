'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const C = require('./fixtures/nivel-chico.cjs');
const read = n => fs.readFileSync(path.join(__dirname, '..', 'src', n), 'utf8');
const copy = v => JSON.parse(JSON.stringify(v));
const setup = read('setup.js');
const NAMES = vm.runInNewContext(setup.slice(setup.indexOf('const NAMES ='),setup.indexOf('const ANIM =')) + '\nNAMES;');
function boot({ shared = new Map(), session = new Map(), user = 'persona', app = true, reload = false, resetAt = 0, level = C.get(1), locks = false, procNull = false, deferLocks = false, deferFrames = false } = {}) {
  let clock = 200000, serial = 0, life = 0, lockCalls = 0, renders = 0, endChecks = 0, waits = 0;
  const timers = new Map(), events = new Map(), nodes = new Map(), modals = [], cancelled = [], starts = [], moves = [], claims = [], frames = [];
  const notices = { pardons: 0, noLives: 0, losses: 0, wins: 0, lives: 3 }, storage = map => ({ getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k) });
  class ClockDate extends Date { static now() { return clock; } }
  const proc = { S: { n: 8, resetAt, done: { 3: 2 } }, map() {}, done() { throw Error('El módulo resume no debe otorgar progreso'); } };
  function snapshot(g) { return { sh: copy(g.sh), used: g.used, score: g.score, m: g.m, g: g.g || 0, box: g.box.length }; }
  function game(n = 1, L = level) {
    let id = 0; const wraps = new Set((L.wrap || []).map(p => p.join(':')));
    const mk = (t, i, layer, s) => t === null ? null : { id: id++, t, w: wraps.has([i, layer, s].join(':')) };
    return { n, L: copy(L), mode: 'av', proc: true, sh: L.shelves.map((x, i) => ({ f: x.f.map((t, s) => mk(t, i, 0, s)), b: x.b.map((row, layer) => row.map((t, s) => mk(t, i, layer + 1, s))), k: x.k || 0, belt: !!x.belt })),
      m: 0, g: 0, goal: L.goal || null, used: 0, elapsedMs: 0, score: 0, pen: 0, hints: 3, undos: 3, lock: new Set(), hist: [], box: [], off: 0, over: false, cuenta: false, boardRevision: 0 };
  }
  const ctx = vm.createContext({ APP: { app, userId: app ? user : null }, TEST: null, NAMES,
    localStorage: storage(shared), sessionStorage: storage(session), Date: ClockDate, performance: { now: () => clock, getEntriesByType: () => [{ type: reload ? 'reload' : 'navigate' }] },
    PROC: procNull ? null : proc, G: null, avLibre: () => true,
    navigator: locks ? { locks: { async request(_key, claim) { lockCalls++; return deferLocks ? new Promise(resolve => claims.push({ claim, resolve })) : claim(); } } } : {},
    addEventListener(name, fn) { events.set(name, fn); }, document: { hidden: false, addEventListener(name, fn) { events.set(name, fn); } },
    setInterval(fn, ms) { timers.set(++serial, { fn, ms, repeat: true }); return serial; }, setTimeout(fn, ms) { timers.set(++serial, { fn, ms }); return serial; }, clearTimeout: id => timers.delete(id),
    requestAnimationFrame: fn => { if(deferFrames)frames.push(fn);else queueMicrotask(fn);return 1; },
    async wait() { waits++; clock += 20; if (h.onWait) h.onWait(); if (waits > 30) throw Error('resume-wait-did-not-cancel'); await Promise.resolve(); },
    VIDAS: { hay: () => true, sinVidas() { notices.noLives++; }, enCurso() { if (ctx.G && !ctx.G.vidaId) { ctx.G.vidaId = 'life-' + ++life; ctx.G.vidaTerminada = false; } },
      sinCobro() { notices.pardons++; if (ctx.G) ctx.G.vidaTerminada = true; }, cancelAttempt: id => cancelled.push(id),
      perder() { if (!ctx.G.vidaTerminada) { notices.losses++; notices.lives--; ctx.G.vidaTerminada = true; } return ''; },
      ganar() { notices.wins++; ctx.G.vidaTerminada = true; return ''; }, get n() { return notices.lives; } },
    cancelPendingGeneration() {}, modal(html) { modals.push(html); nodes.clear(); for (const m of html.matchAll(/id="([^"]+)"/g)) nodes.set('#' + m[1], {}); },
    AD:{on:false}, $: id => ['#modal','#game'].includes(id) ? { classList: { add() {}, contains: () => id === '#modal' } } : nodes.get(id), abandona() { throw Error('No debe abandonar al continuar'); },
    startLevel(n, _quiet, L) { starts.push(copy(L)); ctx.G = game(n, L); }, render() { renders++; }, scheduleEnd() { endChecks++; },
    doMove(a, sa, b, sb) {
      const g = ctx.G; if (!g || g.over || !ctx.resume.guard(g) || !ctx.resume.beforeMove(g, [a, sa, b, sb])) return;
      g.hist.push(snapshot(g)); const state = compact(g), before = state.m; ctx.KE.move(state, a, sa, b, sb); applyState(g, state); g.used++; g.score += (state.m - before) * (g.L.pts || 100); moves.push([a, sa, b, sb]);
      if (h.onMove) h.onMove(g);
    } });
  vm.runInContext(read('engine.js') + '\n' + read('state.js') + '\n' + read('clock.js') + '\n' + read('resume.js') + '\nglobalThis.resume=RESUME; globalThis.timer=CLOCK;', ctx);
  function compact(g) { return { m: g.m, g: g.g, goal: g.L.goal || null, cols: g.L.cols, rows: g.L.rows, sh: g.sh.map(x => ({ f: x.f.map(it => it?.t ?? null), b: x.b.map(r => r.map(it => it?.t ?? null)), k: x.k })) }; }
  function applyState(g, state) { let id = 0; const mk = t => t === null ? null : { id: id++, t, w: false }; g.sh = state.sh.map((s, i) => ({ f: s.f.map(mk), b: s.b.map(r => r.map(mk)), k: s.k, belt: !!g.L.shelves[i].belt })); g.m = state.m; g.g = state.g; }
  const h = { ctx, resume: ctx.resume, shared, session, events, modals, notices, cancelled, starts, moves, proc, compact, applyState, snapshot,
    start(L = level) { ctx.G = game(L.n || 1, L); return ctx.G; },
    accept(mv, settle = false) { const g = ctx.G; if (!h.resume.beforeMove(g, mv)) return false; g.hist.push(snapshot(g)); g.used++;
      if (settle) { const s = compact(g), before = s.m; ctx.KE.move(s, ...mv); applyState(g, s); g.score += (s.m - before) * 100; }
      else { const [a, sa, b, sb] = mv; g.sh[b].f[sb] = g.sh[a].f[sa]; g.sh[a].f[sa] = null; g.lock.add(b); }
      return true; },
    runTimeouts() { for (const [id, timer] of [...timers]) if (!timer.repeat) { timers.delete(id); timer.fn(); } },
    releaseLock() { const next=claims.shift();assert.ok(next,'WebLock pendiente');next.resolve(next.claim()); },
    releaseFrames() { frames.splice(0).forEach(fn=>fn()); }, get frames() { return frames.length; },
    tick(ms) { clock += ms; }, heartbeat() { [...timers.values()].find(t=>t.ms===5000).fn(); }, get lockCalls() { return lockCalls; }, get renders() { return renders; }, get endChecks() { return endChecks; }, get waits() { return waits; } };
  return h;
}
const route = C.solution(1).map(m=>m.slice(0,4));

test('interrupción durante resolución conserva dos movimientos aceptados y los reejecuta con KE una sola vez', async () => {
  const first = boot(), g = first.start(); assert.equal(first.accept(route[0]), true); assert.equal(first.accept(route[1]), true);
  assert.equal(first.resume.data().snap.used, 0); assert.equal(first.resume.data().pending.length, 2); assert.equal(g.used, 2);
  assert.equal(first.resume.park(g), true); assert.equal(first.notices.pardons, 1);
  const next = boot({ shared: first.shared, session: first.session, reload: true }); const before = copy(next.proc.S);
  assert.equal(await next.resume.continue(), true); assert.equal(next.ctx.G.used, 2); assert.equal(next.ctx.G.m, 2); assert.equal(next.ctx.KE.solved(next.compact(next.ctx.G)), true);
  assert.equal(next.moves.length, 2); assert.equal(next.resume.data().pending.length, 0); assert.equal(next.resume.data().snap.used, 2); assert.deepEqual(next.proc.S, before);
  assert.equal(next.cancelled.length, 1); assert.ok(next.ctx.G.vidaId); assert.equal(next.endChecks, 1);
});

test('checkpoint pagado más movimiento pendiente conserva coste de pista, ayudas, deshacer e historial', async () => {
  const first = boot(), g = first.start(); g.used = 1; g.hints = 2; g.undos = 2; g.hintOk = true;
  g.paidHint = { mv: route[0], key: 'board-key', revision: 0 };
  assert.equal(first.resume.capture(g), true); assert.equal(first.accept(route[0]), true); first.resume.park(g);
  const next = boot({ shared: first.shared, session: first.session, reload: true }); assert.equal(await next.resume.continue(), true);
  assert.equal(next.ctx.G.used, 2); assert.equal(next.ctx.G.hints, 2); assert.equal(next.ctx.G.undos, 2); assert.equal(next.ctx.G.hintOk, true);
  assert.equal(next.ctx.G.hist.length, 1); assert.equal(next.ctx.G.hist[0].used, 1); assert.deepEqual(copy(next.ctx.G.paidHint), copy(g.paidHint));
});

test('Deshacer anterior a la recarga se verifica con RESUME, el handler de Deshacer y KE reales', async () => {
  const first = boot(), g = first.start(), original = copy(first.compact(g));
  g.undoOk = true;
  assert.equal(first.accept(route[0], true), true);
  assert.equal(first.resume.capture(g), true);
  assert.equal(first.resume.park(g), true);

  const next = boot({ shared: first.shared, session: first.session, reload: true });
  const { ctx } = next, progress = copy(next.proc.S);
  Object.assign(ctx, { limitado: () => true, ADS: false, AD: { on: false }, els: new Map(),
    FX: { undoBefore() {}, undoAfter() {} }, CAJA: { items() {} }, SND: { play() {} }, clearSel() {}, clearHint() {},
    LOG(name, data) { ctx.diag.event(name, data); } });
  ctx.document.querySelectorAll = () => [];
  const flow = read('flow.js');
  vm.runInContext(read('diagnostics.js') + '\nglobalThis.diag=DIAG;\n' + flow.slice(flow.indexOf('function undo()'), flow.indexOf('/* ---------- pista y tutorial ---------- */')), ctx);
  assert.equal(await next.resume.continue(), true);
  assert.equal(ctx.G.used, 1); assert.equal(ctx.G.hist.length, 1); assert.equal(ctx.G.score, 100);
  ctx.undo();
  const trace = ctx.diag.data(), verification = ctx.diag.verify(trace);
  assert.equal(trace.context.resumed, true);
  assert.deepEqual(copy(trace.actions), [{ type: 'undo' }]);
  assert.deepEqual(copy(trace.baseline.history[0]), { state: original, used: 0 });
  assert.deepEqual(copy(trace.final.state), original);
  assert.equal(ctx.G.used, 1); assert.equal(ctx.G.undos, 2);
  assert.equal(verification.ok, true, JSON.stringify(verification.errors));
  assert.equal(verification.solution, false);
  assert.deepEqual(next.proc.S, progress);
});

test('claves por cuenta: otro usuario y modo local no importan continuación ajena', () => {
  const first = boot(), g = first.start(); first.accept(route[0]);
  assert.ok(first.resume.data()); const other = boot({ shared: first.shared, user: 'otra' }), local = boot({ shared: first.shared, app: false });
  assert.equal(other.resume.data(), null); assert.equal(local.resume.data(), null); assert.notEqual(first.resume.key, other.resume.key); assert.notEqual(first.resume.key, local.resume.key);
  assert.equal(first.resume.keepLife(g.vidaId), true);
});

test('tocar el nivel guardado reanuda directamente con la pista y su costo, sin otro botón ni descuento de vidas', async () => {
  const first=boot(),g=first.start();
  g.used=1;g.hints=2;g.hintOk=true;g.paidHint={mv:route[0],key:JSON.stringify(first.compact(g)),revision:0};
  assert.equal(first.resume.capture(g),true);assert.equal(first.resume.park(g),true);
  const next=boot({shared:first.shared,locks:true});
  assert.equal(next.resume.offer(()=>assert.fail('No se debe abrir un nivel nuevo'),g.n),true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(next.modals.length,0);assert.equal(next.starts.length,1);assert.equal(next.lockCalls,1);
  assert.equal(next.ctx.G.n,g.n);assert.equal(next.ctx.G.used,1);assert.equal(next.ctx.G.hints,2);
  assert.deepEqual(copy(next.ctx.G.paidHint),g.paidHint);assert.equal(next.ctx.G.resumeReplay,false);
  assert.equal(next.notices.losses,0);assert.equal(next.notices.lives,3);
});

test('tocar otro nivel protege la partida guardada hasta elegir entre Continuar y Volver', async () => {
  const first=boot(),g=first.start();first.accept(route[0],true);first.resume.capture(g);first.resume.park(g);
  const next=boot({shared:first.shared,session:first.session,reload:true}),before=next.shared.get(next.resume.key);
  let navigated=0;
  assert.equal(next.resume.offer(()=>navigated++,g.n+1),true);
  const html=next.modals.at(-1);
  assert.equal((html.match(/<button\b/g)||[]).length,2);
  assert.match(html,/data-a="close">Volver<\/button>/);
  assert.match(html,/id="avResumeContinue">Continuar<\/button>/);
  assert.doesNotMatch(html,/avResumeRestart|Abandonar|empezar de nuevo|−1 vida|Comprobar/);
  assert.equal(next.shared.get(next.resume.key),before);
  assert.equal(next.starts.length,0);assert.equal(next.notices.losses,0);assert.equal(next.notices.lives,3);assert.equal(navigated,0);
  assert.equal(await next.ctx.$('#avResumeContinue').onclick(),true);
  assert.equal(next.starts.length,1);assert.equal(next.ctx.G.used,1);assert.equal(next.notices.losses,0);assert.equal(next.notices.lives,3);
  assert.equal(navigated,0,'continuar no abandona ni empieza otro nivel');
});

test('oferta de otra pestaña conserva Comprobar y Volver sin ofrecer reinicio ni tomar el intento activo', async () => {
  const first=boot(),g=first.start();first.accept(route[0],true);first.resume.capture(g);
  const next=boot({shared:first.shared,locks:true}),before=next.shared.get(next.resume.key);
  assert.equal(next.resume.offer(()=>{},g.n),true);
  let html=next.modals.at(-1);
  assert.equal((html.match(/<button\b/g)||[]).length,2);
  assert.match(html,/abierta en otra pestaña/);assert.match(html,/id="avResumeAgain">Comprobar<\/button>/);
  assert.doesNotMatch(html,/avResumeContinue|avResumeRestart|Abandonar|empezar de nuevo|−1 vida/);
  next.ctx.$('#avResumeAgain').onclick();
  assert.equal(next.shared.get(next.resume.key),before);assert.equal(next.starts.length,0);assert.equal(next.lockCalls,0);assert.equal(next.notices.losses,0);
  const shown=next.modals.length;
  first.resume.park(g);next.ctx.$('#avResumeAgain').onclick();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(next.modals.length,shown,'Comprobar reanuda sin segunda confirmación');
  assert.equal(next.starts.length,1);assert.equal(next.lockCalls,1);
  assert.equal(next.ctx.G.used,1);assert.equal(next.notices.losses,0);assert.equal(next.notices.lives,3);
});

test('lease activo bloquea la toma en otra pestaña; vencido se reclama con WebLocks y desplaza la anterior', async () => {
  const first = boot(), g = first.start(); first.accept(route[0]);
  const second = boot({ shared: first.shared, locks: true }); assert.equal(await second.resume.continue(), false); assert.equal(second.starts.length, 0); assert.equal(second.lockCalls, 1);
  second.tick(15001); assert.equal(await second.resume.continue(), true); assert.equal(second.starts.length, 1); assert.equal(second.lockCalls, 2);
  first.events.get('storage')({ key: first.resume.key }); assert.equal(g.over, true); assert.equal(first.notices.pardons, 1);
  first.ctx.doMove(...route[1]); assert.equal(first.moves.length, 0); assert.equal(g.used, 1);
});

test('una partida nueva en otra pestaña no sobreescribe un checkpoint ajeno por tener otra resumeId', () => {
  const first = boot(); first.start(); first.accept(route[0]); const saved = first.shared.get(first.resume.key);
  const second = boot({ shared: first.shared }), g = second.start();
  assert.equal(second.resume.beforeMove(g, route[0]), false); assert.equal(second.shared.get(second.resume.key), saved);
  g.over = false; g.used = 1; assert.equal(second.resume.capture(g), false); assert.equal(second.shared.get(second.resume.key), saved);
});

test('un intento antiguo sin reloj permite reiniciar sin perder vidas ni el progreso', async () => {
  const h = boot(), old = { ...C.get(1), moves: 8, baseMoves: 5 };
  delete old.seconds;
  h.shared.set(h.resume.key, JSON.stringify({schema:1,id:'anterior',lifeId:'vieja',resetAt:0,L:old}));
  const next = boot({ shared: h.shared, session: h.session, reload: true }), before = copy(next.proc.S);
  assert.equal(next.resume.keepLife('vieja'), true);
  assert.equal(await next.resume.continue(), false);
  assert.deepEqual(next.cancelled,['vieja']); assert.deepEqual(next.proc.S, before);
  assert.equal(next.resume.offer(()=>{},1),false);
  next.start(); assert.ok(next.accept(route[0])); assert.equal(next.notices.losses,0);
  assert.equal(next.resume.data().schema,2);
});

test('latido y ocultamiento conservan milisegundos durante una venta sin repetir la prórroga',async()=>{
  const h=boot(),g=h.start({...C.get(1),seconds:90,baseSeconds:75});
  g.cont=true;h.accept(route[0]);h.ctx.timer.sync(g);h.tick(5210);h.heartbeat();
  assert.equal(h.resume.data().snap.elapsedMs,5210);assert.equal(h.resume.data().pending.length,1);
  h.tick(401);h.ctx.document.hidden=true;h.events.get('visibilitychange')();h.tick(100000);
  const b=boot({shared:h.shared});b.resume.offer(()=>{});
  assert.match(b.modals.at(-1),/1:25/);assert.doesNotMatch(b.modals.at(-1),/movimiento/i);
  assert.equal(await b.resume.continue(),true);assert.equal(b.ctx.G.elapsedMs,5611);
  assert.equal(b.ctx.G.cont,true);assert.equal(b.ctx.G.L.baseSeconds,75);assert.equal(b.ctx.G.L.seconds,90);
  b.tick(750);b.heartbeat();assert.equal(b.resume.data().snap.elapsedMs,6361);
});

test('un tablero de 5×5 sigue aceptando acciones sin límite de jugadas',()=>{
  const L={...C.get(1),cols:5,rows:5,seconds:120};
  while(L.shelves.length<25)L.shelves.push({f:[null,null,null],b:[],k:0});
  const h=boot(),g=h.start(L);g.used=2000;g.elapsedMs=7234;
  assert.equal(h.resume.capture(g),true);assert.ok(h.accept([0,0,24,2],true));
  assert.equal(h.resume.capture(g),true);assert.equal(h.resume.data().snap.used,2001);
  assert.equal(h.resume.data().snap.elapsedMs,7234);
});

test('pausar libera lease y marcador sin cobrar; continuar abre otro marcador conservando el coste', async () => {
  const first = boot(), g = first.start(); first.accept(route[0], true); const lifeId = g.vidaId;
  assert.equal(first.resume.park(g), true); assert.equal(first.notices.pardons, 1); assert.equal(first.resume.data().owner, ''); assert.equal(first.resume.data().until, 0);
  const next = boot({ shared: first.shared }); await next.resume.continue(); assert.ok(next.cancelled.includes(lifeId)); assert.equal(next.ctx.G.used, 1); assert.equal(next.ctx.G.vidaTerminada, false);
});

test('reset invalida oferta y keepLife también antes de crear PROC, sin resucitar un marcador viejo', () => {
  const first = boot(), g = first.start(); first.accept(route[0]); const lifeId = g.vidaId;
  first.shared.set('kiosco-proc:user:persona', JSON.stringify({ n: 1, resetAt: 100 }));
  const stale = boot({ shared: first.shared, resetAt: 100 }); assert.equal(stale.resume.offer(() => {}), false); assert.equal(stale.resume.keepLife(lifeId), false);
  first.shared.set('kiosco-proc:user:persona', JSON.stringify({ n: 1, resetAt: 200 }));
  const early = boot({ shared: first.shared, procNull: true }); assert.equal(early.resume.keepLife(lifeId), false);
});

test('validación rechaza checkpoint corrupto, pendiente ilegal y contadores que darían devoluciones', () => {
  const h = boot(), g = h.start(); h.accept(route[0], true); h.resume.capture(g); const saved = copy(h.resume.data()); assert.equal(h.resume.valid(saved), true);
  const corruptions = [
    e => e.snap.used = -1, e => e.snap.elapsedMs = e.L.seconds*1000 + 1, e => e.snap.hints = -1, e => e.snap.undos = 101,
    e => e.L.seconds=3601, e => e.L.seconds=0, e=>e.L.baseSeconds=0, e=>e.snap.elapsedMs=0.5, e=>delete e.snap.elapsedMs,
    e => e.snap.sh[0].f[0] = { id: 123, t: 'desconocido', w: false },
    e => { e.snap.sh[1].f[0] = { id: 7, t: 'mate', w: false }; e.snap.sh[1].f[1] = { id: 7, t: 'mate', w: false }; },
    e => e.pending = [[99, 0, 0, 0]], e => e.pending = [[1, 1, 2, 0]], e => e.pending = Array.from({ length: 1001 }, () => route[0]),
    e => e.L.goal = { t: 'desconocido', n: 1 }, e => e.L.wrap = [[99, 0, 0]], e => e.snap.pen = -100, e => e.snap.off = 'NaN',
    e => e.owner = {}, e => e.until = Infinity
  ];
  for (const mutate of corruptions) { const invalid = copy(saved); mutate(invalid); assert.equal(h.resume.valid(invalid), false, mutate.toString()); }
});

test('salir durante replay interrumpe la espera de cuenta/animación y no ejecuta callbacks sobre otra G', async () => {
  const first = boot(), g = first.start(); first.accept(route[0]); first.resume.park(g);
  const next = boot({ shared: first.shared });
  next.onMove = resumed => { resumed.lock.add(0); };
  next.onWait = () => { next.ctx.G = { n: 2, mode: 'av', used: 0, over: false }; };
  const result = await next.resume.continue();
  assert.equal(result, false); assert.equal(next.moves.length, 1); assert.ok(next.waits <= 2); assert.equal(next.renders, 0); assert.equal(next.endChecks, 0); assert.equal(next.ctx.G.n, 2);
});

test('ocultar durante replay pausa sin reclamar otra vez el marcador y conserva la secuencia pendiente', async () => {
  const first = boot(), g = first.start(); first.accept(route[0]); first.resume.park(g);
  const next = boot({ shared: first.shared }); next.onMove = resumed => resumed.lock.add(0);
  next.onWait = () => { next.ctx.document.hidden = true; next.events.get('visibilitychange')(); };
  assert.equal(await next.resume.continue(), false); assert.equal(next.moves.length, 1); assert.ok(next.waits <= 2);
  assert.equal(next.resume.data().owner, ''); assert.equal(next.resume.data().pending.length, 1); assert.equal(next.notices.pardons, 1);
});

test('otra pestaña gana y borra la continuación: la anterior se desplaza y no resucita checkpoint ni movimientos', async () => {
  for (const notification of [true, false]) {
    const first = boot(), oldGame = first.start(); first.accept(route[0]);
    const next = boot({ shared: first.shared, locks: true }); next.tick(15001); assert.equal(await next.resume.continue(), true);
    next.ctx.G.resultHandled = 'win'; next.ctx.G.over = true; next.resume.clear(next.ctx.G);
    assert.equal(first.shared.has(first.resume.key), false); assert.equal(first.resume.owns(oldGame), false);
    if (notification) first.events.get('storage')({ key: first.resume.key, newValue: null });
    else assert.equal(first.resume.guard(oldGame), false, 'La guarda protege aun si se perdió el evento storage');
    assert.equal(oldGame.over, true); assert.equal(first.notices.pardons, 1);
    assert.equal(first.resume.capture(oldGame), false); first.ctx.doMove(...route[1]);
    assert.equal(first.moves.length, 0); assert.equal(first.shared.has(first.resume.key), false);
  }
});

const between = (text, start, end) => text.slice(text.indexOf(start), text.indexOf(end, text.indexOf(start)));
function terminalFunctions(h) {
  const flow = read('flow.js');
  const outcomes = [], profile = [];
  h.ctx.LOG = () => {}; h.ctx.hud = () => {}; h.ctx.ADS = false; h.ctx.compact = () => h.compact(h.ctx.G); h.ctx.starsFor = () => 3;
  h.ctx.PERFIL = { nivel: (...args) => profile.push(args) }; h.proc.done = (...args) => outcomes.push(args);
  h.ctx.FX = { lose: () => 100 }; h.ctx.beginPresentation = () => ({ pause: () => new Promise(() => {}) }); h.ctx.ARTE = { ganar: () => new Promise(() => {}) };
  vm.runInContext(between(flow, 'async function win()', 'function beginPresentation()') + '\n' + between(flow, 'async function perderNivel(', 'function abandona()') + '\n' + between(flow, 'function lose(', 'function ofrecerMas('), h.ctx);
  return { outcomes, profile };
}

test('terminales flow reales no premian ni cobran ocultos o cuando otra pestaña borró su checkpoint', async () => {
  for (const terminal of ['win', 'perderNivel']) for (const hidden of [true, false]) {
    const h = boot(), g = h.start(); h.accept(route[0], true); h.resume.capture(g); const { outcomes, profile } = terminalFunctions(h);
    if (hidden) { h.ctx.document.hidden = true; h.events.get('visibilitychange')(); }
    else h.shared.delete(h.resume.key); // Se perdió el evento storage: la guarda terminal debe proteger igualmente.
    await h.ctx[terminal]('time');
    assert.equal(outcomes.length, 0); assert.equal(profile.length, 0); assert.equal(h.notices.losses, 0); assert.equal(h.notices.wins, 0); assert.equal(g.resultHandled, undefined);
    if (!hidden) assert.equal(g.over, true);
  }
});

test('scheduleEnd y derrota reales: ocultar pausa; visible reabre marcador y cobra una sola vida al terminar', () => {
  const h = boot(), g = h.start(); h.accept(route[0], true); g.elapsedMs = g.L.seconds*1000;
  const { outcomes, profile } = terminalFunctions(h);
  const board = read('board.js'), effects = read('effects.js');
  vm.runInContext(between(board, 'function scheduleEnd()', 'async function resolveShelf(') + '\n' + between(effects, 'function checkEnd()', 'function starsFor()'), h.ctx);
  h.ctx.scheduleEnd(); h.ctx.document.hidden = true; h.events.get('visibilitychange')(); h.runTimeouts();
  assert.equal(h.notices.losses, 0); assert.equal(g.over, false); assert.equal(h.resume.data().owner, ''); assert.equal(g.vidaTerminada, true);
  h.ctx.document.hidden = false; h.events.get('visibilitychange')();
  assert.equal(g.vidaTerminada, false, 'Visible vuelve a abrir un marcador antes del resultado'); h.runTimeouts();
  assert.equal(g.resultHandled, 'time'); assert.equal(h.notices.losses, 1); assert.equal(h.notices.lives, 2); assert.deepEqual(outcomes, [[false]]); assert.deepEqual(profile, [[false]]);
  h.runTimeouts(); assert.equal(h.notices.losses, 1); assert.equal(h.resume.data(), null);
});

test('Diario que termina oculto reprograma resultado al volver mediante backgroundWork real, sin tocar vidas', () => {
  const h = boot(), g = h.start(); g.mode = 'dia'; g.proc = false; g.used = 1; g.elapsedMs = g.L.seconds*1000;
  terminalFunctions(h); const daily = [];
  h.ctx.DIA = { guardar() {}, done: (...args) => { daily.push(args); return 'bronze'; } };
  h.ctx.document.documentElement = { dataset: {} }; h.ctx.performance.now = () => 0; h.ctx.cancelAnimationFrame = () => {};
  const board = read('board.js'), effects = read('effects.js');
  vm.runInContext('let beltFrame=0,lastT=0; function tick(){}\n' + between(board, 'function backgroundWork()', "document.addEventListener('visibilitychange', backgroundWork)") + '\n' +
    between(board, 'function scheduleEnd()', 'async function resolveShelf(') + '\n' + between(effects, 'function checkEnd()', 'function starsFor()'), h.ctx);
  h.ctx.document.hidden = true; h.ctx.backgroundWork(); h.ctx.scheduleEnd(); h.runTimeouts(); assert.equal(daily.length, 0); assert.equal(g.over, false);
  h.ctx.document.hidden = false; h.ctx.backgroundWork(); h.runTimeouts();
  assert.equal(g.resultHandled, 'time'); assert.equal(daily.length, 1); assert.equal(daily[0][0], false); assert.equal(g.medal, 'bronze'); assert.equal(h.notices.losses, 0);
  h.ctx.backgroundWork(); h.runTimeouts(); assert.equal(daily.length, 1);
});

test('dos pedidos simultáneos de Continuar comparten claim y no abren dos intentos ni duplican el replay', async () => {
  const first=boot(),g=first.start();first.accept(route[0]);first.resume.park(g);
  const next=boot({shared:first.shared,locks:true,deferLocks:true});
  const a=next.resume.continue(),b=next.resume.continue();assert.equal(a,b);assert.equal(next.lockCalls,1);
  next.releaseLock();assert.equal(await a,true);assert.equal(await b,true);assert.equal(next.starts.length,1);assert.equal(next.moves.length,1);assert.equal(next.ctx.G.used,1);
});

test('navegar o cancelar durante espera de WebLock no abre luego una partida fantasma', async () => {
  for(const cancelled of [true,false]) {
    const first=boot(),g=first.start();first.accept(route[0]);first.resume.park(g);
    const next=boot({shared:first.shared,locks:true,deferLocks:true}),pending=next.resume.continue();
    if(cancelled)next.resume.cancelPending();else next.start({...C.get(1),n:2});
    next.releaseLock();assert.equal(await pending,false);assert.equal(next.starts.length,0);assert.equal(next.moves.length,0);assert.equal(next.resume.data().owner,'');
  }
});

test('reset después del claim o antes del primer frame invalida también restauraciones sin movimientos pendientes', async () => {
  for(const stage of ['claim','frame']) {
    const first=boot(),g=first.start();first.accept(route[0],true);first.resume.capture(g);first.resume.park(g);
    const next=boot({shared:first.shared,locks:true,deferLocks:true,deferFrames:true}),pending=next.resume.continue();next.releaseLock();
    if(stage==='frame')for(let i=0;i<12;i++)await Promise.resolve();
    next.proc.S.resetAt=100;next.resume.clear();next.shared.set('kiosco-proc:user:persona','{"resetAt":100}');next.releaseFrames();
    assert.equal(await pending,false);assert.equal(next.moves.length,0);assert.equal(next.endChecks,0);assert.equal(next.resume.data(),null);
    if(stage==='frame'){assert.equal(next.ctx.G.over,true);assert.equal(next.ctx.G.resumeReplay,false);}
  }
});

test('retomar visible persiste lifeId nuevo antes de que termine una animación: el crash no conserva sólo el marcador viejo', () => {
  const h=boot(),g=h.start();h.accept(route[0]);const old=g.vidaId;h.resume.park(g);assert.equal(g.lock.size,1);
  assert.equal(h.resume.guard(g),true);assert.notEqual(g.vidaId,old);assert.equal(h.resume.data().lifeId,g.vidaId);assert.equal(h.resume.keepLife(g.vidaId),true);assert.equal(h.resume.keepLife(old),false);
});

test('sin vidas no deja el checkpoint secuestrado por el claim fallido', async () => {
  const first=boot(),g=first.start();first.accept(route[0]);first.resume.park(g);
  const next=boot({shared:first.shared});next.ctx.VIDAS.hay=()=>false;assert.equal(await next.resume.continue(),false);
  assert.equal(next.resume.data().owner,'');assert.equal(next.starts.length,0);assert.equal(next.notices.noLives,1);
});

test('beforeMove tampoco resucita por sí solo una resumeId cuyo checkpoint fue borrado', () => {
  const h=boot(),g=h.start();h.accept(route[0]);h.shared.delete(h.resume.key);
  assert.equal(h.resume.beforeMove(g,route[1]),false);assert.equal(g.over,true);assert.equal(h.shared.has(h.resume.key),false);
});

test('checkpoint semántico rechaza piezas desaparecidas, persianas/pliegos alterados, historia duplicada y texto ejecutable', () => {
  const h=boot(),g=h.start();h.accept(route[0],true);h.resume.capture(g);const saved=copy(h.resume.data()),id=g.vidaId;
  for(const mutate of [e=>e.snap.sh[0].f[1]=null,e=>e.snap.sh[1].k=3,e=>e.snap.sh[1].belt=true,e=>e.snap.m=2,e=>e.snap.g=2,
    e=>e.snap.hist[0].sh[0].f[1].id=e.snap.hist[0].sh[0].f[0].id,e=>e.L.shelves[0].k=-1,e=>e.L.wrap=[[0,1,0]],
    e=>e.L.tip='<img src=x onerror=alert(1)>',e=>e.L.n=2,e=>e.snap.paidHint={mv:[99,0,1,0],key:'{}',revision:0}]) {
    const e=copy(saved);mutate(e);assert.equal(h.resume.valid(e),false,mutate.toString());h.shared.set(h.resume.key,JSON.stringify(e));assert.equal(h.resume.keepLife(id),false);
  }
});

test('validación de checkpoints al recorrer los tableros cronometrados', () => {
  const catalog=C;
  for(const n of catalog.numbers) {
    const h=boot({level:catalog.get(n)}),g=h.start();
    const path=catalog.solution(n),state=h.compact(g);
    for(const [i,move] of path.entries()) {
      g.hist.push(h.snapshot(g));h.ctx.KE.move(state,...move);h.applyState(g,state);g.used++;
      g.elapsedMs=Math.min(i*1000,g.L.seconds*1000);
      if(i===0||i===Math.floor(path.length/2)||i===path.length-1) {
        assert.equal(h.resume.capture(g),true,'nivel '+n);assert.ok(h.resume.data(),'nivel '+n);
        assert.equal(h.resume.data().snap.elapsedMs,g.elapsedMs);
      }
    }
    assert.ok(h.ctx.KE.solved(state),'nivel '+n);
  }
});

test('el RAF inicial que reinicia CAJA no borra los productos vendidos restaurados ni el historial', async () => {
  const first=boot(),g=first.start();first.accept(route[0],true);g.box=['mate'];first.resume.capture(g);first.resume.park(g);
  const next=boot({shared:first.shared}),start=next.ctx.startLevel,painted=[];
  next.ctx.startLevel=(...args)=>{start(...args);const game=next.ctx.G;queueMicrotask(()=>{game.box=[];});};
  next.ctx.CAJA={items(){painted.push(copy(next.ctx.G.box));}};
  assert.equal(await next.resume.continue(),true);assert.deepEqual(copy(next.ctx.G.box),['mate']);assert.deepEqual(painted,[['mate']]);
  assert.equal(next.ctx.G.hist.length,1);assert.equal(next.ctx.G.hist[0].box,0);assert.deepEqual(copy(next.resume.data().snap.box),['mate']);
});
