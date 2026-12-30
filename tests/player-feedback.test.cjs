const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = name => fs.readFileSync(require('node:path').join(__dirname, '../src', name), 'utf8');
const flow = source('flow.js');
const section = (a, b) => flow.slice(flow.indexOf(a), flow.indexOf(b, flow.indexOf(a)));
function hints(mode = 'av') {
  const button = {}, timers = [], marks = [], speech = [], charges = [];
  const state = { m: 0, sh: [{ f: ['mate', null, null], b: [], k: 0 }, { f: [null, 'mate', 'mate'], b: [], k: 0 }] };
  let now = 0;
  const G = { mode, hints: 1, hintOk: true, hintAds: 0, used: 0, elapsedMs:0, pen: 0, lock: new Set(), L: { seconds: 60 },
    sh: state.sh.map(x => ({ ...x, f: x.f.map(t => t ? { t } : null) })) };
  const c = vm.createContext({ G, ADS: false, limitado: () => false, AD: { on: false },
    $: s => s === '#btnHint' ? button : { classList: { contains: () => s === '#modal' } },
    document: { querySelectorAll: () => [], addEventListener() {} }, compact: () => state, KE: require('../src/engine.js'),
    performance: {now:()=>now}, addEventListener() {}, setInterval() {},
    clearSel() {}, hud() {}, ayudasHud() {}, LOG() {}, bumpEl() {}, confirmHint() { throw Error('No corresponde confirmar'); },
    HINTS: { cancel() {}, prepare(s, budget, repeat, current, done) { done(repeat || [0,0,1,0]); } },
    SND: { play() {} }, A11Y: { say: t => speech.push(t) }, VIDAS: { enCurso: () => charges.push(1) },
    DIA: { guardar() {} }, floatText() {}, setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimeout() {} });
  vm.runInContext(source('clock.js')+'\n'+section('let hintTimer =', 'let tipEl ='), c);
  c.showMove = mv => marks.push([...mv]);
  return { c, G, state, marks, speech, charges, button, pay() { button.onclick(); now += 3000; timers.find(t => t.ms === 30).fn(); } };
}
test('la pista de Aventura pausa el reloj durante la búsqueda y consume una sola ayuda', () => {
  const h=hints(); Object.assign(h.G,{hints:2,used:30,elapsedMs:53000,tickAt:0}); h.pay(); h.button.onclick();
  assert.equal(h.G.hints,1); assert.equal(h.G.used,30); assert.equal(h.charges.length,0);assert.deepEqual(h.marks,[[0,0,1,0]]);
  assert.equal(h.G.elapsedMs,53000);assert.equal(h.G.tickAt,3000);
});
test('al Diario le cuesta 100 puntos y ninguna jugada', () => {
  const h=hints('dia'); h.pay(); assert.equal(h.G.pen,100);assert.equal(h.G.used,0);assert.equal(h.charges.length,0);
});
test('no hay pista de Aventura si ya se terminó el tiempo', () => {
  const h=hints(); h.G.elapsedMs=h.G.L.seconds*1000;h.button.onclick();assert.ok(!h.G.hintPending);assert.equal(h.G.hints,1);assert.deepEqual(h.marks,[]);
});
test('si la búsqueda no encuentra una solución se conserva la pista', () => {
  const h=hints(); h.c.HINTS.prepare=(s,b,r,k,done)=>{assert.ok(b>=64);done(null)};h.pay();assert.equal(h.G.hints,1);assert.equal(h.G.used,0);assert.deepEqual(h.marks,[]);
});
test('no se publica una pista si el tablero cambió en plena búsqueda',()=>{
  const h=hints(); h.c.HINTS.prepare=(s,b,r,k,done)=>{h.G.boardRevision=7;done([0,0,1,0])};h.pay();assert.equal(h.G.hints,1);assert.deepEqual(h.marks,[]);
});
test('la barra no abre diálogos ocultos al tocarla ni crea otra acción de teclado', () => {
  assert.doesNotMatch(flow, /showStarRules|\$\('\.bar'\)\.on(?:click|keydown)/);
});
