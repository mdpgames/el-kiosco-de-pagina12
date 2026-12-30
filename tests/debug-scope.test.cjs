'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { build } = require('../scripts/build.cjs');
const setup = fs.readFileSync(path.join(__dirname, '..', 'src', 'setup.js'), 'utf8');
const bootstrap = setup.slice(setup.indexOf('const DEBUG_SCOPE ='), setup.indexOf('/* ---------- modo prueba'));
const FLAG = 'kiosco-debug-sandbox', PREFIX = 'kiosco-debug-v1:';
function rawStorage(map = new Map(), blocked = false) {
  const check = () => { if (blocked) throw Error('storage blocked'); };
  return { getItem(k) { check(); return map.get(k) ?? null; }, setItem(k, v) { check(); map.set(String(k), String(v)); }, removeItem(k) { check(); map.delete(String(k)); },
    clear() { check(); map.clear(); }, key(i) { check(); return [...map.keys()][i] ?? null; }, get length() { check(); return map.size; } };
}
function scope({ local = new Map(), session = new Map(), hostname = 'localhost', search = '', blocked = false, throwingGetters = false } = {}) {
  let reloads = 0, pardons = 0;
  const env = { Map, URLSearchParams, location: { hostname, search, reload() { reloads++; } }, VIDAS: { sinCobro() { pardons++; } } };
  if (throwingGetters) for (const key of ['localStorage', 'sessionStorage']) Object.defineProperty(env, key, { get() { throw Error('storage denied'); } });
  else { env.localStorage = rawStorage(local, blocked); env.sessionStorage = rawStorage(session, blocked); }
  const context = vm.createContext(env);
  vm.runInContext(bootstrap + '\nglobalThis.scope=DEBUG_SCOPE; globalThis.localProxy=localStorage; globalThis.sessionProxy=sessionStorage;', context);
  return { context, scope: context.scope, local: context.localProxy, session: context.sessionProxy, get reloads() { return reloads; }, get pardons() { return pardons; } };
}

test('sandbox nunca importa progreso, perfil, vidas, aventura, diario, récords, audio ni sesión reales', () => {
  const keys = ['kiosco-p12', 'kiosco-perfil', 'kiosco-vidas', 'kiosco-proc', 'kiosco-dia', 'kiosco-record', 'kiosco-sonido'];
  const local = new Map(keys.map(k => [k, 'real-' + k])), session = new Map([[FLAG, '1'], ['kiosco-tab', 'tab-real']]);
  const realBefore = new Map(local), h = scope({ local, session }); assert.equal(h.scope.active, true);
  for (const key of keys) { assert.equal(h.local.getItem(key), null, key); h.local.setItem(key, 'sandbox-' + key); assert.equal(local.get(PREFIX + key), 'sandbox-' + key); }
  assert.equal(h.session.getItem('kiosco-tab'), null); h.session.setItem('kiosco-tab', 'tab-prueba');
  assert.equal(session.get('kiosco-tab'), 'tab-real'); assert.equal(session.get(PREFIX + 'kiosco-tab'), 'tab-prueba');
  assert.deepEqual(new Map([...local].filter(([k]) => !k.startsWith(PREFIX))), realBefore);
});

test('el selector usa su propia memoria y respeta el volumen sin tocar los dos progresos', () => {
  const local = new Map([['kiosco-proc','normal'], [PREFIX+'kiosco-proc','prueba'], ['kiosco-sonido','{"mus":false}']]);
  const session = new Map([[FLAG,'1'], ['kiosco-tab','real']]);
  const before = new Map(local), beforeSession = new Map(session);
  const h = scope({search:'?debugMapa=1', local, session});
  assert.equal(h.scope.preview, true);
  assert.equal(h.scope.active, true);
  assert.equal(h.local.getItem('kiosco-proc'), null);
  assert.equal(h.local.getItem('kiosco-sonido'), '{"mus":false}');
  h.local.setItem('kiosco-proc','nueva');h.session.setItem('kiosco-tab','otra');
  assert.equal(h.local.getItem('kiosco-proc'), 'nueva');
  h.local.clear();h.session.clear();
  assert.deepEqual(local,before);assert.deepEqual(session,beforeSession);
});

