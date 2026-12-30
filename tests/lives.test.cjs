const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/lives.js'), 'utf8');
let nextId = 0;
const storage = (map = new Map()) => ({
  getItem: key => map.has(key) ? map.get(key) : null,
  setItem: (key, value) => map.set(key, String(value)),
  removeItem: key => map.delete(key),
  map,
});

function boot({ shared = storage(), session = storage(), clock = { now: Date.parse('2026-12-16T15:00:00Z') }, userId = '', asociado = false, navigation = 'navigate' } = {}) {
  const listeners = new Map();
  const accountKey = base => userId ? base + ':user:' + encodeURIComponent(userId) : base;
  class ClockDate extends Date {
    constructor(...args) { super(...(args.length ? args : [clock.now])); }
    static now() { return clock.now; }
  }
  const gameElement = { classList: { contains: () => true } };
  const context = vm.createContext({
    Date: ClockDate, Math, JSON, Object, Array, String, Number, Set, Map,
    crypto: { randomUUID: () => 'token-' + ++nextId },
    performance: { getEntriesByType: () => [{ type: navigation }] },
    APP: { app: !!userId, userId, hoy: () => new ClockDate(clock.now - 3 * 3600000).toISOString().slice(0, 10) },
    STATE: { key: accountKey }, CLOCK: { started: g => !!g && (g.used > 0 || g.elapsedMs > 0) }, P12: { asociado }, ADS: false,
    DBG: { congelar: false, vidasInf: false }, PROC: { S: { fails: 0 } }, G: null,
    localStorage: shared, sessionStorage: session,
    fetch: () => new Promise(() => {}),
    setInterval() { return 1; }, clearInterval() {}, setTimeout() { return 1; },
    document: { hidden: false },
    window: { addEventListener(name, fn) { if (!listeners.has(name)) listeners.set(name, []); listeners.get(name).push(fn); } },
    $: selector => selector === '#game' ? gameElement : null,
    SND: { play() {} }, STAR: () => '',
  });
  vm.runInContext(source, context, { filename: 'lives.js' });
  return {
    context, shared, session, clock,
    lives: context.VIDAS,
    saved: () => JSON.parse(shared.getItem(accountKey('kiosco-vidas'))),
    emit(name, event = {}) { for (const fn of listeners.get(name) || []) fn(event); },
    start(n = 1) {
      context.G = { mode: 'av', n, used: 0, over: false };
      context.VIDAS.enCurso(); // El motor registra el movimiento antes de incrementar used.
      context.G.used++;
      return context.G;
    },
    win() { context.G.over = true; return context.VIDAS.ganar(); },
    lose() { context.G.over = true; return context.VIDAS.perder(); },
  };
}

test('mantiene 3 vidas gratuitas y 10 de Asociado', () => {
  assert.equal(boot().lives.n, 3);
  assert.equal(boot({ asociado: true }).lives.n, 10);
});

test('Aventura informa el saldo en singular o plural y distingue perder la última vida de intentar jugar sin vidas', () => {
  const game = boot();
  game.start();
  assert.match(game.lose(), /Perdiste una vida\. Te quedan: 2\./);
  game.start();
  assert.match(game.lose(), /Perdiste una vida\. Te queda: 1\./);
  game.start();
  assert.match(game.lose(), /Perdiste una vida\. Te quedan: 0\. Volvé mañana\./);
  assert.equal(game.lives.hay(), false);
  let html;
  game.context.DIA = { acceso: () => 'ok', left: () => true };
  game.context.modal = value => { html = value; };
  game.context.$ = () => ({});
  game.lives.sinVidas();
  assert.match(html, /Mañana recuperás todas las vidas\./);
  assert.match(html.replace(/<[^>]+>/g, ''), /Se recargan en 12:00/);
  assert.match(html, /Partida del día/);
  assert.doesNotMatch(html, /00:00|Perdiste todas/);
});

test('derrota, salida y avisos repetidos liquidan el mismo intento una sola vez', () => {
  const game = boot();
  game.start();
  assert.match(game.lose(), /Perdiste una vida/);
  assert.equal(game.lose(), '');
  assert.equal(game.win(), '');
  game.emit('pagehide', { persisted: false });
  assert.equal(game.lives.n, 2);
  assert.equal(Object.keys(game.saved().juegos).length, 0);
  game.start();
  game.lose();
  assert.equal(game.lives.n, 1);
});

test('ganar el nivel 10 limpia el intento antes de animar y recargar no cobra', () => {
  const game = boot();
  game.start(10);
  assert.equal(game.win(), '');
  assert.equal(Object.keys(game.saved().juegos).length, 0);
  game.emit('pagehide', { persisted: false });
  const reloaded = boot({ shared: game.shared, session: game.session, clock: game.clock, navigation: 'reload' });
  assert.equal(reloaded.lives.n, 3);
});

test('cierre normal y posterior recarga no cobran dos veces', () => {
  const game = boot();
  game.start(8);
  game.emit('pagehide', { persisted: false });
  assert.equal(game.lives.n, 2);
  const reloaded = boot({ shared: game.shared, session: game.session, clock: game.clock, navigation: 'reload' });
  assert.equal(reloaded.lives.n, 2);
  assert.equal(Object.keys(reloaded.saved().juegos).length, 0);
});

