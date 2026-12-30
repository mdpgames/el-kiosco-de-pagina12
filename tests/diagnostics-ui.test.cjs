'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');
const debug = ui.slice(ui.indexOf('const DBGUI = (() => {'), ui.indexOf('\nwindow.__kiosco ='));
function panel() {
  const elements = new Map(), records = [], calls = [], storage = new Map(); let dailyStarted = false, modalHTML = '';
  class Element {
    constructor(tag) {
      this.tagName = tag.toUpperCase(); this.hidden = false; this.value = '1'; this.handlers = {};
      const classes = new Set(); this.classList = { contains: k => classes.has(k), add: k => classes.add(k), remove: k => classes.delete(k), toggle(k, on) { if (on) classes.add(k); else classes.delete(k); } };
    }
    set id(id) { this._id = id; elements.set('#' + id, this); }
    get id() { return this._id; }
    set innerHTML(html) { for (const match of html.matchAll(/id="([^"]+)"/g)) { const e = new Element('button'); e.id = match[1]; } }
    setAttribute() {}
    addEventListener(name, f) { this.handlers[name] = f; }
    closest() { return this; }
    focus() { doc.activeElement = this; }
  }
  const doc = { createElement: tag => new Element(tag), body: { append() {} }, addEventListener() {}, getElementById: id => elements.get('#' + id), activeElement: null };
  for (const id of ['game', 'modal', 'ad', 'home', 'map']) { const e = new Element('div'); e.id = id; e.classList.toggle('off', id !== 'game'); }
  const ctx = vm.createContext({ document: doc, $: selector => elements.get(selector), setInterval() {}, URL, location: { href: 'https://example.test/', search: '', replace: u => calls.push(['reload', u]) },
    localStorage: { getItem: k => storage.get(k) || null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) },
    sessionStorage: { getItem: k => storage.get(k) || null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) },
    P12: { prueba: true, cuenta: 'free', asociado: false }, ADS: false,
    DBG: { forceStars: null, toggle: k => calls.push(['toggle', k]) },
    DIAG: { active: false, maxText: 1024, ensureSandbox() { calls.push(['ensure']); return this.active; }, exitSandbox() { calls.push(['exit']); },
      record(type, data) { records.push([type, data]); calls.push(['record', type]); }, data() { return {}; },
      verify() { calls.push(['verify']); return { ok: true, steps: 2, remaining: 4, notes: [] }; },
      download() { calls.push(['download']); return { ok: true, steps: 2, remaining: 4, notes: [] }; },
      importJSON(text) { calls.push(['import', text]); return { verification: { ok: false, errors: ['JSON inválido'] } }; } },
    PROC: { MAX: 80, S: { n: 1, done: {}, fails: 0, D: 1, effP: 1 }, versionInfo: () => ({ rulesVersion: 'av-stars-v1', dailyVersion: 'v2' }),
      ir: n => calls.push(['ir', n]), estrellas: n => calls.push(['stars', n]), replay: n => calls.push(['play', n]), reset: () => calls.push(['resetAdventure']), map() {} },
    VIDAS: { n: 5, MAXA: 5, MAXN: 3, falta: () => 0, poner: n => calls.push(['lives', n]), sinCobro() {}, adelantar() {}, reset: () => calls.push(['resetLives']) },
    DIA: { adapt: () => false, reset: () => calls.push(['resetDaily']), resetRecords: () => calls.push(['resetRecords']), started: () => dailyStarted, begin() { dailyStarted = true; calls.push(['dailyBegin']); } }, AD: { hoy: () => ({ vistos: 0 }) }, TUT: { largo: () => false },
    CFG: { open() { calls.push(['configuration']); } }, HOME: { show() { calls.push(['home']); } }, APP: { hoy: () => '2026-12-16' }, UI_FOCUS: { sync() {} },
    CLOCK:{sync(){}, format:n=>n,left:g=>g.L.seconds}, G: { elapsedMs:0, n: 1, mode: 'av', used: 0, score: 0, hints: 3, undos: 3, L: { seconds: 5, par: 1, seed: 123, campaignVersion: 1, generatorVersion: 2 }, over: false },
    hud() {}, win() { calls.push(['win', ctx.DBG.forceStars]); }, perderNivel: reason => calls.push(['lose', reason]), startLevel() {},
    PERFIL: { reset: () => calls.push(['resetProfile']) }, P: {}, save() { calls.push(['save']); },
    modal(html) { modalHTML = html; const container = elements.get('#modal'); container.classList.remove('off'); container.innerHTML = html; } });
  vm.runInContext(debug + '\nglobalThis.panel = DBGUI;', ctx); ctx.panel.abrir();
  const click = id => elements.get('#dbg').handlers.click({ target: elements.get('#d_' + id) });
  return { ctx, calls, records, elements, doc, click, storage, html: () => modalHTML };
}

