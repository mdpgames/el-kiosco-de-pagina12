'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/lives.js'), 'utf8');
const KEY = 'kiosco-vidas';
const PROFILE = 'kiosco-perfil';
const START = Date.parse('2026-12-17T02:45:00Z');
const MIDNIGHT = Date.parse('2026-12-17T03:00:00Z');

function origin() {
  const records = new Map(), tabs = new Set(), events = [], writes = [];
  const clock = { real: START, elapsed: 0 };
  let ids = 0;

  function open({ session = new Map(), asociado = false, navigation = 'navigate', offset = 0, resume } = {}) {
    const listeners = new Map(), intervals = [];
    const tab = { session, blocked: false, wallShift: offset };
    class ClockDate extends Date {
      constructor(...args) { super(...(args.length ? args : [ClockDate.now()])); }
      static now() { return clock.real + tab.wallShift; }
    }

    const localStorage = {
      getItem: key => records.get(key) ?? null,
      setItem(key, value) {
        if (tab.blocked && key === KEY) throw new Error('Escritura de vidas bloqueada');
        value = String(value);
        if (key === KEY) writes.push(value);
        const oldValue = records.get(key) ?? null;
        if (value === oldValue) return;
        records.set(key, value);
        for (const target of tabs) if (target !== tab) events.push({ target, event: { key, newValue: value, oldValue } });
      },
    };
    const sessionStorage = {
      getItem: key => session.get(key) ?? null,
      setItem(key, value) { session.set(key, String(value)); },
    };
    const counter = { textContent: '' }, timer = { textContent: '', hidden: true };
    const hud = {
      firstChild: true, classList: { toggle() {} },
      setAttribute(name, value) { this[name] = value; },
      querySelector: selector => selector === 'b' ? counter : timer,
    };
    let respond;
    const head = new Promise(resolve => { respond = resolve; });
    const context = vm.createContext({
      Date: ClockDate, crypto: { randomUUID: () => 'uuid-' + ++ids },
      performance: { getEntriesByType: () => [{ type: navigation }], now: () => clock.elapsed },
      APP: { hoy: () => new ClockDate(ClockDate.now() - 3 * 3600000).toISOString().slice(0, 10) },
      STATE: { key: key => key }, CLOCK: { started: g => !!g && (g.used > 0 || g.elapsedMs > 0) }, P12: { asociado }, ADS: false,
      DBG: { congelar: false, vidasInf: false }, PROC: { S: { fails: 0 } }, G: null,
      localStorage, sessionStorage, fetch: () => head,
      setInterval(action, delay) { intervals.push({ action, delay }); return intervals.length; },
      clearInterval() {}, setTimeout() {},
      document: { hidden: false },
      window: { addEventListener(name, action) {
        if (!listeners.has(name)) listeners.set(name, []);
        listeners.get(name).push(action);
      } },
      $: selector => selector.endsWith('Vidas') ? hud : selector === '#game' ? { classList: { contains: () => true } } : null,
      SND: { play() {} },
      ...(resume ? { RESUME: resume } : {}),
    });
    vm.runInContext(source, context, { filename: 'lives.js' });
    const lives = context.VIDAS;
    Object.assign(tab, {
      lives, context, hud, counter, timer,
      replyDate(date) { respond({ headers: { get: () => new Date(date).toUTCString() } }); },
      emit(name, event) { for (const handle of listeners.get(name) ?? []) handle(event); },
      pulse() { intervals.find(timer => timer.delay === 1000).action(); },
      start(n = 1) {
        context.G = { mode: 'av', n, used: 0, over: false };
        lives.enCurso();
        context.G.used++;
        return context.G.vidaId;
      },
      lose() { context.G.over = true; return lives.perder(); },
      win() { context.G.over = true; return lives.ganar(); },
    });
    tabs.add(tab);
    return tab;
  }

  function drain() {
    let seen = 0;
    while (events.length) {
      assert.ok(++seen <= 80, 'Un evento de almacenamiento vuelve a provocar escrituras entre pestañas');
      const { target, event } = events.shift();
      target.emit('storage', event);
    }
  }

  return {
    clock, open, drain, records, writes,
    saved: () => JSON.parse(records.get(KEY) ?? 'null'),
    advance(ms) { clock.real += ms; clock.elapsed += ms; },
  };
}

