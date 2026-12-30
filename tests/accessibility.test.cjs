const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');
const IMPRENTA_SRC = (s => s.slice(s.indexOf('const IMPRENTA = (() => {'), s.indexOf('const ASOC = {')) + '\nglobalThis.IMPRENTA=IMPRENTA;')(source('lives.js'));

function browser({ storage = new Map(), reduced = false, mediaSupport = true, legacyMedia = false } = {}) {
  let now = 0, timerId = 0, hudCalls = 0, readyCalls = 0;
  const timers = new Map(), mediaListeners = [], sounds = [], vibrations = [];
  function later(fn, delay = 0) { timers.set(++timerId, { at: now + delay, fn }); return timerId; }
  function advance(ms) {
    const end = now + ms;
    for (;;) {
      const next = [...timers.entries()].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      timers.delete(next[0]); now = next[1].at; next[1].fn();
    }
    now = end;
  }
  const match = (element, selector) => selector === '*' || selector.split('.').slice(1).every(name => element.classList.contains(name));
  class Element {
    constructor(tag = 'div') {
      this.tagName = tag.toUpperCase(); this.children = []; this.className = ''; this.attributes = new Map(); this.animations = [];
      this.style = { setProperty(key, value) { this[key] = value; } }; this.hidden = false;
      this.clientWidth = 360; this.clientHeight = 640; this.offsetHeight = 60; this.offsetTop = 50;
      const names = () => new Set(this.className.split(/\s+/).filter(Boolean));
      this.classList = { contains: name => names().has(name), add: (...items) => { this.className = [...new Set([...names(), ...items])].join(' '); },
        remove: (...items) => { this.className = [...names()].filter(name => !items.includes(name)).join(' '); } };
    }
    get isConnected() { return this.root || !!this.parentNode?.isConnected; }
    setAttribute(key, value) { this.attributes.set(key, String(value)); if (key === 'class') this.className = value; if (key === 'id') this.id = value; }
    getAttribute(key) { return this.attributes.get(key) ?? null; }
    appendChild(child) { child.parentNode = this; this.children.push(child); return child; }
    after(child) { this.parentNode?.appendChild(child); }
    remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(child => child !== this); this.parentNode = null; }
    set innerHTML(html) {
      this.children = [];
      const stack = [this], voids = new Set(['img', 'path', 'circle', 'rect', 'stop', 'br', 'input']);
      for (const token of String(html).matchAll(/<(\/?)([\w-]+)([^>]*)>/g)) {
        if (token[1]) { if (stack.length > 1 && stack.at(-1).tagName.toLowerCase() === token[2]) stack.pop(); continue; }
        const element = new Element(token[2]);
        for (const attribute of token[3].matchAll(/([\w-]+)="([^"]*)"/g)) element.setAttribute(attribute[1], attribute[2]);
        stack.at(-1).appendChild(element);
        if (!voids.has(token[2]) && !token[3].endsWith('/')) stack.push(element);
      }
    }
    querySelectorAll(selector) {
      const result = [];
      for (const child of this.children) { if (match(child, selector)) result.push(child); result.push(...child.querySelectorAll(selector)); }
      return result;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    getBoundingClientRect() { return this.rect || { left: 0, top: 0, right: 360, bottom: 640, width: 360, height: 640 }; }
    getAnimations() { return this.animations.filter(animation => animation.playState === 'running'); }
    animate(_frames, options) {
      const animation = { playState: 'running', cancel() { if (this.playState !== 'running') return; this.playState = 'idle'; timers.delete(this.timer); this.oncancel?.(); },
        finish() { if (this.playState !== 'running') return; this.playState = 'finished'; timers.delete(this.timer); this.onfinish?.(); } };
      animation.timer = later(() => animation.finish(), options.duration + (options.delay || 0));
      this.animations.push(animation); return animation;
    }
    cloneNode(deep) { const copy = new Element(this.tagName); copy.className = this.className; if (deep) this.children.forEach(child => copy.appendChild(child.cloneNode(true))); return copy; }
  }
  const html = new Element('html'); html.root = true;
  const app = html.appendChild(new Element()), game = app.appendChild(new Element()), board = game.appendChild(new Element());
  const hud = game.appendChild(new Element()), stat = hud.appendChild(new Element()); stat.className = 'stat';
  game.rect = { left: 0, top: 0, right: 390, bottom: 844, width: 390, height: 844 };
  hud.rect = { left: 100, top: 50, right: 300, bottom: 100, width: 200, height: 50 }; stat.rect = hud.rect;
  const nodes = new Map([['#app', app], ['#game', game], ['#board', board], ['#game>.hud', hud]]);
  const select = selector => {
    if (nodes.has(selector)) return nodes.get(selector);
    if (selector.startsWith('#board ')) return board.querySelector(selector.slice(7));
    return null;
  };
  const media = { matches: reduced };
  if (legacyMedia) media.addListener = listener => mediaListeners.push(listener);
  else media.addEventListener = (_name, listener) => mediaListeners.push(listener);
  const document = { documentElement: html, hidden: false, createElement: tag => new Element(tag),
    getElementById: id => html.querySelectorAll('*').find(element => element.id === id) || null,
    addEventListener() {} };
  const ctx = vm.createContext({
    APP: { app: false }, TEST: null, document, console, Date, Math, Map, Set, WeakSet, JSON, encodeURIComponent,
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    G: { n: 2, mode: 'av', used: 4, m: 1, score: 100, box: [], boxFly: 0, over: false, geo: { iw: 40 }, shelfEls: [] },
    Z: 1, els: new Map(), $: select, SPR: name => name + '.webp',
    performance: { now: () => now }, navigator: { vibrate: value => vibrations.push(value) },
    setTimeout: later, clearTimeout: id => timers.delete(id), setInterval: () => 0,
    addEventListener() {}, hud: () => { hudCalls++; }, clearSel() {}, clearHint() {}
  });
  if (mediaSupport) ctx.matchMedia = query => query.includes('prefers-reduced-motion') ? media : { matches: false };
  ctx.window = ctx;
  vm.runInContext(source('state.js') + '\nglobalThis.STATE=STATE;', ctx);
  vm.runInContext(source('accessibility.js') + '\nglobalThis.ACCESS=ACCESS; globalThis.MOTION=MOTION;', ctx);
  vm.runInContext(source('audio.js'), ctx);
  vm.runInContext(IMPRENTA_SRC, ctx);
  vm.runInContext(source('effects.js') + '\nglobalThis.ARTE=ARTE; globalThis.CIERRE=CIERRE; globalThis.CAJA=CAJA; globalThis.FX=FX; SND.play=(...args)=>globalThis.sounds.push(args);', Object.assign(ctx, { sounds }));
  ctx.ARTE.listo = () => { readyCalls++; };
  return { ctx, storage, html, board, game, media, timers, vibrations, sounds, Element, advance,
    system(value) { media.matches = value; mediaListeners.forEach(listener => listener({ matches: value })); },
    get ready() { return readyCalls; }, get hudCalls() { return hudCalls; } };
}

