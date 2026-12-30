const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ui = fs.readFileSync(path.join(__dirname, '../src/ui.js'), 'utf8');
function section(from, to) {
  const start = ui.indexOf(from), end = ui.indexOf(to, start + from.length);
  assert.ok(start >= 0 && end > start);
  return ui.slice(start, end);
}
function harness(code, extra = {}) {
  const nodes = new Map(), screens = new Set();
  let html = '', saves = 0;
  const c = vm.createContext({
    P: { tut: false, vistas: {} }, P12: { prueba: false, asociado: false }, DIAG: { active: false }, VIDA_IMG: 'vida.webp',
    G: { n: 7, mode: 'av', used: 5, elapsedMs:2400, score: 200, hints: 2, L: { seconds: 120, mechs: ['caja'] }, sh: [] },
    SPR: t => 'sprites/' + t, nameOf: t => t, STAR: () => '<svg></svg>',
    MECH: { persiana: { name: 'Persiana' }, envuelto: { name: 'Paquete envuelto' }, rotativa: { name: 'Rotativa' },
      caja: { name: 'Caja' }, caramelo: { name: 'Caramelo' }, pedido: { name: 'Pedido' } },
    localStorage: { getItem: () => null }, cancelPendingGeneration() {},
    modal(value) { html = value; }, save() { saves++; },
    $(id) {
      if (!nodes.has(id)) nodes.set(id, { classList: { add: cls => screens.add(id + cls), contains: cls => screens.has(id + cls) } });
      return nodes.get(id);
    },
    ...extra,
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/tutorial-content.js'),'utf8'),c);
  vm.runInContext(code, c, { filename: 'ui-onboarding.js' });
  return { c, nodes, screens, html: () => html, saves: () => saves };
}
const tutCode = section('const TUT =', '\nif (TEST)') + '\nglobalThis.tut = TUT;';
function tutorialData(source) {
  const start = source.indexOf('  const LEVEL =', source.indexOf('const TUT ='));
  const help = source.indexOf('  function presentMechanics(', start), state = source.indexOf('  let i = 0', start);
  const end = help >= 0 && help < state ? help : state;
  const h = harness(source.slice(start, end) + '\nglobalThis.data = {level:LEVEL,steps:STEPS.map(s=>[s[0],s[2],s[3]]),cards:CARDS,short:SHORT,long:LONG};');
  return JSON.parse(JSON.stringify(h.c.data));
}

for (const asociado of [false, true]) {
  test('las cinco tarjetas de bienvenida presentan las reglas vigentes para ' + (asociado ? 'Asociados' : 'todos'), () => {
    let started = 0;
    const h = harness(section('function AVINTRO(', 'const TUT ='), { P12: { asociado } });
    h.c.AVINTRO(() => started++);
    const titles = ['Tu kiosco', 'Aventura', 'Vidas', 'Recuperar vidas', 'Obstáculos'];
    const explanations = [/Vendé todos/, /se abre el siguiente/, new RegExp('Tenés '+(asociado?10:3)+' vidas.*se termina el tiempo'), /recuperás todas tus vidas/, /persiana/];
    const drawings = [/sprites\/mate/, /avtiles/, /vida\.webp/, /vidabox/, /shutter/];
    const first = h.nodes.get('#avNext').onclick;
    let last;
    for (let k = 0; k < 5; k++) {
      assert.match(h.html(), explanations[k]);
      assert.match(h.html(), drawings[k]);
      assert.doesNotMatch(h.html(),/movimientos/i);
      assert.match(h.html(), new RegExp('<h1>' + titles[k] + '</h1>'));
      assert.match(h.html(), new RegExp((k + 1) + ' / 5'));
      assert.equal(started, 0);
      last = h.nodes.get('#avNext').onclick;
      last();
    }
    last(); first();
    assert.equal(started, 1);
    assert.equal(h.c.P.avIntro, true);
    assert.equal(h.saves(), 1);
  });
}

test('el tablero de práctica no tiene reloj, cupo de jugadas ni costo de vidas', () => {
  const calls = [];
  const h = harness(tutCode, { startLevel: (...args) => calls.push(args), VIDAS: { enCurso() { throw Error('La práctica no cobra vidas'); } } });
  h.c.tut.run(() => {}, false);
  const [n, quiet, level, mode] = calls[0];
  assert.equal(n, 0); assert.equal(quiet, true); assert.equal(mode, 'tut');
  assert.equal(level.moves, undefined);
  assert.equal(level.seconds, 0);
  assert.equal(level.shelves.length,9);
  assert.deepEqual(JSON.parse(JSON.stringify(level)), tutorialData(ui).level);
  assert.equal(h.saves(), 0);
});

test('los cinco pasos preparan la partida y las tarjetas explican el reloj, los premios y las ayudas', () => {
  const {cards,short,long} = tutorialData(ui);
  assert.deepEqual(short,['Tiempo restante']);
  assert.deepEqual(long,['Tiempo restante','Estrellas','Deshacer','Pista']);
  assert.match(cards[0][1],/1:30/);
  assert.match(cards[0][2],/reloj arranca apenas ves la góndola.*cero/);
  assert.match(cards[1][2],/estrellas/);
  assert.match(cards[2][2],/conserva el tiempo/);
  assert.match(cards[3][2],/Partida del día cuesta 100 puntos/);
  assert.doesNotMatch(JSON.stringify(cards), /movimientos?/i);
  assert.ok(cards.every(c=>c[1].includes('<')));
  const h = harness(section('  const STEPS =', '  const img =') + '\nglobalThis.steps = STEPS;');
  const steps = h.c.steps;
  assert.equal(steps.length, 5);
  assert.equal(steps[0][1]({ how: 'tap' }), true);
  assert.equal(steps[0][1]({ how: 'drag' }), true);
  assert.equal(steps[0][1]({}), false);
  assert.equal(steps[1][1]({ how: 'tap' }), true);
  assert.equal(steps[1][1]({ how: 'drag' }), true);
  assert.equal(steps[2][1]({ sold: true }), true);
  assert.equal(steps[3][1]({ revealed: true }), true);
  assert.match(steps[2][0], /Cada venta suma 100 puntos/);
  assert.match(steps[4][0], /Vendé todos los productos de la góndola para ganar el nivel/);
});

test('resolver la práctica explica el tiempo y Listo no cierra dos veces el nivel nuevo', () => {
  let continued = 0, cleared = 0;
  const h = harness(tutCode, { clearInterval() {}, clearHint() { cleared++; } });
  h.c.startLevel = () => { h.c.G = { ...h.c.G, mode: 'tut', over: false }; };
  h.c.tut.run(() => { continued++; h.c.G = { n: 1, mode: 'av', used: 0, over: false }; }, false);
  h.c.tut.cards();
  assert.equal(continued, 0); assert.equal(h.saves(), 0);
  assert.match(h.html(), /<h1>Tiempo restante<\/h1>/); assert.match(h.html(), />Listo</);
  const next = h.nodes.get('#tutNext').onclick; next(); next();
  assert.equal(continued, 1); assert.equal(h.c.P.tut, true); assert.equal(h.saves(), 1);
  assert.equal(h.c.G.mode, 'av'); assert.equal(h.c.G.over, false);
  h.c.tut.cards(); h.c.tut.close();
  assert.equal(continued, 1); assert.equal(h.saves(), 1); assert.equal(cleared, 1);
  assert.equal(h.c.G.over, false, 'Un cierre repetido no termina el nivel que acaba de empezar.');
});

test('Saltar conserva la salida voluntaria original del tutorial sin otra confirmación', () => {
  let continued = 0;
  const h = harness(tutCode, { clearInterval() {}, clearHint() {} });
  h.c.startLevel = () => { h.c.G = { ...h.c.G, mode: 'tut', over: false }; };
  h.c.tut.run(() => continued++, false);
  h.c.tut.close();
  assert.equal(continued, 1); assert.equal(h.c.P.tut, true); assert.equal(h.saves(), 1);
  assert.equal(h.html(), ''); assert.equal(h.c.G.over, true);
});

test('una tarjeta de un tutorial anterior no termina ni guarda el tutorial nuevo', () => {
  let continued = 0;
  const h = harness(tutCode, { clearInterval() {}, clearHint() {} });
  h.c.startLevel = () => { h.c.G = { ...h.c.G, mode: 'tut', over: false }; };
  h.c.tut.run(() => continued++, false); h.c.tut.cards();
  const old = h.nodes.get('#tutNext').onclick;
  h.c.tut.run(() => continued++, false); const next = h.c.G;
  old();
  assert.equal(h.c.G, next); assert.equal(next.over, false);
  assert.equal(continued, 0); assert.equal(h.saves(), 0); assert.equal(h.c.P.tut, false);
});

test('la consulta de las reglas actualizadas conserva tablero, progreso y ayudas', () => {
  const h = harness(tutCode), original = h.c.G, before = JSON.stringify(original), progress = JSON.stringify(h.c.P);
  const data = tutorialData(ui), targets = { mover: data.steps[0][0], tocar: data.steps[1][0], venta: data.steps[2][0], atras: data.steps[3][0], objetivo: data.steps[4][0],
    tiempo: data.cards[0][2], estrellas: data.cards[1][2], deshacer: data.cards[2][2], pista: data.cards[3][2], caja: data.cards[7][2] };
  for (const [key, text] of Object.entries(targets)) {
    h.c.tut.help(key);
    assert.ok(h.html().includes('<p>' + text + '</p>'), key);
    assert.doesNotMatch(h.html(), /tutPractice|<select|Practicar/);
    assert.equal(h.c.G, original);
    assert.equal(JSON.stringify(original), before);
    assert.equal(JSON.stringify(h.c.P), progress);
  }
  h.c.tut.help(1); assert.match(h.html(), /También podés tocar un producto/);
  h.c.tut.help('atrás'); assert.match(h.html(), /Los productos oscuros están atrás/);
  h.c.tut.help('regla-desconocida'); assert.match(h.html(), /Arrastrá un producto a otro estante/);
  for (const absent of ['persiana', 'envuelto', 'rotativa', 'caramelo', 'pedido']) {
    h.c.tut.help(absent);
    assert.match(h.html(), /Arrastrá un producto a otro estante/);
    assert.doesNotMatch(h.html(), /tutPractice|<select/);
  }
  assert.equal(h.saves(), 0);
});

test('en el Diario la ayuda explica el valor del tiempo restante',()=>{
  const h=harness(tutCode);
  h.c.G.mode='dia';
  h.c.tut.help('puntaje');
  assert.match(h.html(),/<h1>Tiempo y puntos<\/h1>/);
  assert.match(h.html(),/cada segundo que te queda suma 2 puntos/);
});

test('la ayuda reconoce mecánicas del tablero sin metadatos modernos y no enumera reglas ajenas', () => {
  const h = harness(tutCode);
  h.c.G.L = { belt: 2, wrap: [[0, 0, 1]], shelves: [
    { f: ['caja', 'mate', null], b: [['caramelo', null, null]], k: 2 }
  ] };
  for (const [key, title] of Object.entries({ persiana: 'Persiana', envuelto: 'Paquete envuelto', rotativa: 'Rotativa', caja: 'Caja', caramelo: 'Caramelo' })) {
    h.c.tut.help(key);
    assert.match(h.html(), new RegExp('<h1>' + title + '</h1>'));
    assert.doesNotMatch(h.html(), /tutPractice|Practicar/);
    assert.doesNotMatch(h.html(), /<select/);
  }
  h.c.G.L = { mech: 'rotativa' };
  h.c.tut.help('rotativa'); assert.match(h.html(), /<h1>Rotativa<\/h1>/);
  h.c.tut.help('caja'); assert.match(h.html(), /Arrastrá un producto a otro estante/);
});

test('la ayuda desde Inicio ignora la partida anterior y no ofrece prácticas ajenas', () => {
  const h = harness(tutCode), original = h.c.G, before = JSON.stringify(original);
  h.screens.add('#gameoff');
  h.c.tut.help('caja');
  assert.match(h.html(), /Arrastrá un producto a otro estante/);
  assert.doesNotMatch(h.html(), /tutPractice|<select|Vidas en Aventura/);
  assert.equal(h.c.G, original); assert.equal(JSON.stringify(original), before);
});

test('un botón de ayuda anterior no cambia ni cierra el diálogo de un nivel nuevo', () => {
  const h = harness(tutCode);
  h.c.tut.help();
  const oldNext = h.nodes.get('#tutHelpNext').onclick;
  h.c.G = { ...h.c.G, n: 8 };
  h.c.modal('<h1>Nivel nuevo</h1>');
  oldNext();
  assert.equal(h.html(), '<h1>Nivel nuevo</h1>');
  assert.equal(h.screens.has('#modaloff'), false);
});

test('un doble toque en Siguiente de la ayuda no saltea material original', () => {
  const h = harness(tutCode);
  h.c.tut.help(); const firstNext = h.nodes.get('#tutHelpNext').onclick;
  firstNext(); const second = h.html();
  assert.match(second, /También podés tocar un producto/);
  firstNext(); assert.equal(h.html(), second);
});

test('Configuración conserva los dos interruptores y los volúmenes de sonido y música', () => {
  const soundChanges = [], sound = { sfx: true, mus: false, vs: .35, vm: .2 };
  const h = harness(section('const CFG =', '/* ---------- Cómo jugar'), {
    SND: { play() {}, C: sound, set(key, value) { soundChanges.push([key, value]); sound[key] = value; } }, TUT: { help() {} },
  });
  vm.runInContext('globalThis.cfg = CFG;', h.c);
  const before = JSON.stringify(h.c.G);
  h.c.cfg.open();
  assert.equal((h.html().match(/type="checkbox"/g) || []).length, 2);
  assert.equal((h.html().match(/type="range"/g) || []).length, 2);
  assert.match(h.html(), /id="sfxVol"[^>]*value="35"/);
  assert.match(h.html(), /id="musVol"[^>]*value="20"/);
  assert.doesNotMatch(h.html(), /cfgMotion|cfgTextLarge|<select|cfgVibration|cfgBeltSteps|cfgSameProducts|cfgLightEffects|cfgRules|cfgPractice|cfgCollection|cfgKnown|cfgReset|cfgDbg|cfgRestart/);
  h.nodes.get('#sfxOn').checked = false; h.nodes.get('#sfxOn').onchange();
  h.nodes.get('#musOn').checked = true; h.nodes.get('#musOn').onchange();
  assert.deepEqual(soundChanges, [['sfx', false], ['mus', true]]);
  assert.equal(sound.vs, .35); assert.equal(sound.vm, .2);
  h.nodes.get('#sfxVol').value = '55'; h.nodes.get('#sfxVol').oninput();
  assert.equal(sound.vs, .55); assert.equal(sound.sfx, true); assert.equal(h.nodes.get('#sfxOn').checked, true);
  h.nodes.get('#musVol').value = '0'; h.nodes.get('#musVol').oninput();
  assert.equal(sound.vm, 0); assert.equal(sound.mus, false); assert.equal(h.nodes.get('#musOn').checked, false);
  assert.equal(JSON.stringify(h.c.G), before);
});
test('Configuración consulta el tema del nivel sin iniciar ni reemplazar la partida', () => {
  const calls = [], h = harness(section('const CFG =', '/* ---------- Cómo jugar'), {
    ACCESS: { get() { return false; } }, SND: { play() {}, C: {} },
    levelRuleTopic: () => 'caja', TUT: { help: key => calls.push(key), run() { throw Error('No debe iniciar el tutorial'); } }
  });
  vm.runInContext('globalThis.cfg = CFG;', h.c);
  h.c.cfg.open(); h.nodes.get('#cfgTut').onclick();
  assert.deepEqual(calls, ['caja']);
  h.screens.add('#gameoff');
  h.c.cfg.open(); h.nodes.get('#cfgTut').onclick();
  assert.deepEqual(calls, ['caja', 0]);
  assert.doesNotMatch(h.html(), /cfgRestart/);
});

test('un volumen antiguo en cero se recupera sólo al encender ese canal explícitamente', () => {
  const sound = { sfx: true, mus: false, vs: 0, vm: .25 }, changes = [];
  const h = harness(section('const CFG =', '/* ---------- Cómo jugar'), {
    ACCESS: { get() { return false; } }, TUT: { help() {} },
    SND: { play() {}, C: sound, set(key, value) { changes.push([key, value]); sound[key] = value; } }
  });
  vm.runInContext('globalThis.cfg = CFG;', h.c);
  h.c.cfg.open();
  assert.match(h.html(), /id="sfxOn">/);
  assert.equal(sound.vs, 0); assert.deepEqual(changes, []);
  h.nodes.get('#musOn').checked = true; h.nodes.get('#musOn').onchange();
  assert.equal(sound.vm, .25); assert.equal(sound.vs, 0);
  h.nodes.get('#sfxOn').checked = true; h.nodes.get('#sfxOn').onchange();
  assert.deepEqual(changes, [['mus', true], ['vs', .8], ['sfx', true]]);
});

test('Configuración sólo ofrece el borrado dentro del entorno de pruebas aislado', () => {
  const calls = [];
  const h = harness(section('const CFG =', '/* ---------- Cómo jugar'), {
    P12: { prueba: true }, DIAG: { active: false }, SND: { play() {}, C: {} }, TUT: { help() {} },
    DBGUI: { abrir() { calls.push('debug'); }, borrar() { calls.push('confirmar'); } }
  });
  vm.runInContext('globalThis.cfg = CFG;', h.c);
  h.c.cfg.open();
  assert.match(h.html(), /id="cfgDbg"/); assert.doesNotMatch(h.html(), /cfgReset|cfgRestart/);
  h.nodes.get('#cfgDbg').onclick();
  assert.deepEqual(calls, ['debug']);
  h.c.DIAG.active = true;
  h.c.cfg.open(); assert.match(h.html(), /id="cfgReset"/); assert.doesNotMatch(h.html(), /cfgRestart/);
  h.nodes.get('#cfgReset').onclick(); assert.deepEqual(calls, ['debug', 'confirmar']);
});

test('Cómo jugar Aventura repite las cinco pantallas sin guardar ni empezar un nivel', () => {
  const h = harness(section('function AVINTRO(', 'const TUT ='), { P12: { asociado: false } });
  h.c.AVINTRO(null);
  for (let k = 0; k < 5; k++) {
    assert.match(h.html(), new RegExp((k + 1) + ' / 5')); assert.match(h.html(), /data-a="close">Volver</);
    assert.equal(/id="avPrev"/.test(h.html()), k > 0);
    assert.equal(/id="avNext"/.test(h.html()), k < 4);
    if (k < 4) h.nodes.get('#avNext').onclick();
  }
  assert.doesNotMatch(h.html(), /Empezar/);
  assert.equal(h.c.P.avIntro, undefined); assert.equal(h.saves(), 0);
});
