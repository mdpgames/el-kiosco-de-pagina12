'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../src/scrolling.js'), 'utf8');

function browser() {
  const documentEvents = new Map(), windowEvents = new Map(), observers = [], timers = new Map();
  let timerId = 0;
  class Node {
    constructor(tag = 'div', { id = '', classes = [], parent = null, attrs = {} } = {}) {
      this.tagName = tag.toUpperCase(); this.id = id; this.parentElement = parent; this.attrs = attrs;
      const tokens = new Set(classes);
      this.classList = { add: k => tokens.add(k), remove: k => tokens.delete(k), contains: k => tokens.has(k) };
      this.isConnected = true; this.clientWidth = this.offsetWidth = 100; this.clientHeight = this.offsetHeight = 100;
      this.scrollWidth = 100; this.scrollHeight = 400; this.scrollLeft = 0; this.scrollTop = 100; this.scale = 1;
      this.style = { display: 'block', visibility: 'visible', overflowX: 'hidden', overflowY: 'auto' };
      this.captureCalls = []; this.releaseCalls = []; this.captured = new Set();
    }
    matches(selectors) {
      return selectors.split(',').some(selector => {
        const s = selector.trim();
        if (s === '#modal>.card' || s === '#modal>.tapa') return this.parentElement?.id === 'modal' && this.classList.contains(s.slice(8));
        if (s.startsWith('#')) return this.id === s.slice(1);
        if (s.startsWith('.')) return this.classList.contains(s.slice(1));
        const attr = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(s);
        if (attr) return Object.hasOwn(this.attrs, attr[1]) && (attr[2] === undefined || this.attrs[attr[1]] === attr[2]);
        return this.tagName === s.toUpperCase();
      });
    }
    closest(selector) { for (let node = this; node; node = node.parentElement) if (node.matches(selector)) return node; return null; }
    getClientRects() { return this.isConnected && this.style.display !== 'none' ? [this.getBoundingClientRect()] : []; }
    getBoundingClientRect() { return { width: this.offsetWidth * this.scale, height: this.offsetHeight * this.scale }; }
    setPointerCapture(id) { if (this.throwCapture) throw Error('capture unavailable'); this.captureCalls.push(id); this.captured.add(id); }
    hasPointerCapture(id) { return this.captured.has(id); }
    releasePointerCapture(id) { this.releaseCalls.push(id); this.captured.delete(id); if (this.throwRelease) throw Error('node removed'); }
  }
  const root = new Node('html'), body = new Node('body', { parent: root }), modal = new Node('div', { id: 'modal', parent: body });
  function panel(kind = 'mapScroll') {
    return new Node('div', kind === 'card' || kind === 'tapa' ? { classes: [kind], parent: modal } : { id: kind, parent: body });
  }
  const add = (map, type, fn, options) => { if (!map.has(type)) map.set(type, []); map.get(type).push({ fn, capture: options === true || !!options?.capture }); };
  const document = { hidden: false, documentElement: root, addEventListener: (type, fn, options) => add(documentEvents, type, fn, options) };
  const boardDrag = { owner: 'board', moved: false };
  const c = vm.createContext({ document, getComputedStyle: node => node.style, drag: boardDrag,
    addEventListener: (type, fn, options) => add(windowEvents, type, fn, options),
    MutationObserver: class {
      constructor(fn) { this.fn = fn; this.active = false; observers.push(this); }
      observe() { this.active = true; } disconnect() { this.active = false; }
    },
    setTimeout(fn) { timers.set(++timerId, fn); return timerId; }, clearTimeout: id => timers.delete(id) });
  vm.runInContext(source, c);
  function fire(type, values = {}, window = false) {
    const event = { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, isPrimary: true,
      clientX: 0, clientY: 0, detail: 1, defaultPrevented: false, stopped: false,
      preventDefault() { this.defaultPrevented = true; }, stopImmediatePropagation() { this.stopped = true; }, ...values };
    const listeners = [...((window ? windowEvents : documentEvents).get(type) || [])].sort((a, b) => +b.capture - +a.capture);
    for (const listener of listeners) { listener.fn(event); if (event.stopped) break; }
    return event;
  }
  return { c, Node, root, body, modal, panel, fire, document, boardDrag,
    mutate(fn) { fn(); for (const observer of observers) if (observer.active) observer.fn(); } };
}