test('el selector no se habilita en la App, iframes, pruebas de registro ni con parámetros ambiguos', () => {
  for (const opts of [
    {hostname:'juegos.pagina12.com.ar'},{hostname:'p12-kiosco.vercel.app'},
    {search:'&date='},{search:'&userId=demo'},{search:'&prueba=1-20'},{search:'&debugMapa=1'}
  ]) {
    const h=scope({...opts,search:'?debugMapa=1'+(opts.search||'')});
    assert.equal(h.scope.preview,false);
    assert.equal(h.scope.active,false);
  }
  const frame=fullBundle({search:'?debugMapa=1'});
  assert.equal(frame.context.__kiosco.DBG.mapa,false);
});

test('enumerar, borrar y clear del sandbox sólo alcanzan su prefijo', () => {
  const local = new Map([['real', '1'], [PREFIX + 'a', '2'], [PREFIX + 'b', '3']]);
  const h = scope({ local, session: new Map([[FLAG, '1']]) });
  assert.equal(h.local.length, 2); assert.deepEqual([h.local.key(0), h.local.key(1)].sort(), ['a', 'b']); assert.equal(h.local.key(2), null);
  h.local.removeItem('a'); assert.equal(local.has(PREFIX + 'a'), false); assert.equal(local.get('real'), '1');
  h.local.clear(); assert.deepEqual([...local], [['real', '1']]);
});

test('entrar/salir recarga y perdona una vez; salir recupera exactamente las claves reales', () => {
  const local = new Map([['kiosco-p12', 'real']]), session = new Map([['kiosco-tab', 'original']]);
  const before = new Map(local), first = scope({ local, session });
  assert.equal(first.scope.active, false); assert.equal(first.scope.enter(), true); assert.equal(first.pardons, 1); assert.equal(first.reloads, 1); assert.equal(session.get(FLAG), '1');
  const second = scope({ local, session }); assert.equal(second.scope.active, true); second.local.setItem('kiosco-p12', 'prueba');
  assert.equal(second.scope.exit(), true); assert.equal(second.pardons, 1); assert.equal(second.reloads, 1); assert.equal(session.has(FLAG), false);
  const third = scope({ local, session }); assert.equal(third.scope.active, false); assert.equal(third.local.getItem('kiosco-p12'), 'real'); assert.equal(third.session.getItem('kiosco-tab'), 'original');
  assert.deepEqual(new Map([...local].filter(([k]) => !k.startsWith(PREFIX))), before);
  assert.ok([...session.keys()].every(k => k === 'kiosco-tab' || k === 'kiosco-dbg-abierto' || k === PREFIX + 'kiosco-dbg-abierto'));
});

test('no permite activar sandbox en dominios de Página/12 ni en URLs con date o userId incluso inválidos', () => {
  for (const opts of [
    { hostname: 'pagina12.com.ar' }, { hostname: 'www.pagina12.com.ar' }, { hostname: 'juegos.pagina12.com.ar' },
    { hostname: 'p12.vercel.app' }, { hostname: 'p12-kiosco.vercel.app' },
    { search: '?date=2026-12-16' }, { search: '?date=' }, { search: '?userId=foo' }, { search: '?userId=' }, { search: '?date=mal&userId=foo' }
  ]) {
    const session = new Map([[FLAG, '1']]), before = new Map(session), h = scope({ ...opts, session });
    assert.equal(h.scope.active, false, JSON.stringify(opts)); assert.equal(h.scope.enter(), false); assert.equal(h.scope.exit(), false); assert.equal(h.reloads, 0); assert.equal(h.pardons, 0);
    assert.deepEqual(session, before);
  }
  for (const hostname of ['localhost', 'example.github.io', 'juegos.example.com', 'pagina12.com.ar.example.com']) {
    const h = scope({ hostname }); assert.equal(h.scope.allowed, true); assert.equal(h.scope.enter(), true);
  }
});

