const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const board = read('../src/board.js');
function section(source, from, to) {
  const start = source.indexOf(from), end = source.indexOf(to, start + from.length);
  assert.ok(start >= 0 && end > start, from); return source.slice(start, end);
}
function tutorialLevel(source) {
  const tutorial = source.slice(source.indexOf('const TUT ='));
  const context = vm.createContext({});
  vm.runInContext(section(tutorial, '  const LEVEL =', '  // Cada paso') + '\nglobalThis.level = LEVEL;', context);
  return JSON.parse(JSON.stringify(context.level));
}
function harness(mode = 'tut') {
  const L = tutorialLevel(read('../src/ui.js')), elements = new Map(), classes = new Set();
  const classList = values => ({ toggle(key, enabled) { enabled ? values.add(key) : values.delete(key); }, contains: key => values.has(key) });
  const hud = { classList: classList(classes) };
  function element(key) {
    if (!elements.has(key)) elements.set(key, { hidden: false, textContent: '', attributes: {}, style: {}, dataset: {},
      parentNode: hud, classList: classList(new Set()), querySelectorAll: () => [], getAttribute(name) { return this.attributes[name]; },
      setAttribute(name, value) { this.attributes[name] = value; } });
    return elements.get(key);
  }
  let paints = 0;
  const forbidden = () => { throw Error('Pintar el tutorial no modifica vidas, partidas diarias ni progreso.'); };
  if(mode!=='tut') L.seconds = 90;
  const G = { n: 0, L, sh: JSON.parse(JSON.stringify(L.shelves)), mode, used: 0, elapsedMs:0, score: 0, pen: 0,
    hints: 3, undos: 3, hist: [], lock: new Set(), over: false, total: 15, m: 0, goal: null };
  const context = vm.createContext({ G, mode, $: element, cnt: row => row.filter(Boolean).length, popNum() {},
    VIDAS: { pintar() { paints++; }, perder: forbidden, ganar: forbidden, enCurso: forbidden },
    PROC: { done: forbidden }, DIA: { done: forbidden, guardar: forbidden }, save: forbidden,
    SND: { play() {} },
    STAR_ORO:()=>'',insignia:()=>'',starsFor: () => 3, limitado: () => false, ADS: false, AYUDA: {}, UNDO_ICO: '', HINT_ICO: '',
    KE: { BOX: 'caja', WILD: 'caramelo' } });
  element('.bar').insertAdjacentHTML = () => {};
  vm.runInContext(read('../src/clock.js')+'\n'+section(read('../src/setup.js'), 'function starLims(', '\nconst STAR =')+
    section(board,'function buildTimeBar()', 'function showTapa()')+
    section(board, 'function hud()', '// Deshacer y Pista:') +
    section(board, 'function ayudasHud()', '\nconst isOpen ='), context);
  vm.runInContext(section(board, "  $('#hLvlK').textContent = 'Nivel';", '  G.nReg ='), context);
  const snapshot = () => JSON.stringify({ L: G.L, sh: G.sh, used: G.used, score: G.score, hints: G.hints, undos: G.undos, hist: G.hist });
  return { context, G, element, classes, snapshot, render: () => context.hud(), paints: () => paints };
}

test('la práctica usa nueve estantes, tres a lo ancho, y funciona sin reloj ni cupo de jugadas', () => {
  const original = { n: 0, cols: 3, rows: 3, seconds: 0, title: '', tip: null, shelves: [
    { f: ['mate', 'alfajor', null], b: [['sifon', 'sifon', null]], k: 0 },
    { f: ['alfajor', null, null], b: [], k: 0 }, { f: ['mate', null, null], b: [], k: 0 },
    { f: ['alfajor', 'mate', 'sifon'], b: [], k: 0 }, { f: ['radio', 'radio', null], b: [], k: 0 },
    { f: [null, 'diario', null], b: [], k: 0 }, { f: ['diario', null, null], b: [], k: 0 },
    { f: [null, null, 'radio'], b: [], k: 0 }, { f: [null, 'diario', null], b: [], k: 0 }
  ] };
  const current = tutorialLevel(read('../src/ui.js'));
  assert.deepEqual(current, original); assert.equal(current.moves, undefined);
});

test('el tutorial muestra práctica y puntos con nivel, vidas y ayudas ocultos, sin cobrar ni guardar', () => {
  const h = harness(), before = h.snapshot(); h.render();
  assert.equal(h.element('#hTime').textContent, 'Sin reloj'); assert.equal(h.element('#hTimeBox').hidden, false);
  assert.equal(h.element('#hTimeBox .k').textContent, 'Práctica');
  assert.equal(h.element('#hScore').textContent, 0); assert.equal(h.element('#hScoreBox').hidden, false);
  assert.equal(h.classes.has('sinpts'), false); assert.equal(h.element('#hLvlBox').hidden, true);
  assert.equal(h.element('#gameVidas').hidden, true); assert.equal(h.element('#hLvl').textContent, '–');
  for (const id of ['#btnRetry', '#btnUndo', '#btnHint']) assert.equal(h.element(id).hidden, true, id);
  assert.equal(h.snapshot(), before); assert.equal(h.paints(), 1);
  assert.equal(h.element('.bar').attributes['aria-label'], '0 de 15 productos vendidos.');
  h.G.used = 3; h.G.score = 100; h.G.m = 1;
  h.G.sh.forEach(shelf => { shelf.f = shelf.f.map(type => type === 'alfajor' ? null : type); });
  const afterSale = h.snapshot(); h.render();
  assert.equal(h.element('#hTime').textContent, 'Sin reloj'); assert.equal(h.element('#hScore').textContent, 100);
  assert.equal(h.element('.bar').attributes['aria-label'], '3 de 15 productos vendidos.');
  assert.equal(h.snapshot(), afterSale); assert.equal(h.G.over, false);
});

test('recuperar el HUD del tutorial conserva las diferencias de Aventura y Diario', () => {
  for (const mode of ['av', 'dia', 'test']) {
    const h = harness(mode), before = h.snapshot(); h.render();
    assert.equal(h.element('#hTime').textContent,'1:30');
    assert.equal(h.element('#hScoreBox').hidden, mode === 'av');
    assert.equal(h.classes.has('sinpts'), mode === 'av');
    assert.equal(h.element('#gameVidas').hidden, mode !== 'av');
    assert.equal(h.element('#hLvlBox').hidden, mode === 'dia');
    assert.equal(h.element('#btnRetry').hidden, mode === 'dia');
    assert.equal(h.element('#btnUndo').hidden, false); assert.equal(h.element('#btnHint').hidden, false);
    assert.equal(h.snapshot(), before);
  }
});