test('bfcache conserva el intento y no cobra al suspender', () => {
  const game = boot();
  game.start();
  game.emit('pagehide', { persisted: true });
  assert.equal(game.lives.n, 3);
  assert.equal(Object.keys(game.saved().juegos).length, 1);
  game.lives.latido();
  game.win();
  assert.equal(game.lives.n, 3);
});

test('recarga sin pagehide cobra una vez y un latido viejo no resucita el intento', () => {
  const original = boot();
  original.start();
  const reloaded = boot({ shared: original.shared, session: original.session, clock: original.clock, navigation: 'reload' });
  assert.equal(reloaded.lives.n, 2);
  original.lives.latido();
  original.lives.enCurso();
  original.lose();
  assert.equal(Object.keys(original.saved().juegos).length, 0);
  assert.equal(original.lives.n, 2);
});

test('otra pestaña suspendida no se cobra por su latido viejo ni se borra al ganar', () => {
  const first = boot();
  const firstAttempt = first.start(6).vidaId;
  first.clock.now += 3600000;
  const second = boot({ shared: first.shared, clock: first.clock });
  assert.equal(second.lives.n, 3);
  second.start(7);
  second.lose();
  assert.equal(second.lives.n, 2);
  assert.ok(second.saved().juegos[firstAttempt]);
  first.win();
  assert.equal(first.lives.n, 2);
  assert.equal(Object.keys(first.saved().juegos).length, 0);
});

test('dos pestañas pueden perder sus propios intentos sin duplicar ni omitir los cobros', () => {
  const first = boot();
  first.start(2);
  const second = boot({ shared: first.shared, clock: first.clock });
  second.start(3);
  first.lose(); second.lives.latido(); second.lose(); first.lose(); second.lose();
  assert.equal(first.lives.n, 1);
  assert.equal(second.lives.n, 1);
  assert.equal(Object.keys(first.saved().juegos).length, 0);
});

test('duplicar sessionStorage no hace que recargar la copia cobre el original', () => {
  const first = boot();
  const firstAttempt = first.start(3).vidaId;
  first.clock.now += 60000; // También si el original fue suspendido por el navegador.
  const copiedSession = storage(new Map(first.session.map));
  const copy = boot({ shared: first.shared, session: copiedSession, clock: first.clock });
  assert.notEqual(copy.session.getItem('kiosco-tab'), first.session.getItem('kiosco-tab'));
  copy.start(4);
  const reloadedCopy = boot({ shared: first.shared, session: copiedSession, clock: first.clock, navigation: 'reload' });
  assert.equal(reloadedCopy.lives.n, 2);
  assert.ok(reloadedCopy.saved().juegos[firstAttempt]);
  first.win();
  assert.equal(first.lives.n, 2);
});

test('migra un intento antiguo propio y el cobro queda cerrado tras otra recarga', () => {
  const shared = storage(), session = storage();
  session.setItem('kiosco-tab', 'tab-antigua');
  shared.setItem('kiosco-vidas', JSON.stringify({ n: 3, aso: false, juego: { n: 9, tab: 'tab-antigua', hb: 1 } }));
  const game = boot({ shared, session, navigation: 'reload' });
  assert.equal(game.lives.n, 2);
  assert.equal(game.saved().juego, null);
  assert.equal(boot({ shared, session, clock: game.clock, navigation: 'reload' }).lives.n, 2);
});

test('un estado antiguo marcado como ganado no cobra una vida', () => {
  for (const terminal of [{ won: true }, { over: true }, { estado: 'ganó' }, { status: 'finished' }]) {
    const shared = storage();
    shared.setItem('kiosco-vidas', JSON.stringify({ n: 3, aso: false, juego: { n: 10, ...terminal } }));
    const game = boot({ shared, navigation: 'reload' });
    assert.equal(game.lives.n, 3);
    assert.equal(Object.keys(game.saved().juegos).length, 0);
  }
});

test('nivel 10 ya ganado con marcador antiguo ambiguo no descuenta vidas', () => {
  const shared = storage(), session = storage();
  session.setItem('kiosco-tab', 'tab-antigua');
  shared.setItem('kiosco-vidas', JSON.stringify({ n: 3, aso: false, juego: { n: 10, tab: 'tab-antigua', hb: 1 } }));
  shared.setItem('kiosco-proc', JSON.stringify({ n: 11, done: { 10: 0 } }));
  const game = boot({ shared, session, navigation: 'reload' });
  assert.equal(game.lives.n, 3);
  assert.equal(game.saved().juego, null);
  assert.equal(Object.keys(game.saved().juegos).length, 0);
});