test('storage bloqueado y getters que lanzan no activan un sandbox falso ni escriben datos reales', () => {
  for (const opts of [{ blocked: true }, { throwingGetters: true }]) {
    const local = new Map([['real', '1']]), session = new Map([[FLAG, '1']]), h = scope({ ...opts, local, session });
    assert.equal(h.scope.active, false); assert.equal(h.scope.enter(), false); assert.equal(h.reloads, 0); assert.equal(h.pardons, 0);
    if (opts.throwingGetters) { h.local.setItem('transitorio', '1'); assert.equal(h.local.getItem('transitorio'), '1'); h.local.clear(); assert.equal(h.local.length, 0); }
    assert.deepEqual([...local], [['real', '1']]); assert.deepEqual([...session], [[FLAG, '1']]);
  }
});

function fullBundle({ local = new Map(), session = new Map(), search = '', sandbox = false } = {}) {
  if (sandbox) session.set(FLAG, '1');
  const nodes = new Map(), messages = [], requests = []; let document;
  class Element {
    constructor(tag = 'div', attrs = '') {
      this.tagName = tag.toUpperCase(); this.children = []; this.attributes = new Map(); this.style = { setProperty() {}, removeProperty() {} }; this.dataset = {};
      this.hidden = false; this.disabled = false; this.isConnected = true; this.offsetWidth = this.clientWidth = 360; this.offsetHeight = this.clientHeight = this.scrollHeight = 640;
      const classes = new Set(); this.classList = { add: (...cs) => cs.forEach(c => classes.add(c)), remove: (...cs) => cs.forEach(c => classes.delete(c)), contains: c => classes.has(c), toggle(c, f = !classes.has(c)) { f ? classes.add(c) : classes.delete(c); return f; } };
      for (const m of attrs.matchAll(/([\w-]+)="([^"]*)"/g)) this.setAttribute(m[1], m[2]);
    }
    setAttribute(k, v) { this.attributes.set(k, String(v)); if (k === 'id') { this.id = String(v); nodes.set(this.id, this); } if (k === 'class') String(v).split(/\s+/).filter(Boolean).forEach(c => this.classList.add(c)); }
    getAttribute(k) { return this.attributes.get(k) ?? null; } hasAttribute(k) { return this.attributes.has(k); } removeAttribute(k) { this.attributes.delete(k); }
    set innerHTML(value) { this.html = value; this.children = []; for (const m of String(value).matchAll(/<([\w-]+)\b([^>]*)>/g)) { const child = new Element(m[1], m[2]); child.parentNode = this; this.children.push(child); } }
    get innerHTML() { return this.html || ''; } get firstChild() { return this.children[0] || null; } get firstElementChild() { return this.firstChild; } get lastElementChild() { return this.children.at(-1) || null; }
    appendChild(e) { this.children.push(e); e.parentNode = this; return e; } append(...items) { items.forEach(e => this.appendChild(e)); } insertAdjacentHTML(_position, value) { this.innerHTML += value; }
    querySelector(s) { if (s === '[role="dialog"]') return this.children.find(e => e.getAttribute('role') === 'dialog') || null; if (s === 'h1, h2') return this.children.find(e => e.tagName === 'H1' || e.tagName === 'H2') || null; return document.querySelector(s); }
    querySelectorAll() { return []; } closest() { return null; } contains(e) { return e === this || this.children.includes(e); } focus() { document.activeElement = this; } addEventListener() {} dispatchEvent() {} remove() { this.isConnected = false; } scrollIntoView() {}
    getClientRects() { return this.hidden ? [] : [this.getBoundingClientRect()]; } getBoundingClientRect() { return { x: 0, y: 0, top: 0, left: 0, right: 360, bottom: 640, width: 360, height: 640 }; }
  }
  const html = build(); for (const m of html.matchAll(/<([\w-]+)\b([^>]*\bid="[^"]+"[^>]*)>/g)) new Element(m[1], m[2]);
  const body = new Element('body'), head = new Element('head');
  document = { body, head, hidden: false, activeElement: body, documentElement: new Element('html'), createElement: tag => new Element(tag),
    querySelector(s) { if (s.startsWith('#')) return nodes.get(s.slice(1)) || null; return [...nodes.values()].find(e => s.startsWith('.') && e.classList.contains(s.slice(1))) || new Element(); }, querySelectorAll() { return []; }, addEventListener() {}, dispatchEvent() {} };
  const context = vm.createContext({ console: { log() {}, warn() {}, error() {} }, document, localStorage: rawStorage(local), sessionStorage: rawStorage(session),
    location: { search, hostname: 'localhost', protocol: 'http:', href: 'http://localhost/' + search, reload() {} }, URL, URLSearchParams, AbortSignal, Blob, Date, Math,
    performance: { now: () => 0, getEntriesByType: () => [] }, innerWidth: 360, innerHeight: 640, devicePixelRatio: 1, navigator: { hardwareConcurrency: 4 },
    matchMedia: q => ({ matches: q.includes('prefers-reduced-motion'), addEventListener() {} }), getComputedStyle: () => ({ getPropertyValue: () => '0' }),
    requestAnimationFrame() {}, cancelAnimationFrame() {}, setTimeout() { return 1; }, clearTimeout() {}, setInterval() { return 1; }, clearInterval() {}, MutationObserver: class { observe() {} }, CustomEvent: class { constructor(type, o) { this.type = type; Object.assign(this, o); } }, dispatchEvent() {},
    fetch: async (url, options) => { requests.push([String(url), options?.method || 'GET']); return { ok: true, headers: { get: () => null }, json: async () => ({ found: false }) }; }, addEventListener() {} });
  context.window = context; context.self = context; context.top = {}; context.parent = { postMessage: (...args) => messages.push(args) };
  for (const [i, script] of [...html.matchAll(/<script(?![^>]*type=)[^>]*>([\s\S]*?)<\/script>/g)].entries()) {
    let body = script[1]; if (body.includes('const DEBUG_SCOPE =')) { const end = body.indexOf('})();', body.indexOf('window.__kiosco = {')); body = body.slice(0, end) + 'globalThis.__scopeTest = { DEBUG_SCOPE, localStorage, sessionStorage, P, PERFIL, SND, STATE };\n' + body.slice(end); }
    vm.runInContext(body, context, { filename: 'debug-runtime-' + i + '.js', timeout: 2000 });
  }
  return { context, local, session, messages, requests };
}

test('bundle completo: P/vidas/perfil/aventura/diario/audio se cargan y guardan aislados, sin postMessage ni API de progreso', async () => {
  const local = new Map([
    ['kiosco-p12', JSON.stringify({ open: 40, best: { 1: { stars: 3 } }, tut: true })], ['kiosco-proc', JSON.stringify({ n: 40, done: { 1: 3 } })],
    ['kiosco-perfil', JSON.stringify({ sesiones: 999 })], ['kiosco-vidas', JSON.stringify({ n: 0 })],
    ['kiosco-record', JSON.stringify({ siempre: { puntos: 99999 } })], ['kiosco-sonido', JSON.stringify({ vs: .2, mus: false })]
  ]), before = new Map(local), h = fullBundle({ local, sandbox: true });
  await new Promise(resolve => setImmediate(resolve));
  const game = h.context.__kiosco, bridge = h.context.__scopeTest;
  assert.equal(bridge.DEBUG_SCOPE.active, true); assert.equal(game.APP.app, false); assert.equal(game.APP.userId, null);
  assert.equal(bridge.P.open, 1); assert.equal(game.proc.n, 1); assert.equal(bridge.PERFIL.F.sesiones < 999, true); assert.equal(game.VIDAS.n, 3);
  assert.equal(bridge.SND.C.vs, .8); assert.equal(bridge.SND.C.mus, true);
  game.VIDAS.poner(1); game.PROC.ir(12); bridge.localStorage.setItem('kiosco-record', '{"siempre":{"puntos":5}}'); game.DIA.resetRecords(); game.DIA.reset(); bridge.SND.set('vs', .1); bridge.PERFIL.store();
  bridge.P.open = 2; bridge.localStorage.setItem('kiosco-p12', JSON.stringify(bridge.P)); bridge.sessionStorage.setItem('kiosco-tab', 'prueba-tab');
  game.P12.resultado({ medal: 'gold' }); game.P12.enviar('test', { value: 'synthetic' });
  assert.equal(h.messages.length, 0); assert.equal(h.requests.some(([url]) => url.startsWith('api/game-state')), false);
  for (const key of ['kiosco-p12', 'kiosco-vidas', 'kiosco-proc', 'kiosco-dia', 'kiosco-sonido', 'kiosco-perfil']) assert.equal(local.has(PREFIX + key), true, key);
  assert.equal(local.has(PREFIX + 'kiosco-record'), false, 'Borrar récords sólo borra los del sandbox');
  assert.deepEqual(new Map([...local].filter(([key]) => !key.startsWith(PREFIX))), before);
});

test('bundle completo: una cuenta de App ignora la bandera sandbox y conserva el contrato postMessage', async () => {
  const h = fullBundle({ search: '?date=2026-12-16&userId=cuenta-de-prueba&cfg=1', sandbox: true });
  await new Promise(resolve => setImmediate(resolve));
  const game = h.context.__kiosco; assert.equal(h.context.__scopeTest.DEBUG_SCOPE.active, false); assert.equal(game.APP.app, true);
  game.P12.resultado({ medal: 'silver' }); assert.deepEqual(h.messages.map(m => m[1]), [...game.APP.ORIGENES], 'Sin saber qué web abrió el juego, una copia a cada autorizada'); assert.ok(h.messages.every(m => m[0].Medal === 'silver'));
  h.messages.length = 0; h.context.location.ancestorOrigins = [game.APP.ORIGENES[1]]; game.P12.resultado({ medal: 'gold' });
  assert.deepEqual(h.messages.map(m => m[1]), [game.APP.ORIGENES[1]], 'Si se sabe cuál es, sólo a esa');
  h.messages.length = 0; h.context.location.ancestorOrigins = ['https://otra.example']; game.P12.resultado({ medal: 'gold' });
  assert.ok(h.messages.length && h.messages.every(m => game.APP.ORIGENES.includes(m[1])), 'Nunca a una web sin autorizar');
});

test('bundle completo: al abrir Aventura se avisa a la App una vez por entrada, sin progreso, y nunca al cargar ni en el sandbox', async () => {
  const seen = JSON.stringify({ open: 1, best: {}, tut: true, avIntro: true });
  const h = fullBundle({ local: new Map([['kiosco-p12', seen]]), search: '?date=2026-12-16&userId=cuenta-de-prueba' });
  await new Promise(resolve => setImmediate(resolve));
  const button = h.context.document.querySelector('#btnAv'); assert.equal(h.messages.length, 0, 'Cargar y ver el inicio no avisa');
  const app = h.context.__kiosco.APP.ORIGENES[0]; h.context.location.ancestorOrigins = [app];
  button.onclick();
  assert.equal(JSON.stringify(h.messages), JSON.stringify([[{ type: 'P12_ADVENTURE_ENTER', mode: 'adventure' }, app]]));
  h.context.__kiosco.PROC.map(); assert.equal(h.messages.length, 1, 'Volver al mapa no es otra entrada');
  h.context.document.querySelector('#btnHome').onclick(); button.onclick(); assert.equal(h.messages.length, 2);
  const first = fullBundle({ search: '?date=2026-12-16&userId=cuenta-de-prueba' }); first.context.document.querySelector('#btnAv').onclick();
  assert.equal(first.messages.length, 0, 'La bienvenida todavía no es Aventura');
  const sandbox = fullBundle({ local: new Map([[PREFIX + 'kiosco-p12', seen]]), sandbox: true }); sandbox.context.document.querySelector('#btnAv').onclick();
  assert.equal(sandbox.messages.length, 0);
});

test('bundle completo: sin niveles gratis por jugar, Aventura muestra Asociate y no avisa a la App; el Asociado entra', async () => {
  const seen = JSON.stringify({ open: 1, best: {}, tut: true, avIntro: true });
  for (const [cfg, count] of [['', 0], ['&cfg=1', 1]]) {
    const h = fullBundle({ local: new Map([['kiosco-p12', seen]]), search: '?date=2026-12-16&userId=cuenta-de-prueba' + cfg });
    await new Promise(resolve => setImmediate(resolve));
    h.context.__kiosco.PROC.S.n = 11;
    h.context.location.ancestorOrigins = [h.context.__kiosco.APP.ORIGENES[0]];
    h.context.document.querySelector('#btnAv').onclick();
    assert.equal(h.messages.filter(m => m[0].type === 'P12_ADVENTURE_ENTER').length, count, cfg);
  }
});
