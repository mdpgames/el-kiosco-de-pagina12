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
    G: { L: { title: 'El mate manda' }, n: 2, mode: 'av', used: 4, m: 1, score: 100, box: [], boxFly: 0, over: false, geo: { iw: 40 }, shelfEls: [] },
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
  Object.assign(ctx, { HEADS: { mate: ['El mate manda'] }, DIA: { fecha: () => '2026-12-16' } });
  vm.runInContext(IMPRENTA_SRC, ctx);
  vm.runInContext(source('effects.js') + '\nglobalThis.ARTE=ARTE; globalThis.CIERRE=CIERRE; globalThis.CAJA=CAJA; globalThis.FX=FX; SND.play=(...args)=>globalThis.sounds.push(args);', Object.assign(ctx, { sounds }));
  ctx.ARTE.listo = () => { readyCalls++; };
  return { ctx, storage, html, board, game, media, timers, vibrations, sounds, Element, advance,
    system(value) { media.matches = value; mediaListeners.forEach(listener => listener({ matches: value })); },
    get ready() { return readyCalls; }, get hudCalls() { return hudCalls; } };
}

const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const counters = h => ({ used: h.ctx.G.used, score: h.ctx.G.score, m: h.ctx.G.m, products: h.ctx.G.box.length });

test('Aventura y Diario esperan a la tarjeta, cuentan 3, 2, 1 y se habilitan al subir la persiana', () => {
  for (const mode of ['av', 'dia']) {
    const h = browser(), before = counters(h); h.ctx.G.mode = mode;
    h.ctx.CIERRE.tapar(); h.advance(4000);
    assert.equal(h.sounds.length, 0); assert.equal(h.ready, 0);
    h.ctx.CIERRE.cuenta(); h.ctx.CIERRE.cuenta();
    assert.equal(h.board.querySelector('.skip-animation'), null);
    for (const number of ['3','2','1']) {
      assert.equal(h.board.querySelector('.num').textContent, number);
      assert.equal(h.ready, 0); assert.equal(h.ctx.G.cuenta, true); h.advance(800);
    }
    assert.equal(h.board.querySelector('.num').textContent, '¡Ya!');
    h.advance(880); assert.equal(h.ready, 0); assert.equal(h.ctx.G.cuenta, true);
    h.advance(40); assert.equal(h.ready, 1); assert.equal(h.ctx.G.cuenta, false); assert.equal(h.board.querySelector('.cierre'), null);
    h.ctx.CIERRE.cuenta(); h.advance(10000); assert.equal(h.ready, 1);
    assert.deepEqual(h.sounds.map(([name]) => name), ['tutorial-paso','tutorial-paso','tutorial-paso','tutorial-ok','persiana-sube']);
    assert.equal(h.ctx.ARTE.skipped(), false); assert.equal(h.ctx.ACCESS.motion, 'system');
    assert.deepEqual(counters(h), before);
  }
});

test('retomar, tutorial y movimiento reducido no intercalan una cuenta regresiva', () => {
  for (const [mode, restoring, reduced] of [['av',true,false],['dia',true,false],['av',false,true],['tut',false,false]]) {
    const h = browser({ reduced }); h.ctx.G.mode = mode;
    h.ctx.CIERRE.tapar(restoring); h.ctx.CIERRE.cuenta();
    assert.equal(h.board.querySelector('.cierre'), null); assert.equal(h.ctx.G.cuenta, false);
    h.advance(4000); assert.equal(h.sounds.length, 0); assert.equal(h.ready, 1);
  }
});

test('omitir antes de la cuenta espera a que termine la tarjeta de la mecánica', () => {
  const h = browser(); h.ctx.CIERRE.tapar();
  assert.equal(h.ctx.CIERRE.skip(), true); assert.equal(h.ready, 0);
  h.ctx.CIERRE.cuenta(); h.ctx.CIERRE.cuenta(); assert.equal(h.ready, 1);
  assert.equal(h.ctx.CIERRE.skip(), false); assert.equal(h.ctx.ARTE.rm(), false);
});

test('la apertura anterior no desbloquea ni anuncia el tablero nuevo', () => {
  const h = browser(); h.ctx.CIERRE.tapar(); h.ctx.CIERRE.cuenta();
  h.advance(100);
  h.ctx.G = { ...h.ctx.G, cuenta: false, used: 9 }; h.ctx.CIERRE.tapar(); h.ctx.CIERRE.cuenta();
  const current = h.board.querySelector('.cierre'); h.advance(121);
  assert.equal(h.ctx.G.cuenta, true); assert.equal(current.isConnected, true); assert.equal(h.ready, 0);
  h.advance(3200); assert.equal(h.ready, 1); assert.equal(h.ctx.G.used, 9);
});

test('omitir el cierre resuelve su espera y elimina polvo e impactos pendientes', async () => {
  const h = browser(); h.ctx.G.over = true; const before = counters(h);
  const closing = h.ctx.CIERRE.bajar('moves'); h.advance(700);
  assert.ok(h.game.querySelector('.polvo'));
  assert.equal(h.ctx.CIERRE.skip(), true); await closing;
  assert.equal(h.game.querySelector('.polvo'), null); assert.equal(h.board.querySelector('.cierre'), null);
  const sounds = h.sounds.length; h.advance(3000); assert.equal(h.sounds.length, sounds);
  assert.equal(h.ctx.CIERRE.skip(), false); assert.deepEqual(counters(h), before);
});