test('los tres indicadores muestran HH:MM sin adelantar la recarga ni dejar el reloj con el saldo completo', () => {
  const browser = origin(), tab = browser.open();
  tab.lives.poner(2);
  assert.equal(tab.timer.hidden, false);
  assert.equal(tab.timer.textContent, 'Se recargan en 00:15');
  assert.equal(tab.hud['aria-label'], 'Vidas: 2. Se recargan en 00:15');
  browser.advance(15 * 60000 - 1);
  tab.pulse();
  assert.equal(tab.timer.textContent, 'Se recargan en 00:01');
  browser.advance(1);
  tab.pulse();
  assert.equal(tab.timer.hidden, true);
  assert.equal(tab.timer.textContent, '');
  assert.equal(tab.hud['aria-label'], 'Vidas: 3');
  browser.advance(1000);
  tab.lives.poner(1);
  assert.equal(tab.timer.textContent, 'Se recargan en 24:00');
});

test('repintar, leer y recibir el débito de otra pestaña no escriben el registro', () => {
  const browser = origin();
  const first = browser.open(), other = browser.open({ offset: 43 });
  browser.drain();
  const before = browser.writes.length;
  for (let i = 0; i < 20; i++) {
    browser.advance(1000);
    first.pulse(); other.pulse();
    assert.equal(first.lives.n, 3);
    assert.equal(other.lives.falta(), 0);
    assert.equal(other.lives.hay(), true);
  }
  assert.equal(browser.writes.length, before, 'El reloj ocioso no produce escrituras');

  first.start(22);
  assert.match(first.lose(), /Perdiste una vida/);
  const after = browser.writes.length;
  assert.equal(after - before, 2, 'Se registran sólo el inicio y la derrota');
  browser.drain();
  assert.equal(other.counter.textContent, 2);
  assert.match(other.hud['aria-label'], /Vidas: 2/);
  assert.equal(browser.writes.length, after, 'Recibir ambos cambios no escribe ni altera el saldo');
});

test('los latidos se dosifican, preservan al otro dueño y dejan de escribir al cerrar', () => {
  const browser = origin();
  const first = browser.open(), other = browser.open();
  const a = first.start(31), b = other.start(32);
  const previous = browser.saved();
  const before = browser.writes.length;
  for (let i = 0; i < 4; i++) { browser.advance(1000); first.pulse(); other.pulse(); }
  assert.equal(browser.writes.length, before);
  assert.equal(browser.saved().juegos[a].hb, previous.juegos[a].hb);
  browser.advance(1000);
  first.pulse();
  assert.equal(browser.saved().juegos[b].hb, previous.juegos[b].hb);
  other.pulse();
  browser.drain();
  assert.equal(browser.writes.length - before, 2);
  assert.equal(browser.saved().juegos[a].hb, START + 5000);
  assert.equal(browser.saved().juegos[b].hb, START + 5000);
  assert.notEqual(browser.saved().juegos[a].doc, browser.saved().juegos[b].doc);

  first.win(); other.lose();
  const finished = browser.writes.length;
  browser.advance(10000); first.pulse(); other.pulse(); browser.drain();
  assert.equal(browser.writes.length, finished);
  assert.deepEqual(browser.saved().juegos, {});
  assert.equal(browser.saved().n, 2);
});