test('el mapa continuo sitúa el barrio actual al inicio del panel con un margen de seis píxeles', () => {
  const h = browser(), map = vm.runInContext('MAP_SCROLL', h.c);
  const box = { scrollTop: 0, clientHeight: 300, offsetHeight: 300, clientTop: 0,
    getBoundingClientRect: () => ({ top: 80, height: 450 }) };
  const item = (top, height) => ({ closest: () => null, getBoundingClientRect: () => ({ top: 80 + (top - box.scrollTop) * 1.5, height: height * 1.5 }) });
  const current = item(410, 188); current.nextElementSibling = item(610, 48);
  map.place(box, current, null);
  assert.equal(box.scrollTop, 404);
  const first = item(2, 188); first.nextElementSibling = item(202, 48);
  map.place(box, first, null);
  assert.equal(box.scrollTop, 0, 'el primer barrio no puede desplazar el panel por encima del inicio');
  first.querySelector = selector => selector === '.lvl[aria-current="step"]' ? item(220, 84) : null;
  map.place(box, first, null);
  assert.equal(box.scrollTop, 12, 'si la segunda fila no cabe, deja visible la ficha actual');
});

test('el mapa muestra también el barrio anterior sólo si caben ambos barrios y el margen siguiente', () => {
  const h = browser(), map = vm.runInContext('MAP_SCROLL', h.c);
  const box = { scrollTop: 0, clientHeight: 412, offsetHeight: 412, clientTop: 0,
    getBoundingClientRect: () => ({ top: 50, height: box.offsetHeight * 1.5 }) };
  const area = (top, height) => ({ getBoundingClientRect: () => ({ top: 50 + (top - box.scrollTop) * 1.5, height: height * 1.5 }) });
  const current = area(410, 188); current.previousElementSibling = area(210, 188);
  map.place(box, current, null); assert.equal(box.scrollTop, 204);
  box.clientHeight--; box.offsetHeight--;
  map.place(box, current, null); assert.equal(box.scrollTop, 404);
});

test('al volver de un nivel el mapa recupera el ancla y su foco pese a un cambio de escala', () => {
  const h = browser(), map = vm.runInContext('MAP_SCROLL', h.c);
  let groupTop = 200, scale = 1, restored = null;
  const group = { dataset: { barrio: '3' }, getBoundingClientRect: () => ({ top: (groupTop - box.scrollTop) * scale, height: 188 * scale }) };
  const previous = { dataset: { n: '38' }, closest: () => group };
  const replacement = { disabled: false, getClientRects: () => [{}], focus: options => { restored = options; } };
  const box = { clientHeight: 250, offsetHeight: 250, clientTop: 0, scrollTop: 240,
    getBoundingClientRect: () => ({ top: 0, height: 250 * scale }), contains: active => active === previous,
    querySelector: selector => selector === '.journey-barrio[data-barrio="3"]' ? group : selector === '.lvl[data-n="38"]' ? replacement : null };
  h.document.activeElement = previous;
  const anchor = map.capture(box, previous);
  groupTop = 310; scale = 1.5; box.scrollTop = 0;
  map.place(box, group, anchor);
  assert.equal(box.scrollTop, 350);
  assert.equal(restored.preventScroll, true);
});