test('la preferencia del sistema vuelve a regir cuando termina la sesión de pruebas', () => {
  const h = browser(); assert.equal(h.ctx.MOTION.reduced(), false);
  h.system(true); assert.equal(h.ctx.MOTION.reduced(), true);
  assert.equal(h.html.getAttribute('data-motion'), 'reduced');
  h.ctx.ACCESS.set('motion', 'normal'); assert.equal(h.ctx.MOTION.reduced(), false);
  h.system(false); h.system(true); assert.equal(h.ctx.MOTION.reduced(), false);
  h.ctx.ACCESS.set('textLarge', true); h.ctx.ACCESS.set('vibration', false);
  const restored = browser({ storage: h.storage, reduced: true });
  assert.equal(restored.ctx.ACCESS.motion, 'system'); assert.equal(restored.ctx.MOTION.reduced(), true);
  assert.equal(restored.ctx.ACCESS.textLarge, false); assert.equal(restored.ctx.ACCESS.vibration, true);
  assert.equal(restored.html.getAttribute('data-text-size'), 'normal');
});

test('validación rechaza tipos inválidos y devuelve copias inmutables de preferencias', () => {
  const h = browser({ storage: new Map([['kiosco-accesibilidad', '{"motion":"rápido","textLarge":"sí","vibration":0}']]) });
  assert.equal(h.ctx.ACCESS.motion, 'system'); assert.equal(h.ctx.ACCESS.textLarge, false); assert.equal(h.ctx.ACCESS.vibration, true);
  assert.equal(h.ctx.ACCESS.set('motion', 'invalid'), false); assert.equal(h.ctx.ACCESS.set('textLarge', 'true'), false);
  assert.equal(h.ctx.ACCESS.set('__proto__', {}), false); assert.ok(Object.isFrozen(h.ctx.ACCESS.preferences));
  assert.equal(h.ctx.ACCESS.get('missing'), undefined);
});

