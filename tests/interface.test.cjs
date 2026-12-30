const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../src/board.js'), 'utf8');
const section = (a, b) => source.slice(source.indexOf(a), source.indexOf(b, source.indexOf(a)));
function controls(mode, limited = true) {
  const elements = new Map();
  const element = key => {
    if (!elements.has(key)) elements.set(key, { dataset: {}, classList: { toggle() {} }, attributes: {}, setAttribute(k, v) { this.attributes[k] = v; } });
    return elements.get(key);
  };
  const context = vm.createContext({ G: { mode, hints: 1, undos: 3, hist: [], lock: new Set(), L: { seconds: 60 }, used: 0, elapsedMs:0 },
    $: element, limitado: () => mode === 'av' && limited, ADS: false, AYUDA: {}, UNDO_ICO: '', HINT_ICO: '', KE: { BOX: 'caja', WILD: 'caramelo' } });
  vm.runInContext(section('function ayudasHud()', '\nconst isOpen'), context);
  return { context, element, render: () => context.ayudasHud() };
}
test('Pista y Deshacer conservan sus etiquetas y cantidades durante una venta', () => {
  const h = controls('av'), g = h.context.G;
  g.hist.push({}); h.render();
  const labels = () => ['#btnUndo', '#btnHint'].map(key => h.element(key).innerHTML);
  const initial = labels();
  assert.match(initial[0], /Deshacer: <b>3<\/b>/);
  assert.match(initial[1], /Pistas: <b id="hHints">1<\/b>/);
  assert.deepEqual(['#btnUndo','#btnHint'].map(key=>h.element(key).attributes['aria-label']), ['Deshacer','Pista']);
  g.lock.add(0); h.render();
  assert.deepEqual(labels(), initial);
  assert.ok(h.element('#btnUndo').disabled && h.element('#btnHint').disabled);
  g.lock.clear(); h.render();
  assert.ok(!h.element('#btnUndo').disabled && !h.element('#btnHint').disabled);
});

test('la primera confirmación de cada ayuda explica el costo de su modalidad', () => {
  const flow = fs.readFileSync(path.join(__dirname, '../src/flow.js'), 'utf8');
  for (const mode of ['av', 'dia']) {
    const h = controls(mode), dialogs = [];
    h.context.modal = html => dialogs.push(html);
    vm.runInContext(flow.slice(flow.indexOf('function confirmUndo()'),flow.indexOf('function confirmRetry()')),h.context);
    h.context.confirmHint(); h.context.confirmUndo();
    assert.match(dialogs[0],mode==='av' ? /no descuenta segundos/ : /cuesta 100 puntos/);
    assert.match(dialogs[1],/reloj conserva el tiempo/);
    assert.equal(h.context.G.used,0); assert.equal(h.context.G.hints,1);
  }
});

test('el Diario permite deshacer tras una jugada y muestra el saldo sin mensajes extra en Pista', () => {
  const h = controls('dia'), c = h.context, g = c.G, meter = { querySelectorAll: () => [], setAttribute() {} };
  for (const key of ['#hScoreBox', '#hLvlBox']) h.element(key).parentNode = { classList: { toggle() {} } };
  h.element('#hBar').style = {};
  Object.assign(g, { sh: [], total: 0, score: 0, pen: 100 });
  Object.assign(c, { popNum() {}, VIDAS: { pintar() {} }, clockHud() {} });
  c.$ = key => key === '.bar' ? meter : h.element(key);
  vm.runInContext(section('function hud()', '\n// Deshacer y Pista:'), c);
  c.hud();
  assert.equal(h.element('#btnUndo').disabled,true);
  g.hist.push({}); g.used = 1;
  for (const score of [0, 60, 99, 100, 130]) {
    g.score = score; c.hud();
    assert.equal(Number(h.element('#hScore').textContent), score - 100);
    assert.equal(g.score, score); assert.equal(g.pen, 100);
    assert.equal(h.element('#btnUndo').innerHTML, '<span class="lbl">Deshacer</span>');
    assert.ok(!h.element('#btnUndo').disabled);
    assert.doesNotMatch(h.element('#btnHint').innerHTML, /por descontar|action-cost|Repetir pista/);
  }
  g.over = true; g.score = 90; c.hud();
  assert.equal(Number(h.element('#hScore').textContent),90, 'Después de liquidar no se descuenta otra vez');
});

