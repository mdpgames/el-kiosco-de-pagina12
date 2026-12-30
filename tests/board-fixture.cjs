'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const KE = require('../src/engine.js');
const source = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');
const boardCode = source('board.js');
function part(text, a, b) { const start = text.indexOf(a), end = text.indexOf(b, start); assert.ok(start >= 0 && end > start); return text.slice(start, end); }

function harness({ belt = false } = {}) {
  const nodes = new Map(), timers = new Map(), events = [];
  let timerId = 0;
  const document = { hidden: false, addEventListener() {} };
  class Element {
    constructor(tag = 'div', id) {
      this.tagName = tag; this.children = []; this.dataset = {}; this.style = {}; this.attrs = {}; this.listeners = {};
      this.hidden = false; this.isConnected = true; this.classes = new Set();
      this.classList = { add: x => this.classes.add(x), remove: x => this.classes.delete(x), contains: x => this.classes.has(x), toggle: (x, on) => on ? this.classes.add(x) : this.classes.delete(x) };
      if (id) this.id = id;
    }
    set id(value) { this._id = value; nodes.set(value, this); } get id() { return this._id; }
    set className(value) { this.classes = new Set(value.split(' ')); }
    appendChild(e) { this.children.push(e); e.parent = this; return e; }
    closest(selector) { return selector === '.it' && this.it ? this : null; }
    getBoundingClientRect() { return { left:0, top:0 }; }
    setPointerCapture() {}
    addEventListener(key, fn) { this.listeners[key] = fn; }
  }
  for (const id of ['board', 'game', 'modal', 'app', 'beltbar']) new Element('div', id);
  nodes.get('board').clientHeight = 320;
  nodes.get('modal').classList.add('off');
  const make = (id, t, w = false) => ({ id, t, w });
  const sh = [
    { f: [make(0, 'mate', true), make(1, 'sifon'), null], b: [[make(8, 'secreto-atras'), null, null]], k: 0 },
    { f: [make(2, 'radio'), make(3, 'radio'), null], b: [], k: 0 },
    { f: [null, null, null], b: [], k: 0 },
    { f: [make(4, 'secreto-persiana'), null, null], b: [], k: 3 }
  ];
  if (belt) sh.push({ f: [make(5, 'mate'), null, null], b: [], k: 0, belt: true }, { f: [make(6, 'radio'), null, null], b: [], k: 0, belt: true });
  const rows = sh.map(() => { const row = new Element(); nodes.get('board').appendChild(row); return row; });
  const els = new Map();
  sh.forEach((row, i) => row.f.forEach((it, s) => { if (it) { const el = new Element(); Object.assign(el, { it, shelf: i, slot: s, layer: 0, lx: 0 }); els.set(it.id, el); } }));
  const G = { n: 1, mode: 'av', proc: true, sh, shelfEls: rows, nReg: 4, nb: belt ? 2 : 0,
    L: { cols: 2, rows: 2, seconds: 90, par: 10 }, m: 0, g: 0, used: 0, elapsedMs: 0, score: 0, hints: 3, hist: [], lock: new Set(), off: 0, sel: null,
    geo: { W: 320, clip: 0, fondo: 5, iw: 30, vw: 29, ih: 45, pad: 1, plank: 10, shelfW: 92, shelfH: 80, ox: 8, oy: 8, gx: 16, gy: 20, sp: 106, loop: 532, beltY: 210, peek: .34 } };
  const context = vm.createContext({
    G, BELT: null, document, els, KE, AD: { on: false }, Z:1, addEventListener() {}, setInterval() {}, performance: { now: () => 0 },
    $: selector => nodes.get(selector.slice(1)), nameOf: t => t, cnt: list => list.filter(Boolean).length,
    MOTION: { reduced: () => false },
    setTimeout: fn => { timers.set(++timerId, fn); return timerId; }, clearTimeout: id => timers.delete(id),
    LOG(name, data) { events.push({name,data}); }, clearHint() {}, render() {}, layout() {},
    SND: { play() {} }, FX: { cands() {}, land() {}, nope() {} }, TUT: { allow: () => true },
    snap: () => ({ used: G.used }), checkEnd() {}, requestAnimationFrame() {},
    wait: () => Promise.resolve(), resolveShelf: () => Promise.resolve()
  });
  const helpers = part(boardCode, 'function shelfRect(', '\nfunction elFor(') +
    part(boardCode, 'function cartVisible(', '\nfunction render(') +
    part(boardCode, 'let cintaAtrasada =', '// bucle de la rotativa') +
    part(boardCode, 'const isOpen =', '\nasync function resolveShelf(') +
    part(source('effects.js'), 'function compact()', '\nfunction checkEnd(');
  vm.runInContext(source('clock.js') + '\n' + helpers + source('belt.js'), context);
  function point(i, s) {
    const pos = context.slotXY(i, s, 0);
    return { clientX: pos.x + G.geo.vw / 2, clientY: pos.y + G.geo.ih / 2 };
  }
  function pointer(type, i, s, options = {}) {
    const board = nodes.get('board');
    const target = els.get(G.sh[i].f[s]?.id) || board;
    return board.listeners[type]({ pointerId:1, pointerType:'touch', button:0, target, ...point(i,s), ...options });
  }
  function tap(i, s) { pointer('pointerdown',i,s); return pointer('pointerup',i,s); }
  return { c: context, G, nodes, rows, Element, events, pointer, tap };
}

module.exports={harness,source,part};