test('una pestaña con un rol anterior no alterna la cuenta al recibir eventos o mantener el reloj', () => {
  const browser = origin();
  const first = browser.open();
  first.start(); first.lose();
  const associated = browser.open({ asociado: true });
  associated.start(); associated.lose();
  browser.drain();
  const realWrites = browser.writes.length;
  for (let i = 0; i < 10; i++) {
    browser.advance(1000); first.pulse(); associated.pulse(); browser.drain();
  }
  assert.equal(browser.writes.length, realWrites);
  assert.equal(browser.saved().n, 9);
  assert.equal(browser.saved().aso, true);
});

test('una escritura bloqueada deja el movimiento y la pérdida en memoria y luego agrega ambos a lo guardado', () => {
  const browser = origin();
  const first = browser.open(), other = browser.open();
  first.blocked = true;
  const a = first.start(31);
  assert.match(first.lose(), /Perdiste una vida/);
  assert.equal(first.lives.n, 2);
  assert.equal(browser.saved(), null);

  const b = other.start(32);
  other.lose();
  const ongoing = other.start(33);
  browser.drain();
  assert.equal(browser.saved().n, 2);
  assert.equal(first.lives.n, 1, 'El dueño del débito pendiente también ve el débito que sí se guardó');

  first.blocked = false;
  first.pulse(); browser.drain();
  assert.equal(browser.saved().n, 1);
  assert.deepEqual(new Set(browser.saved().resueltos), new Set([a, b]));
  assert.deepEqual(Object.keys(browser.saved().juegos), [ongoing]);
  assert.equal(other.lives.n, 1);
});

test('los débitos pendientes caducan al llegar a medianoche y la reposición sólo se guarda una vez', () => {
  const browser = origin();
  const first = browser.open(), other = browser.open();
  const a = first.start(31);
  first.blocked = true;
  first.lose();
  other.start(32); other.lose();
  browser.advance(MIDNIGHT - START - 1);
  assert.equal(first.lives.n, 1);
  assert.equal(other.lives.n, 2);
  assert.equal(other.lives.falta(), 1);
  const before = browser.writes.length;
  browser.advance(1);
  assert.equal(other.lives.n, 3);
  assert.equal(other.lives.falta(), 0);
  assert.equal(browser.writes.length, before, 'Consultar la reposición no escribe el registro');
  other.pulse(); browser.drain(); other.pulse();
  assert.equal(browser.writes.length - before, 1);
  assert.equal(browser.saved().n, 3);
  first.blocked = false;
  first.pulse(); browser.drain();
  assert.equal(browser.saved().n, 3, 'El débito del día anterior no alcanza el saldo nuevo');
  assert.ok(browser.saved().resueltos.includes(a));
});

test('un reset de otra pestaña descarta el cierre pendiente de una generación anterior', () => {
  const browser = origin();
  const first = browser.open(), other = browser.open();
  const old = first.start(31);
  first.blocked = true;
  first.lose();
  other.lives.reset();
  const current = other.start(32);
  browser.drain();
  first.blocked = false;
  first.pulse();
  assert.equal(first.lives.n, 3);
  assert.ok(!browser.saved().resueltos.includes(old));
  assert.deepEqual(Object.keys(browser.saved().juegos), [current]);
});

test('el reloj de reposición se ancla al servidor y el reloj Debug se congela sin escribir por segundo', async () => {
  const browser = origin();
  const tab = browser.open();
  tab.start(); tab.lose();
  tab.replyDate(START);
  await Promise.resolve();
  tab.wallShift = 2 * 86400000;
  assert.equal(tab.lives.n, 2);
  assert.equal(tab.lives.falta(), 15 * 60000);
  tab.context.DBG.congelar = true;
  const remain = tab.lives.falta(), before = browser.writes.length;
  browser.advance(15 * 60000); tab.pulse();
  assert.equal(tab.lives.falta(), remain);
  assert.equal(browser.writes.length, before);
  tab.context.DBG.congelar = false;
  assert.equal(tab.lives.falta(), remain);
  browser.advance(remain); tab.pulse();
  assert.equal(tab.lives.n, 3);
  assert.equal(browser.saved().t, null);
});