test('los cuatro paneles se desplazan desde el fondo a 6 px, capturan al mover y sólo suprimen el click posterior al pan', () => {
  for (const kind of ['mapScroll', 'card', 'tapa', 'dbg']) {
    const h = browser(), node = h.panel(kind), text = new h.Node('p', { parent: node });
    assert.equal(h.fire('pointerdown', { target: text }).defaultPrevented, false);
    assert.equal(h.fire('pointermove', { target: text, clientY: -5.9 }).defaultPrevented, false);
    assert.equal(node.scrollTop, 100); assert.equal(node.captureCalls.length, 0);
    assert.equal(h.fire('pointermove', { target: text, clientY: -6 }).defaultPrevented, true);
    assert.equal(node.scrollTop, 106); assert.deepEqual(node.captureCalls, [1]);
    h.fire('pointermove', { target: node, clientY: -36 }); assert.equal(node.scrollTop, 136);
    assert.equal(h.fire('pointerup', { target: node, clientY: -36 }).defaultPrevented, true);
    assert.deepEqual(node.releaseCalls, [1]);
    h.fire('lostpointercapture', { target: node });
    const click = h.fire('click', { target: node }); assert.equal(click.defaultPrevented, true); assert.equal(click.stopped, true);
    h.fire('pointerdown', { target: text }); h.fire('pointerup', { target: text });
    assert.equal(h.fire('click', { target: text }).defaultPrevented, false, 'un toque sin mover conserva el click');
    assert.equal(h.c.drag, h.boardDrag); assert.equal(h.boardDrag.moved, false);
  }
});

test('botones, campos, enlaces, summary, labels, editables y tablero conservan sus gestos y clicks', () => {
  for (const control of [{ tag: 'button' }, { tag: 'input' }, { tag: 'select' }, { tag: 'textarea' }, { tag: 'a' },
    { tag: 'summary' }, { tag: 'label' }, { attrs: { role: 'button' } }, { attrs: { contenteditable: 'true' } },
    { attrs: { contenteditable: 'false' } }, { id: 'board' }]) {
    const h = browser(), node = h.panel(), interactive = new h.Node(control.tag || 'div', { parent: node, ...control }), target = new h.Node('span', { parent: interactive });
    h.fire('pointerdown', { target }); const move = h.fire('pointermove', { target, clientY: -60 }); h.fire('pointerup', { target });
    assert.equal(node.scrollTop, 100); assert.equal(move.defaultPrevented, false); assert.equal(node.captureCalls.length, 0);
    assert.equal(h.fire('click', { target }).defaultPrevented, false);
  }
});

test('touch, lápiz, rueda, botón secundario y paneles sin overflow desplazable siguen nativos', () => {
  for (const pointer of [{ pointerType: 'touch' }, { pointerType: 'pen' }, { pointerType: '' }, { button: 2 }, { isPrimary: false }]) {
    const h = browser(), node = h.panel();
    h.fire('pointerdown', { target: node, ...pointer });
    assert.equal(h.fire('pointermove', { target: node, clientY: -80, ...pointer }).defaultPrevented, false);
    assert.equal(node.scrollTop, 100); assert.equal(node.captureCalls.length, 0);
    assert.equal(h.fire('wheel', { target: node, deltaY: 80 }).defaultPrevented, false);
  }
  for (const hidden of ['fit', 'overflowHidden', 'off', 'hidden']) {
    const h = browser(), node = h.panel();
    if (hidden === 'fit') node.scrollHeight = node.clientHeight;
    if (hidden === 'overflowHidden') node.style.overflowY = 'hidden';
    if (hidden === 'off') node.classList.add('off');
    if (hidden === 'hidden') node.attrs.hidden = '';
    h.fire('pointerdown', { target: node }); assert.equal(h.fire('pointermove', { target: node, clientY: -30 }).defaultPrevented, false);
    assert.equal(node.scrollTop, 100); assert.equal(node.captureCalls.length, 0);
  }
});

