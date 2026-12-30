'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { createRequire } = require('node:module');
const read = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');
function fixture(file, name) {
  const filename = path.join(__dirname, file), text = fs.readFileSync(filename, 'utf8'), end = text.indexOf('\ntest(');
  assert.ok(end > 0, 'El fixture debe terminar antes de registrar sus casos.');
  const c = vm.createContext({ require: createRequire(filename), __dirname, console, Buffer, process, URLSearchParams, AbortSignal });
  vm.runInContext(text.slice(0, end) + '\nglobalThis.fixture=' + name + ';', c, { filename });
  return c.fixture;
}
const audio = fixture('audio.test.cjs', 'audio');
const settle = async () => { for (let n = 0; n < 30; n++) await Promise.resolve(); };

test('Inicio y Configuración no vuelven a incluir colección, práctica ni opciones de accesibilidad retiradas', () => {
  const manifest = JSON.parse(read('manifest.json')).runtime;
  for (const removed of ['stock.js','mastery.js','practice.js','hint-presentation.js','daily-calendar.js'])
    assert.equal(manifest.includes(removed),false,removed);
  const ui = read('ui.js'), menu = ui.slice(0, ui.indexOf('function AVINTRO('));
  const html = read('index.template.html').split('<body')[1];
  for (const text of [menu, html]) {
    assert.doesNotMatch(text, /btnCollection|btnPractice|cfgCollection|cfgKnown|cfgPractice|cfgMotion|cfgTextLarge|cfgRestart|cfgRules/);
  }
  assert.match(menu, /id="cfgTut"/);
  assert.match(menu, /id="cfgDbg"/);
  assert.equal((html.match(/id="btnRetry"/g) || []).length, 1);
});
test('AudioContext indisponible no rompe el gesto y un gesto posterior puede recuperar audio', () => {
  const h = audio(), available = h.ctx.AudioContext;
  h.ctx.AudioContext = class { constructor() { throw Error('AudioContext temporalmente indisponible'); } };
  assert.doesNotThrow(() => h.gesture()); assert.equal(h.snd.stats().tracks, 0);
  h.ctx.AudioContext = available; h.gesture(); assert.equal(h.playingMusic().length, 1);
});

test('un play musical rechazado o que arroja permite reintentar con el siguiente gesto', async () => {
  for (const synchronous of [false, true]) {
    const h = audio(), Audio = h.ctx.Audio; let first = true;
    h.ctx.Audio = class extends Audio { play() {
      if (first) { first = false; if (synchronous) throw Error('Gesto todavía no autorizado'); return Promise.reject(Error('Gesto todavía no autorizado')); }
      return super.play();
    } };
    assert.doesNotThrow(() => h.gesture()); await settle(); assert.equal(h.playingMusic().length, 0);
    h.gesture(); await settle(); assert.equal(h.music.length, 1); assert.equal(h.playingMusic().length, 1); assert.equal(h.music[0].plays, 1);
  }
});

const homeSource = () => {
  const source = read('ui.js');
  return source.slice(source.indexOf('const HOME ='), source.indexOf('/* ---------- Configuración'));
};
test('Inicio conserva el avance y omite la racha incluso al jugar días seguidos. Las partidas guardadas llevan al mapa', () => {
  const html = read('index.template.html');
  assert.match(html, /id="btnAv"[^>]*>Aventura<\/button>/);
  for (const allowed of [false, true]) {
    let maps = 0, avisos = 0, carteles = 0;
    const nodes = new Map(), node = selector => {
      if (!nodes.has(selector)) nodes.set(selector, { classList: { add() {} } }); return nodes.get(selector);
    };
    const c = vm.createContext({ $: node, P: { tut: true }, P12: { aventura: () => avisos++ }, NAMES: {}, RESUME: { data: () => ({ n: 15, resetAt: 0 }) },
      PROC: { S: { n: 27 }, MAX: 80, map: () => maps++, barrioOf: () => ({ name: 'San Telmo' }) },
      DIA: { homeStatus: () => 'play', records: () => ({ siempre: { puntos: 567 } }) }, PERFIL: { racha: () => 2 },
      avLibre: () => allowed, AV_ASO: '', exclusivo: () => carteles++, cancelPendingGeneration() {}, show() {}, resumenSemana() {} });
    vm.runInContext(homeSource() + '\nglobalThis.home=HOME;', c); c.home.show();
    assert.equal(node('#avNote').textContent, allowed ? 'Nivel 27 · San Telmo' : 'Desde el nivel 11: solo Asociados');
    assert.equal(node('#diaNote').textContent, '');
    assert.doesNotMatch(html, /id="rachaNote"/);
    assert.ok(!nodes.has('#rachaNote'));
    node('#btnAv').onclick(); assert.equal(maps, +allowed); assert.equal(avisos, +allowed); assert.equal(carteles, +!allowed);
  }
});
test('Inicio muestra el acceso inicial y usa el mismo estado para el texto y la acción de Diario', () => {
  const nodes = new Map(), seen = [], node = key => {
    if (!nodes.has(key)) nodes.set(key, { setAttribute(name, value) { this[name] = value; }, classList: { add() {} } });
    return nodes.get(key);
  };
  let status;
  const c = vm.createContext({ $: node, APP: { app: false }, P: { tut: true }, P12: { asociado: false }, NAMES: {},
    RESUME: { data: () => null }, PROC: { S: { n: 1 }, MAX: 80 },
    DIA: { homeStatus: () => status, records: () => ({ siempre: { puntos: 0 } }), play: () => seen.push('play'), verResultado: () => seen.push('result') },
    PERFIL: { racha: () => 0 }, exclusivo: () => seen.push('archive'), cancelPendingGeneration() {}, show() {}, resumenSemana() {} });
  vm.runInContext(homeSource() + '\nglobalThis.home=HOME;', c);
  for (const [key, label, blocked, action] of [
    ['loading','Partida del día',true,null], ['future','Partida del día',true,null],
    ['play','Partida del día',false,'play'], ['resume','Partida del día',false,'play'],
    ['result','Partida del día',false,'result'], ['busy','Partida del día',false,'play'], ['archive','Partida del día',false,'archive']
  ]) {
    status = key; c.home.show();
    const button = node('#btnDia');
    assert.ok(button.innerHTML.endsWith('<span>' + label + '</span>')); assert.equal(button.disabled, blocked);
    assert.equal(node('#diaNote').textContent, key==='future' ? 'Este desafío todavía no está disponible.' : key==='archive' ? 'Solo Asociados' : '');
    assert.ok(!nodes.has('#rachaNote'));
    seen.length = 0; button.onclick(); assert.deepEqual(seen, action ? [action] : []);
  }
  status = 'play'; c.home.show();
  assert.equal(node('#avNote').textContent, '');
  assert.equal(node('#diaNote').textContent, '');
});