test('cada derrota de un invitado descuenta una vida incluso tras varios intentos y al cambiar de día', () => {
  const browser = origin();
  const first = browser.open(), other = browser.open();
  first.context.PROC.S.fails = other.context.PROC.S.fails = 2;
  first.start(); first.context.PERFIL.nivel(false);
  assert.match(first.lose(), /Perdiste una vida\. Te quedan: 2\./);
  other.start(); other.context.PERFIL.nivel(false);
  assert.match(other.lose(), /Perdiste una vida\. Te queda: 1\./);
  assert.equal(other.lives.n, 1);
  assert.equal(first.lives.n, 1);
  browser.advance(MIDNIGHT - START); other.pulse();
  other.start(); other.context.PERFIL.nivel(false);
  assert.match(other.lose(), /Perdiste una vida\. Te quedan: 2\./);
  assert.equal(other.lives.n, 2);
});

test('un perfil con horas y días nulos vuelve a permitir Inicio, una partida y su resultado', () => {
  const browser = origin();
  browser.records.set(PROFILE, JSON.stringify({ sesiones: 4, horas: null, dias: null, resumen: '2026-12-07', racha: 'rota' }));
  const tab = browser.open(), perfil = tab.context.PERFIL;
  assert.equal(perfil.racha(), 0);
  tab.start(); perfil.jugo(); perfil.nivel(true, 2); tab.win();

  const saved = JSON.parse(browser.records.get(PROFILE));
  assert.equal(saved.sesiones, 5);
  assert.equal(saved.horas.length, 24);
  assert.equal(saved.horas.reduce((total, count) => total + count, 0), 1);
  assert.equal(saved.racha, 1);
  assert.deepEqual(saved.dias['2026-12-16'], { s: 0, g: 1, p: 0, e: 2, sv: 0 });
  assert.equal(tab.lives.n, 3);
});

test('los resultados conservan actividad válida cuando otras entradas están incompletas', () => {
  const browser = origin();
  browser.records.set(PROFILE, JSON.stringify({
    resumen: '2026-12-07', racha: 5, ultimoDia: '2026-12-15', perdonDia: '2026-12-16', esperas: 'ayer',
    sinVidasT: START - 60000, horas: [2, 'no'],
    dias: {
      '2026-12-08': null, '2026-12-09': { g: 4, e: 7, s: 250 }, '2026-12-10': { g: 'no', e: 1 },
      '2026-12-11': 8, '2026-12-12': [], '2026-12-16': { g: 1, e: 2, p: false },
    },
  }));
  const tab = browser.open(), perfil = tab.context.PERFIL;
  assert.equal(perfil.racha(), 5);
  perfil.jugo(); perfil.nivel(true, 3);

  const saved = JSON.parse(browser.records.get(PROFILE));
  assert.equal(saved.horas[0] >= 2, true);
  assert.ok(saved.horas.every(Number.isSafeInteger));
  assert.deepEqual(saved.esperas, [1]);
  assert.equal(saved.racha, 6);
  assert.equal(saved.perdonDia, undefined, 'Se retira el marcador de la bonificación antigua');
  assert.deepEqual(saved.dias['2026-12-16'], { s: 0, g: 2, p: 0, e: 5, sv: 0 });
});

test('recargar con checkpoint válido conserva el marcador hasta retomarlo y renovar su dueño', () => {
  const browser = origin();
  const first = browser.open(), a = first.start(31);
  const reloaded = browser.open({ session: first.session, navigation: 'reload', resume: { keepLife: id => id === a } });
  assert.equal(reloaded.lives.n, 3);
  assert.ok(browser.saved().juegos[a]);

  reloaded.lives.cancelAttempt(a);
  const b = reloaded.start(31);
  first.lives.latido(); first.win();
  browser.drain();
  assert.ok(browser.saved().resueltos.includes(a));
  assert.deepEqual(Object.keys(browser.saved().juegos), [b]);
  assert.match(reloaded.lose(), /Perdiste una vida/);
  assert.equal(first.lives.n, 2);
});