test('la escala visual conserva el umbral CSS, respeta ambos ejes y sus límites sin seguir otro puntero', () => {
  const h = browser(), node = h.panel('card'); node.scale = 2; node.style.overflowX = 'auto'; node.scrollWidth = 400; node.scrollLeft = 50;
  h.fire('pointerdown', { target: node }); h.fire('pointermove', { target: node, clientX: 5.9 }); assert.equal(node.scrollLeft, 50);
  h.fire('pointermove', { target: node, clientX: 6 }); assert.equal(node.scrollLeft, 47);
  h.fire('pointermove', { target: node, pointerId: 2, clientX: -500, clientY: -500 });
  assert.equal(node.scrollLeft, 47); assert.equal(node.scrollTop, 100);
  h.fire('pointerup', { target: node, pointerId: 2 }); assert.equal(node.releaseCalls.length, 0);
  h.fire('pointermove', { target: node, clientX: 20, clientY: -20 }); assert.equal(node.scrollLeft, 40); assert.equal(node.scrollTop, 110);
  h.fire('pointermove', { target: node, clientX: -2000, clientY: 2000 }); assert.equal(node.scrollLeft, 300); assert.equal(node.scrollTop, 0);
  h.fire('pointerup', { target: node }); assert.deepEqual(node.releaseCalls, [1]);
});

test('reemplazar, ocultar o cerrar el panel, perder foco y cancelar el puntero detienen el pan anterior', () => {
  for (const why of ['replace', 'off', 'hidden', 'blur', 'visibility', 'cancel', 'lost']) {
    const h = browser(), node = h.panel('card');
    h.fire('pointerdown', { target: node }); h.fire('pointermove', { target: node, clientY: -20 }); assert.equal(node.scrollTop, 120);
    if (why === 'replace') h.mutate(() => { node.isConnected = false; node.throwRelease = true; h.panel('card'); });
    if (why === 'off') h.mutate(() => h.modal.classList.add('off'));
    if (why === 'hidden') h.mutate(() => { node.attrs.hidden = ''; });
    if (why === 'blur') h.fire('blur', {}, true);
    if (why === 'visibility') { h.document.hidden = true; h.fire('visibilitychange'); }
    if (why === 'cancel') h.fire('pointercancel', { target: node });
    if (why === 'lost') h.fire('lostpointercapture', { target: node });
    const move = h.fire('pointermove', { target: node, clientY: -90 }); h.fire('pointerup', { target: node });
    assert.equal(node.scrollTop, 120, why); assert.equal(move.defaultPrevented, false, why);
    assert.equal(h.fire('click', { target: node }).defaultPrevented, false, why); assert.deepEqual(node.releaseCalls, [1]);
  }
});

test('fallar la captura no bloquea la página y la guarda no roba clicks de controles, teclado ni gestos nuevos', () => {
  const h = browser(), node = h.panel('dbg'); node.throwCapture = true;
  h.fire('pointerdown', { target: node }); h.fire('pointermove', { target: node, clientY: -40 });
  assert.equal(node.scrollTop, 140); h.fire('pointerup', { target: node }); assert.equal(node.releaseCalls.length, 0);
  assert.equal(h.fire('click', { target: node, detail: 0 }).defaultPrevented, false);
  const button = new h.Node('button', { parent: node });
  h.fire('pointerdown', { target: node }); h.fire('pointermove', { target: node, clientY: -20 }); h.fire('pointerup', { target: node });
  assert.equal(h.fire('click', { target: button }).defaultPrevented, false);
  h.fire('pointerdown', { target: node }); h.fire('pointermove', { target: node, clientY: -20 }); h.fire('pointerup', { target: node });
  h.fire('pointerdown', { target: button }); assert.equal(h.fire('click', { target: button }).defaultPrevented, false);
  h.fire('pointerdown', { target: node }); h.fire('pointermove', { target: node, clientY: -20 }); h.fire('pointerup', { target: node });
  assert.equal(h.fire('click', { target: h.panel() }).defaultPrevented, false);
});
