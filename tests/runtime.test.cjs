/* Smoke de inicialización del bundle real. DOM mínimo: no reemplaza la prueba visual. */
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { build } = require('../scripts/build.cjs');

function browser(search) {
  const nodes = new Map(), local = new Map(), listeners = new Map();
  let document;
  class Element {
    constructor(tag = 'div', attrs = '') {
      this.tagName = tag.toUpperCase(); this.children = []; this.attributes = new Map();
      this.style = { setProperty() {}, removeProperty() {} }; this.dataset = {};
      this.hidden = false; this.disabled = false; this.isConnected = true; this.offsetWidth = 360; this.offsetHeight = 640;
      this.clientWidth = 360; this.clientHeight = 640; this.scrollHeight = 640;
      const classes = new Set();
      this.classList = { add: (...cs) => cs.forEach(c => classes.add(c)), remove: (...cs) => cs.forEach(c => classes.delete(c)), contains: c => classes.has(c), toggle(c, f = !classes.has(c)) { f ? classes.add(c) : classes.delete(c); return f; } };
      for (const m of attrs.matchAll(/([\w-]+)="([^"]*)"/g)) this.setAttribute(m[1], m[2]);
    }
    setAttribute(k, v) { this.attributes.set(k, String(v)); if (k === 'id') { this.id = String(v); nodes.set(this.id, this); } if (k === 'class') String(v).split(/\s+/).filter(Boolean).forEach(c => this.classList.add(c)); }
    getAttribute(k) { return this.attributes.get(k) ?? null; }
    hasAttribute(k) { return this.attributes.has(k); }
    removeAttribute(k) { this.attributes.delete(k); }
    set innerHTML(value) {
      this.html = value; this.children = [];
      for (const m of String(value).matchAll(/<([\w-]+)\b([^>]*)>/g)) {
        const child = new Element(m[1], m[2]); child.parentNode = this; this.children.push(child);
      }
    }
    get innerHTML() { return this.html || ''; }
    get firstChild() { return this.children[0] || null; }
    get firstElementChild() { return this.firstChild; }
    get lastElementChild() { return this.children.at(-1) || null; }
    appendChild(e) { this.children.push(e); e.parentNode = this; return e; }
    append(...items) { items.forEach(e => this.appendChild(e)); }
    insertAdjacentHTML(_position, value) { this.innerHTML += value; }
    querySelector(s) {
      if (s === '[role="dialog"]') return this.children.find(e => e.getAttribute('role') === 'dialog') || null;
      if (s === 'h1, h2') return this.children.find(e => e.tagName === 'H1' || e.tagName === 'H2') || null;
      return document.querySelector(s);
    }
    querySelectorAll() { return []; }
    closest() { return null; }
    contains(e) { return e === this || this.children.includes(e); }
    focus() { document.activeElement = this; }
    addEventListener() {}
    remove() { this.isConnected = false; }
    scrollIntoView() {}
    getClientRects() { return this.hidden ? [] : [this.getBoundingClientRect()]; }
    getBoundingClientRect() { return { x: 0, y: 0, top: 0, left: 0, right: 360, bottom: 640, width: 360, height: 640 }; }
  }
  const html = build();
  for (const m of html.matchAll(/<([\w-]+)\b([^>]*\bid="[^"]+"[^>]*)>/g)) new Element(m[1], m[2]);
  const body = new Element('body'), head = new Element('head');
  document = {
    body, head, hidden: false, activeElement: body, documentElement: new Element('html'),
    createElement: tag => new Element(tag),
    querySelector(s) { if (s.startsWith('#')) return nodes.get(s.slice(1)) || null; return [...nodes.values()].find(e => s.startsWith('.') && e.classList.contains(s.slice(1))) || new Element(); },
    querySelectorAll() { return []; },
    addEventListener(name, fn) { listeners.set(name, fn); }
  };
  const storage = { getItem: k => local.get(k) ?? null, setItem: (k, v) => local.set(k, String(v)), removeItem: k => local.delete(k) };
  const context = vm.createContext({
    console, document, localStorage: storage, sessionStorage: storage,
    location: { search, hostname: 'localhost', protocol: 'http:', href: 'http://localhost/' + search },
    URL, URLSearchParams, AbortSignal, Blob, Date, Math, performance: { now: () => 0, getEntriesByType: () => [] },
    innerWidth: 360, innerHeight: 640, devicePixelRatio: 1, navigator: { hardwareConcurrency: 4 },
    matchMedia: q => ({ matches: q.includes('prefers-reduced-motion'), addEventListener() {} }),
    getComputedStyle: () => ({ getPropertyValue: () => '0' }),
    requestAnimationFrame() {}, cancelAnimationFrame() {}, setTimeout() { return 1; }, clearTimeout() {}, setInterval() { return 1; }, clearInterval() {},
    MutationObserver: class { observe() {} },
    fetch: async () => ({ ok: true, headers: { get: () => null }, json: async () => ({ found: false }) }),
    addEventListener(name, fn) { listeners.set(name, fn); }
  });
  context.window = context; context.self = context; context.top = context;
  for (const [i, script] of [...html.matchAll(/<script(?![^>]*type=)[^>]*>([\s\S]*?)<\/script>/g)].entries()) vm.runInContext(script[1], context, { filename: 'runtime-script-' + i + '.js', timeout: 2000 });
  return { context, local, nodes };
}

test('el HTML completo inicializa en modo local con todos los módulos actuales', () => {
  const { context } = browser('');
  const game = context.__kiosco;
  assert.ok(game); assert.equal(game.PROC.MAX, 80); assert.equal(game.VIDAS.n, 3);
  assert.equal(typeof game.TUT.help, 'function'); assert.equal(game.APP.app, false);
});

test('el HTML completo inicializa con cuenta y conserva el contrato de la App', async () => {
  const { context } = browser('?date=2026-12-16&userId=cuenta-de-prueba&cfg=1');
  await new Promise(resolve => setImmediate(resolve));
  const game = context.__kiosco;
  assert.ok(game.APP.app); assert.equal(game.APP.userId, 'cuenta-de-prueba');
  assert.equal(game.VIDAS.n, 10); assert.equal(game.PROC.MAX, 80);
});