test('migrar una cuenta usa solo su progreso y no una victoria guardada de otra cuenta', () => {
  const shared = storage(), session = storage();
  const suffix = ':user:persona';
  session.setItem('kiosco-tab' + suffix, 'tab-antigua');
  shared.setItem('kiosco-vidas' + suffix, JSON.stringify({ n: 3, aso: false, juego: { n: 10, tab: 'tab-antigua', hb: 1 } }));
  shared.setItem('kiosco-proc', JSON.stringify({ n: 11, done: { 10: 3 } }));
  const game = boot({ shared, session, userId: 'persona', navigation: 'reload' });
  assert.equal(game.lives.n, 2);
  shared.setItem('kiosco-proc' + suffix, JSON.stringify({ n: 11, done: { 10: 3 } }));
  shared.setItem('kiosco-vidas' + suffix, JSON.stringify({ n: 3, aso: false, juego: { n: 10, tab: 'tab-antigua', hb: 1 } }));
  assert.equal(boot({ shared, session, userId: 'persona', navigation: 'reload' }).lives.n, 3);
});

test('los intentos sin iniciar y la Partida del día no gastan vidas', () => {
  const game = boot();
  game.context.G = { mode: 'av', n: 1, used: 0, over: false };
  game.lives.perder();
  game.context.G = { mode: 'dia', n: 1, used: 10, over: false };
  game.lives.enCurso(); game.lives.perder(); game.lives.ganar();
  game.emit('pagehide', { persisted: false });
  assert.equal(game.lives.n, 3);
});

test('salir después de mirar la góndola sin mover gasta 1 vida', () => {
  const game = boot();
  game.context.G = { mode: 'av', n: 1, used: 0, elapsedMs: 1500, over: false };
  game.lives.enCurso(); game.lose();
  assert.equal(game.lives.n, 2);
});

test('sinCobro cancela solamente el intento propio y no se cobra después', () => {
  const first = boot();
  const id = first.start().vidaId;
  const second = boot({ shared: first.shared, clock: first.clock });
  second.start();
  second.lives.sinCobro(); second.lose();
  assert.equal(second.lives.n, 3);
  assert.ok(second.saved().juegos[id]);
});

test('una derrota con vidas infinitas de Debug no genera un débito, incluso si se repite la notificación', () => {
  const debug = boot();
  debug.context.DBG.vidasInf = true;
  debug.start();
  assert.match(debug.lose(), /Debug: vidas infinitas/);
  assert.equal(debug.lose(), '');
  assert.equal(debug.lives.n, 3);
  assert.equal(Object.keys(debug.saved().juegos).length, 0);
});

test('si otra pestaña ya gastó la última vida, el resultado no anuncia un cobro inexistente', () => {
  const game = boot();
  game.lives.poner(1);
  game.start();
  const other = boot({ shared: game.shared, clock: game.clock });
  other.start(); other.lose();
  const message = game.lose();
  assert.doesNotMatch(message, /Perdiste una vida/);
  assert.match(message, /Te quedan: 0/);
  assert.equal(game.lives.n, 0);
});

test('recupera todas las vidas a las 00:00 argentinas, no antes', () => {
  for (const asociado of [false, true]) {
    const game = boot({ asociado });
    game.start(); game.lose();
    game.clock.now = Date.parse('2026-12-17T02:59:59Z');
    assert.equal(game.lives.n, asociado ? 9 : 2);
    game.clock.now = Date.parse('2026-12-17T03:00:00Z');
    assert.equal(game.lives.n, asociado ? 10 : 3);
    assert.equal(game.lives.falta(), 0);
  }
});

test('cuentas autenticadas aíslan vidas y perfil sin apropiarse de datos globales', () => {
  const shared = storage();
  shared.setItem('kiosco-vidas', JSON.stringify({ n: 1, aso: false }));
  shared.setItem('kiosco-perfil', JSON.stringify({ sesiones: 91, ultimaAccion: Date.parse('2026-12-16T15:00:00Z') }));
  const first = boot({ shared, userId: 'persona:uno', asociado: true });
  assert.equal(first.lives.n, 10);
  assert.equal(first.context.PERFIL.F.sesiones, 1);
  first.start(); first.lose();
  const second = boot({ shared, userId: 'persona/dos', asociado: true });
  assert.equal(second.lives.n, 10);
  assert.equal(first.lives.n, 9);
  assert.equal(boot({ shared }).lives.n, 1);
  assert.equal(JSON.parse(shared.getItem('kiosco-perfil')).sesiones, 91);
});

test('datos dañados no producen vidas negativas ni intentos inválidos', () => {
  const shared = storage();
  shared.setItem('kiosco-vidas', JSON.stringify({ n: 'NaN', t: 'ayer', juegos: { malo: { n: 'uno' } }, resueltos: null }));
  const game = boot({ shared });
  assert.equal(game.lives.n, 3);
  assert.equal(game.saved().t, null);
  assert.equal(Object.keys(game.saved().juegos).length, 0);
  const excess = storage();
  excess.setItem('kiosco-vidas', JSON.stringify({ n: 99, aso: false }));
  assert.equal(boot({ shared: excess }).lives.n, 3);
});

test('si almacenamiento está bloqueado, el presupuesto de vidas sigue funcionando en memoria', () => {
  const blocked = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } };
  const game = boot({ shared: blocked, session: blocked });
  game.start(); game.lose(); game.lose();
  assert.equal(game.lives.n, 2);
  game.start(); game.win();
  assert.equal(game.lives.n, 2);
});