test('toda mutación Debug entra antes al sandbox; fuera de él no fuerza resultados ni toca vidas/progreso', () => {
  const h = panel();
  for (const action of ['g0', 'g1', 'perder', 'stuck', 'quit', 'pts', 'v0', 'ir', 'jugar', 'e3']) h.click(action);
  assert.deepEqual(h.calls, Array.from({ length: 10 }, () => ['ensure'])); assert.equal(h.records.length, 0); assert.equal(h.ctx.G.score, 0);
});

test('cero estrellas y todos los motivos de derrota pasan por la API sintética y restauran el override', () => {
  const h = panel(); h.ctx.DIAG.active = true; h.click('g0');
  assert.ok(h.calls.some(c => c[0] === 'win' && c[1] === 0)); assert.equal(h.ctx.DBG.forceStars, null);
  assert.equal(h.records[0][0], 'force-win'); assert.equal(h.records[0][1].stars, 0);
  for (const action of ['perder', 'stuck', 'quit']) h.click(action);
  assert.deepEqual(h.calls.filter(c => c[0] === 'lose').map(c => c[1]), ['time', 'stuck', 'quit']);
  assert.deepEqual(h.records.filter(r => r[0] === 'force-loss').map(r => r[1].reason), ['time', 'stuck', 'quit']);
});

test('verificar y exportar son lectura: conservan el foco del panel y no habilitan sandbox ni usan HTML importado', () => {
  const h = panel(), focus = h.doc.activeElement;
  h.click('checkTrace'); h.click('exportTrace'); h.elements.get('#d_diagJSON').value = '<script>secret</script>'; h.click('verifyTrace');
  assert.equal(h.calls.some(c => c[0] === 'ensure'), false); assert.equal(h.records.length, 0); assert.equal(h.doc.activeElement, focus);
  assert.equal(h.elements.get('#d_diagStatus').textContent, 'No verificado: JSON inválido');
  assert.ok(h.elements.get('#d_info').textContent.includes('semilla 123')); assert.ok(h.elements.get('#d_info').textContent.includes('PROGRESO REAL'));
});

test('resultado diario sintético antes de mover inicia el intento aislado antes de registrar y presentar, una sola vez', () => {
  for (const action of ['g0', 'perder', 'stuck', 'quit']) {
    const h = panel(); h.ctx.DIAG.active = true; h.ctx.G.mode = 'dia'; h.click(action);
    const begin = h.calls.findIndex(c => c[0] === 'dailyBegin'), record = h.calls.findIndex(c => c[0] === 'record'), result = h.calls.findIndex(c => ['win', 'lose'].includes(c[0]));
    assert.ok(begin >= 0 && begin < record && record < result, action);
    h.click(action); assert.equal(h.calls.filter(c => c[0] === 'dailyBegin').length, 1, action);
  }
  const real = panel(); real.ctx.G.mode = 'dia'; real.click('g0'); assert.equal(real.calls.some(c => c[0] === 'dailyBegin'), false);
});

test('Borrar progreso de Debug requiere sandbox y confirmación propia, sin depender de Configuración', () => {
  const blocked = panel(); blocked.click('borrar');
  assert.deepEqual(blocked.calls, [['ensure']]); assert.equal(blocked.html(), '');
  const h = panel(); h.ctx.DIAG.active = true;
  Object.assign(h.ctx.P, { best: { 1: { stars: 3 } }, open: 7, tut: true, avIntro: true, vistas: { caja: true } });
  h.storage.set('kiosco-anuncios', 'fixture');
  const before = JSON.stringify(h.ctx.P);
  h.click('borrar');
  assert.match(h.html(), /¿Borrar progreso de prueba\?/); assert.match(h.html(), />Cancelar<|>Borrar</);
  assert.equal(h.calls.some(c => /^(reset|save|configuration)/.test(c[0])), false);
  assert.equal(JSON.stringify(h.ctx.P), before);
  const confirm = h.elements.get('#dbgResetOk');
  h.elements.get('#modal').classList.add('off'); confirm.onclick();
  assert.equal(h.calls.some(c => c[0].startsWith('reset')), false, 'Cancelar no borra datos.');
  h.click('borrar'); const accepted = h.elements.get('#dbgResetOk'); accepted.onclick(); accepted.onclick();
  assert.deepEqual(h.calls.filter(c => /^(reset|save|home)/.test(c[0])), [
    ['resetAdventure'], ['save'], ['resetDaily'], ['resetRecords'], ['resetLives'], ['resetProfile'], ['home']
  ]);
  assert.equal(JSON.stringify(h.ctx.P), JSON.stringify({ best: {}, open: 1, tut: false, avIntro: false, vistas: {} }));
  assert.equal(h.storage.has('kiosco-anuncios'), false);
  assert.equal(h.calls.some(c => c[0] === 'configuration'), false);
});

test('una confirmación de borrado de Debug deja de valer fuera del entorno aislado', () => {
  const h = panel(); h.ctx.DIAG.active = true; h.click('borrar');
  const confirm = h.elements.get('#dbgResetOk'); h.ctx.DIAG.active = false; confirm.onclick();
  assert.equal(h.calls.some(c => /^(reset|save|home)/.test(c[0])), false);
});