test('al perder la persiana golpea al caer y deja el cartel a la vista antes de la tarjeta', async () => {
  const h = browser(); h.ctx.G.over = true;
  let complete = false;
  const closing = h.ctx.CIERRE.bajar('stuck').then(() => { complete = true; });
  h.advance(660); assert.equal(h.sounds.length, 0);
  h.advance(40); assert.deepEqual(h.sounds.map(([name]) => name), ['persiana-toque']);
  h.advance(800); await settle(); assert.equal(complete, false);
  assert.ok(h.board.querySelector('.cierre-cartel')); assert.equal(h.game.querySelector('.polvo'), null);
  h.advance(200); await closing; assert.equal(complete, true);
});

test('la caja final muestra la última venta en vuelo y funciona aun sin espacio lateral', async () => {
  for (const hidden of [true, false]) {
    const h = browser(); h.ctx.CAJA.reset(); h.ctx.CAJA.el().hidden = hidden;
    h.ctx.CAJA.fly(new h.Element('img'), 'mate'); h.ctx.G.over = true;
    const winning = h.ctx.ARTE.ganar();
    const box = h.game.querySelector('.caja.final');
    assert.ok(box); assert.equal(box.querySelector('.caja-items').children.length, 1);
    h.advance(1000);
    assert.deepEqual(h.sounds.map(([name]) => name), ['persiana-toque','soltar']);
    h.advance(1000); await winning;
    assert.equal(h.ctx.CAJA.el().querySelector('.caja-items').children.length, 1);
  }
});

test('omitir durante un vuelo resuelve ARTE.ganar sin inventar o duplicar la venta', async () => {
  const h = browser(); h.ctx.CAJA.reset(); h.ctx.CAJA.fly(new h.Element('img'), 'mate');
  h.ctx.G.over = true; const before = counters(h), winning = h.ctx.ARTE.ganar();
  assert.equal(h.ctx.G.boxFly, 1); assert.equal(h.ctx.ARTE.skip(), true); assert.equal(h.ctx.ARTE.skip(), false);
  await winning;
  assert.equal(h.ctx.G.boxFly, 0); assert.equal(h.ctx.CAJA.el().querySelector('.caja-items').children.length, 1);
  h.advance(5000); assert.deepEqual(counters(h), before);
  assert.equal(h.board.querySelector('.cierre'), null); assert.equal(h.ctx.ACCESS.motion, 'system');
});

test('omitir el festejo con persiana y caja activas libera todas las esperas', async () => {
  const h = browser(); h.ctx.CAJA.reset(); h.ctx.G.over = true; const before = counters(h);
  const winning = h.ctx.ARTE.ganar(); h.advance(100); await settle();
  assert.ok(h.board.querySelector('.cierre'));
  assert.ok(h.game.querySelector('.caja.final'));
  h.ctx.ARTE.skip(); await winning;
  assert.equal(h.game.querySelector('.caja.final'), null); assert.equal(h.ctx.CAJA.el().style.visibility, '');
  h.advance(5000); assert.deepEqual(counters(h), before);
  assert.equal(h.sounds.some(([name]) => name === 'persiana-toque' || name === 'soltar'), false);
});

test('omitir un resultado bloquea efectos tardíos y un intento nuevo conserva su animación normal', () => {
  const h = browser(); h.ctx.G.over = true; h.ctx.ARTE.skip();
  const soundCount = h.sounds.length;
  h.ctx.FX.win(); h.ctx.FX.star(new h.Element(), 1, 3); h.ctx.FX.medal(new h.Element(), 'gold');
  assert.equal(h.sounds.length, soundCount); assert.equal(h.vibrations.length, 0);
  h.ctx.G = { ...h.ctx.G, over: false }; assert.equal(h.ctx.ARTE.skipped(), false);
  const node = new h.Element(); h.ctx.ARTE.animate(node, [], { duration: 1000 });
  assert.equal(node.getAnimations().length, 1);
});

test('una solicitud vieja no omite ni completa la presentación de otra partida', async () => {
  const h = browser(), old = h.ctx.G; old.over = true;
  const previousWait = h.ctx.ARTE.wait(1000, old);
  h.ctx.G = { ...old }; const current = h.ctx.G, currentWait = h.ctx.ARTE.wait(100, current);
  assert.equal(h.ctx.ARTE.skip(old), false); assert.equal(h.ctx.CIERRE.skip(old), false);
  h.advance(1000);
  assert.equal(await previousWait, false); assert.equal(await currentWait, true); assert.equal(h.ctx.ARTE.skipped(current), false);
});

test('terminar una animación antigua comunica cancelación y no reproduce efectos en la caja nueva', async () => {
  const h = browser(); h.ctx.CAJA.reset(); h.ctx.G.over = true;
  const closing = h.ctx.CIERRE.bajar('win'), jumping = h.ctx.CAJA.toCenter();
  const node = new h.Element(), completions = [];
  h.ctx.ARTE.animate(node, [], { duration: 100 }, cancelled => completions.push(cancelled));
  h.ctx.G = { ...h.ctx.G, box: [], boxFly: 0, used: 0 }; h.ctx.CAJA.reset();
  h.advance(2000); await Promise.all([closing, jumping]);
  assert.deepEqual(completions, [true]); assert.equal(h.ctx.G.box.length, 0); assert.equal(h.ctx.G.boxFly, 0);
  assert.equal(h.sounds.some(([name]) => name === 'soltar' || name === 'persiana-toque'), false);
});

test('omitir y reducir movimiento se pueden combinar sin repetir finalizaciones', async () => {
  const h = browser(); h.ctx.G.over = true;
  const result = h.ctx.ARTE.ganar(); h.ctx.ARTE.skip(); h.ctx.ACCESS.set('motion', 'reduced');
  await result; h.advance(10000);
  assert.equal(h.ready, 0); assert.equal(h.ctx.G.used, 4); assert.equal(h.ctx.G.score, 100);
  assert.equal(h.ctx.CIERRE.skip(), false); assert.equal(h.ctx.ARTE.skip(), false);
});