test('las ayudas retiradas no se reactivan desde preferencias antiguas ni modifican ese guardado al leerlo', () => {
  const raw = JSON.stringify({ schemaVersion: 1, motion: 'normal', beltSteps: true, sameProducts: true });
  const storage = new Map([['kiosco-accesibilidad', raw], ['kiosco-av-progreso', 'progreso independiente']]);
  const h = browser({ storage });
  assert.equal(h.ctx.ACCESS.get('beltSteps'), false); assert.equal(h.ctx.ACCESS.get('sameProducts'), false);
  assert.equal(h.ctx.MOTION.reduced(), false);
  assert.equal(storage.get('kiosco-accesibilidad'), raw);
  assert.equal(storage.get('kiosco-av-progreso'), 'progreso independiente');
  // Debug y herramientas conservan la API durante la sesión, sin crear una nueva preferencia oculta al recargar.
  assert.equal(h.ctx.ACCESS.set('beltSteps', true), true); assert.equal(h.ctx.ACCESS.set('sameProducts', true), true);
  assert.equal(h.ctx.ACCESS.get('beltSteps'), true); assert.equal(h.ctx.ACCESS.get('sameProducts'), true);
  const restored = browser({ storage });
  assert.equal(restored.ctx.ACCESS.get('beltSteps'), false); assert.equal(restored.ctx.ACCESS.get('sameProducts'), false);
});

test('las preferencias de la beta no sobrescriben el movimiento del sistema ni el progreso', () => {
  for (const reduced of [true, false]) {
    const previous = JSON.stringify({ schemaVersion: 1, motion: reduced ? 'normal' : 'reduced', textLarge: true,
      vibration: false, lightEffects: true, beltSteps: true, sameProducts: true });
    const storage = new Map([['kiosco-accesibilidad', previous], ['kiosco-dia', 'partida independiente']]);
    const h = browser({ storage, reduced });
    assert.equal(h.ctx.MOTION.reduced(), reduced); assert.equal(h.ctx.ACCESS.textLarge, false);
    assert.equal(h.ctx.ACCESS.vibration, true); assert.equal(h.ctx.ACCESS.get('lightEffects'), false);
    assert.equal(h.html.getAttribute('data-effects'), 'normal');
    h.system(!reduced); assert.equal(h.ctx.MOTION.reduced(), !reduced);
    assert.equal(storage.get('kiosco-accesibilidad'), previous);
    assert.equal(storage.get('kiosco-dia'), 'partida independiente');
  }
});
test('sin matchMedia y con MediaQueryList antiguo la configuración sigue funcionando', () => {
  const missing = browser({ mediaSupport: false }); assert.equal(missing.ctx.MOTION.reduced(), false);
  missing.ctx.ACCESS.set('motion', 'reduced'); assert.equal(missing.ctx.MOTION.reduced(), true);
  const legacy = browser({ legacyMedia: true }); legacy.system(true); assert.equal(legacy.ctx.MOTION.reduced(), true);
});

test('reducir a mitad de cuenta libera el tablero y anuncia el inicio exactamente una vez', () => {
  const h = browser(), original = { used: h.ctx.G.used, score: h.ctx.G.score, m: h.ctx.G.m };
  h.ctx.CIERRE.tapar(); h.ctx.CIERRE.cuenta(); h.advance(80);
  assert.equal(h.ctx.G.cuenta, true); h.ctx.ACCESS.set('motion', 'reduced');
  assert.equal(h.ctx.G.cuenta, false); assert.equal(h.ready, 1); assert.equal(h.board.querySelector('.cierre'), null);
  h.advance(10000); h.ctx.ACCESS.set('motion', 'normal'); h.ctx.CIERRE.cuenta(); assert.equal(h.ready, 1);
  assert.deepEqual({ used: h.ctx.G.used, score: h.ctx.G.score, m: h.ctx.G.m }, original);
});

test('reducir antes de cerrar una tarjeta no anuncia una partida todavía no iniciada', () => {
  const h = browser(); h.ctx.CIERRE.tapar(); h.ctx.ACCESS.set('motion', 'reduced');
  assert.equal(h.ready, 0); assert.equal(h.ctx.G.cuenta, false);
  h.ctx.CIERRE.cuenta(); assert.equal(h.ready, 1);
});

test('cuenta vieja y cancelación explícita no completan el inicio de otra partida', () => {
  const h = browser(); h.ctx.CIERRE.tapar(); h.ctx.CIERRE.cuenta();
  const next = { ...h.ctx.G, cuenta: false }; h.ctx.G = next;
  h.ctx.ACCESS.set('motion', 'reduced'); h.advance(10000);
  assert.equal(h.ready, 0); assert.equal(next.cuenta, false);
  h.ctx.ACCESS.set('motion', 'normal'); h.ctx.CIERRE.tapar(); h.ctx.CIERRE.cuenta(); h.ctx.CIERRE.cancelCuenta();
  h.advance(10000); assert.equal(h.ready, 0); assert.equal(next.cuenta, false);
});

test('cuenta normal conserva el arranque y no se duplica al llamarla dos veces', () => {
  const h = browser(); h.ctx.CIERRE.tapar(); h.ctx.CIERRE.cuenta(); h.ctx.CIERRE.cuenta();
  h.advance(4000); assert.equal(h.ready, 1); assert.equal(h.ctx.G.cuenta, false);
  assert.equal(h.board.querySelector('.cierre'), null);
});