test('el cierre, una búsqueda, las pistas agotadas o una recuperación bloquean otra pista', () => {
  for (const state of [{finishing:true}, {hintPending:true}, {hints:0}, {resumeReplay:true}, {cuenta:true}, {over:true}]) {
    const h=controls('av');
    Object.assign(h.context.G,{paidHint:{mv:[1,2,3,0]},hist:[{}]},state);
    h.render();
    assert.ok(h.element('#btnHint').disabled);
    assert.doesNotMatch(h.element('#btnHint').innerHTML,/Repetir pista|Última jugada/);
    if(state.resumeReplay||state.cuenta||state.over) {
      assert.ok(h.element('#btnUndo').disabled); assert.ok(h.element('#btnRetry').disabled);
    }
  }
});

test('la persiana suena al tocarla y los productos tapados no se pueden tomar ni revelar', () => {
  const h=controls('av'), events=[], sounds=[];
  Object.assign(h.context,{ LOG:(name,data)=>events.push({name,data}), SND:{play:key=>sounds.push(key)} });
  Object.assign(h.context.G,{m:1,sh:[{k:3},{k:0}]});
  vm.runInContext(section('const movable =', 'function moveCoordinate(')+section('function reportProduct(', 'let dropPreview'),h.context);
  for (const [i,layer,t] of [[0,0,'mate'],[1,1,'mate'],[1,0,'caja'],[1,0,'caramelo']])
    assert.equal(h.context.reportProduct(i,layer,{t}),true);
  assert.equal(h.context.reportProduct(1,0,{t:'mate'}),false);
  assert.deepEqual(sounds,['persiana-toque']);
  assert.doesNotMatch(JSON.stringify(events),/mate/);
  assert.equal(h.context.G.used,0);
});
test('desenvolver actualiza producto e imagen sin depender de terminar una animación', () => {
  const image = { animate() { throw Error('No debe animar en modo reducido.'); } }, element = { querySelector: () => image, dataset: {}, classList: { remove() {} } };
  const context = vm.createContext({ cintaAlDia() {}, MOTION: { reduced: () => true }, SND: { play() {} }, els: new Map([[1, element]]), SPR: t => t + '.webp', nameOf: t => t });
  vm.runInContext(section('function unwrap(', '\nfunction burst('), context);
  const item = { id: 1, t: 'mate', w: true }; context.unwrap(item);
  assert.equal(item.w, false); assert.equal(image.src, 'mate.webp'); assert.equal(image.alt, 'mate'); assert.equal(element.dataset.t, 'mate');
});

test('la ayuda de una mecánica nueva se ofrece antes de empezar la cuenta', () => {
  const calls = [], game = { mode:'av', L:{ n:10 } };
  const context = vm.createContext({
    G: game, TUT:{ explainMechanics(level, next) { calls.push(level); assert.equal(next, context.showTapa); return true; } },
    CIERRE:{ cuenta() { assert.fail('La explicación conserva el tablero en pausa'); } }
  });
  vm.runInContext(section('function showTapa()', 'function layout()'),context);
  context.showTapa();
  assert.deepEqual(calls,[game.L]);
});
test('el consejo permanece visible como texto, sin Ver regla ni controles para plegarlo', () => {
  const flow = fs.readFileSync(path.join(__dirname, '../src/flow.js'), 'utf8'), made = [], mounted = [];
  const start = flow.indexOf('function showTip()'), end = flow.indexOf('\nfunction hideTip()', start);
  const context = vm.createContext({ G: { tip: 'Juntá tres productos iguales.' }, hideTip() {}, tipEl: null,
    $: () => ({ appendChild: e => mounted.push(e) }), document: { createElement(tag) { const el = { tag, children: [], append(...children) { this.children.push(...children); } }; made.push(el); return el; } } });
  vm.runInContext(flow.slice(start, end), context); context.showTip();
  assert.equal(made.filter(e => e.tag === 'button').length, 0); assert.equal(mounted.length, 1);
  const texto = e => typeof e === 'string' ? e : e.textContent ?? e.children.map(texto).join('');
  assert.equal(texto(mounted[0].children[0]), context.G.tip); assert.notEqual(mounted[0].children[0].hidden, true);
});