test('cancelar un vuelo conserva una sola venta en la caja y libera su contador una vez', () => {
  const h = browser(); h.ctx.CAJA.reset(); const image = new h.Element('img');
  h.ctx.CAJA.fly(image, 'mate'); assert.equal(h.ctx.G.box.length, 1); assert.equal(h.ctx.G.boxFly, 1);
  h.ctx.ACCESS.set('motion', 'reduced'); assert.equal(h.ctx.G.boxFly, 0);
  assert.equal(h.ctx.CAJA.el().querySelector('.caja-items').children.length, 1);
  h.advance(3000); assert.equal(h.ctx.G.boxFly, 0); assert.equal(h.ctx.G.box.length, 1);
  assert.equal(h.ctx.CAJA.el().querySelector('.caja-items').children.length, 1);
});

test('un vuelo deshecho no vuelve a dibujar mercadería al cambiar la preferencia', () => {
  const h = browser(); h.ctx.CAJA.reset(); h.ctx.CAJA.fly(new h.Element('img'), 'mate');
  h.ctx.G.box.length = 0; h.ctx.ACCESS.set('motion', 'reduced'); h.advance(3000);
  assert.equal(h.ctx.G.boxFly, 0); assert.equal(h.ctx.CAJA.el().querySelector('.caja-items').children.length, 0);
});

test('reducir durante el cierre resuelve la espera sin impactos ni sonidos tardíos', async () => {
  const h = browser(), state = { used: h.ctx.G.used, score: h.ctx.G.score, m: h.ctx.G.m };
  const closing = h.ctx.CIERRE.bajar('moves'); h.ctx.ACCESS.set('motion', 'reduced'); await closing;
  h.advance(3000);
  assert.equal(h.board.querySelector('.cierre'), null);
  assert.equal(h.sounds.some(([name]) => name === 'persiana-toque'), false);
  assert.deepEqual({ used: h.ctx.G.used, score: h.ctx.G.score, m: h.ctx.G.m }, state);
});

test('reducir durante el salto final de la caja retira la copia y libera ambas esperas', async () => {
  const h = browser(); h.ctx.CAJA.reset();
  const closing = h.ctx.CIERRE.bajar('win'), jump = h.ctx.CAJA.toCenter();
  assert.equal(h.ctx.CAJA.el().style.visibility, 'hidden');
  h.ctx.ACCESS.set('motion', 'reduced'); await Promise.all([closing, jump]); h.advance(3000);
  assert.equal(h.game.querySelector('.caja.final'), null); assert.equal(h.ctx.CAJA.el().style.visibility, '');
  assert.equal(h.sounds.some(([name]) => name === 'soltar'), false);
});

test('vibración se controla por separado del movimiento visual', () => {
  const h = browser({ reduced: true }); h.ctx.FX.lose('moves'); assert.equal(h.vibrations.length, 1);
  h.ctx.ACCESS.set('vibration', false); h.ctx.FX.lose('moves'); assert.equal(h.vibrations.length, 1);
  h.ctx.ACCESS.set('vibration', true); h.ctx.FX.lose('moves'); assert.equal(h.vibrations.length, 2);
});

test('animaciones canceladas notifican cancelación una vez, sin una falsa finalización posterior', () => {
  const h = browser(), results = [], node = new h.Element();
  h.ctx.ARTE.animate(node, [], { duration: 1000 }, cancelled => results.push(cancelled));
  h.ctx.ACCESS.set('motion', 'reduced'); h.advance(2000); assert.deepEqual(results, [true]);
  h.ctx.ACCESS.set('motion', 'normal'); h.ctx.ARTE.animate(node, [], { duration: 100 }, cancelled => results.push(cancelled));
  h.advance(200); assert.deepEqual(results, [true, false]);
});

test('cambiar el sistema en modo explícito no dispara cancelaciones ni reemplaza la elección', () => {
  const h = browser(), changes = []; h.ctx.ACCESS.set('motion', 'normal');
  const unsubscribe = h.ctx.MOTION.subscribe((next, previous) => changes.push([next, previous]));
  h.system(true); assert.equal(changes.length, 0);
  h.ctx.ACCESS.set('motion', 'system'); assert.deepEqual(changes, [[true, false]]);
  unsubscribe(); h.system(false); assert.equal(changes.length, 1);
});

test('al terminar la cuenta la rotativa arranca sola, sin esperar un toque', () => {
  const h = browser(); let rolls = 0; h.ctx.BELT = { sync() { if (!h.ctx.G.cuenta) rolls++; } };
  h.ctx.CIERRE.tapar(); h.ctx.CIERRE.cuenta(); assert.equal(rolls, 0);
  h.advance(10000); assert.equal(h.ctx.G.cuenta, false); assert.equal(rolls, 1);
});
