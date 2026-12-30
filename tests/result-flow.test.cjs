const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');
const IMPRENTA_SRC = (s => s.slice(s.indexOf('const IMPRENTA = (() => {'), s.indexOf('const ASOC = {')) + '\nglobalThis.IMPRENTA=IMPRENTA;')(source('lives.js'));

function browser({ storage = new Map(), reduced = false, mediaSupport = true, legacyMedia = false } = {}) {
  let now = 0, timerId = 0, hudCalls = 0, readyCalls = 0;
  const timers = new Map(), mediaListeners = [], sounds = [], vibrations = [];
  function later(fn, delay = 0) { timers.set(++timerId, { at: now + delay, fn }); return timerId; }
  function advance(ms) {
    const end = now + ms;
    for (;;) {
      const next = [...timers.entries()].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      timers.delete(next[0]); now = next[1].at; next[1].fn();
    }
    now = end;
  }
  const match = (element, selector) => selector === '*' || selector.split('.').slice(1).every(name => element.classList.contains(name));
  class Element {
    constructor(tag = 'div') {
      this.tagName = tag.toUpperCase(); this.children = []; this.className = ''; this.attributes = new Map(); this.animations = [];
      this.style = { setProperty(key, value) { this[key] = value; } }; this.hidden = false;
      this.clientWidth = 360; this.clientHeight = 640; this.offsetHeight = 60; this.offsetTop = 50;
      const names = () => new Set(this.className.split(/\s+/).filter(Boolean));
      this.classList = { contains: name => names().has(name), add: (...items) => { this.className = [...new Set([...names(), ...items])].join(' '); },
        remove: (...items) => { this.className = [...names()].filter(name => !items.includes(name)).join(' '); } };
    }
    get isConnected() { return this.root || !!this.parentNode?.isConnected; }
    setAttribute(key, value) { this.attributes.set(key, String(value)); if (key === 'class') this.className = value; if (key === 'id') this.id = value; }
    getAttribute(key) { return this.attributes.get(key) ?? null; }
    appendChild(child) { child.parentNode = this; this.children.push(child); return child; }
    after(child) { this.parentNode?.appendChild(child); }
    remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(child => child !== this); this.parentNode = null; }
    set innerHTML(html) {
      this.children = [];
      const stack = [this], voids = new Set(['img', 'path', 'circle', 'rect', 'stop', 'br', 'input']);
      for (const token of String(html).matchAll(/<(\/?)([\w-]+)([^>]*)>|([^<]+)/g)) {
        if (token[4]) { const parent = stack.at(-1); parent.textContent = (parent.textContent || '') + token[4]; continue; }
        if (token[1]) { if (stack.length > 1 && stack.at(-1).tagName.toLowerCase() === token[2]) stack.pop(); continue; }
        const element = new Element(token[2]);
        for (const attribute of token[3].matchAll(/([\w-]+)="([^"]*)"/g)) element.setAttribute(attribute[1], attribute[2]);
        stack.at(-1).appendChild(element);
        if (!voids.has(token[2]) && !token[3].endsWith('/')) stack.push(element);
      }
    }
    insertAdjacentHTML(position, html) {
      assert.equal(position, 'afterbegin');
      const holder = new Element(); holder.innerHTML = html;
      for (const child of holder.children) child.parentNode = this;
      this.children.unshift(...holder.children);
    }
    querySelectorAll(selector) {
      const result = [];
      for (const child of this.children) { if (match(child, selector)) result.push(child); result.push(...child.querySelectorAll(selector)); }
      return result;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    getBoundingClientRect() { return this.rect || { left: 0, top: 0, right: 360, bottom: 640, width: 360, height: 640 }; }
    getAnimations() { return this.animations.filter(animation => animation.playState === 'running'); }
    animate(_frames, options) {
      const animation = { playState: 'running', cancel() { if (this.playState !== 'running') return; this.playState = 'idle'; timers.delete(this.timer); this.oncancel?.(); },
        finish() { if (this.playState !== 'running') return; this.playState = 'finished'; timers.delete(this.timer); this.onfinish?.(); } };
      animation.timer = later(() => animation.finish(), options.duration + (options.delay || 0));
      this.animations.push(animation); return animation;
    }
    cloneNode(deep) { const copy = new Element(this.tagName); copy.className = this.className; if (deep) this.children.forEach(child => copy.appendChild(child.cloneNode(true))); return copy; }
  }
  const html = new Element('html'); html.root = true;
  const app = html.appendChild(new Element()), game = app.appendChild(new Element()), board = game.appendChild(new Element());
  const hud = game.appendChild(new Element()), stat = hud.appendChild(new Element()); stat.className = 'stat';
  game.rect = { left: 0, top: 0, right: 390, bottom: 844, width: 390, height: 844 };
  hud.rect = { left: 100, top: 50, right: 300, bottom: 100, width: 200, height: 50 }; stat.rect = hud.rect;
  const nodes = new Map([['#app', app], ['#game', game], ['#board', board], ['#game>.hud', hud]]);
  const select = selector => {
    if (nodes.has(selector)) return nodes.get(selector);
    if (selector.startsWith('#board ')) return board.querySelector(selector.slice(7));
    return null;
  };
  const media = { matches: reduced };
  if (legacyMedia) media.addListener = listener => mediaListeners.push(listener);
  else media.addEventListener = (_name, listener) => mediaListeners.push(listener);
  const document = { documentElement: html, hidden: false, createElement: tag => new Element(tag),
    getElementById: id => html.querySelectorAll('*').find(element => element.id === id) || null,
    addEventListener() {} };
  const ctx = vm.createContext({
    APP: { app: false }, TEST: null, document, console, Date, Math, Map, Set, WeakSet, JSON, encodeURIComponent,
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    G: { n: 2, mode: 'av', used: 4, m: 1, score: 100, box: [], boxFly: 0, over: false, geo: { iw: 40 }, shelfEls: [] },
    Z: 1, els: new Map(), $: select, SPR: name => name + '.webp',
    performance: { now: () => now }, navigator: { vibrate: value => vibrations.push(value) },
    setTimeout: later, clearTimeout: id => timers.delete(id), setInterval: () => 0,
    addEventListener() {}, hud: () => { hudCalls++; }, clearSel() {}, clearHint() {}
  });
  if (mediaSupport) ctx.matchMedia = query => query.includes('prefers-reduced-motion') ? media : { matches: false };
  ctx.window = ctx;
  vm.runInContext(source('state.js') + '\nglobalThis.STATE=STATE;', ctx);
  vm.runInContext(source('accessibility.js') + '\nglobalThis.ACCESS=ACCESS; globalThis.MOTION=MOTION;', ctx);
  vm.runInContext(source('audio.js'), ctx);
  vm.runInContext(IMPRENTA_SRC, ctx);
  vm.runInContext(source('effects.js') + '\nglobalThis.ARTE=ARTE; globalThis.CIERRE=CIERRE; globalThis.CAJA=CAJA; globalThis.FX=FX; SND.play=(...args)=>globalThis.sounds.push(args);', Object.assign(ctx, { sounds }));
  ctx.ARTE.listo = () => { readyCalls++; };
  return { ctx, storage, html, board, game, media, timers, vibrations, sounds, Element, advance,
    system(value) { media.matches = value; mediaListeners.forEach(listener => listener({ matches: value })); },
    get ready() { return readyCalls; }, get hudCalls() { return hudCalls; } };
}

const settle = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };
function section(text, from, to) {
  const start = text.indexOf(from), end = text.indexOf(to, start + from.length);
  assert.ok(start >= 0 && end > start, from); return text.slice(start, end);
}
function resultHarness({ mode = 'av', stars = 3, reduced = false, immediateArt = false, realArt = false, left = 40, penalty = 0 } = {}) {
  const h = browser({ reduced }), ctx = h.ctx, flow = source('flow.js'), board = source('board.js');
  const calls = { lifeWon: 0, lifeLost: 0, progress: [], daily: [], profile: [], modal: [], winFX: 0, starFX: 0, medalFX: 0 };
  const modalRoot = h.game.parentNode.appendChild(new h.Element()), home = h.game.parentNode.appendChild(new h.Element()), map = h.game.parentNode.appendChild(new h.Element());
  modalRoot.className = 'off'; home.className = 'off'; map.className = 'off';
  for (const node of [h.game, home, map]) node.classList.toggle = (name, value) => value ? node.classList.add(name) : node.classList.remove(name);
  const baseSelect = ctx.$;
  ctx.$ = selector => {
    if (selector === '#modal') return modalRoot;
    if (selector === '#modal .card') return modalRoot.querySelector('.card');
    if (selector === '#home') return home; if (selector === '#map') return map;
    if (/^#r[A-Z]/.test(selector)) return modalRoot.querySelectorAll('*').find(node => node.id === selector.slice(1)) || null;
    return baseSelect(selector);
  };
  Object.defineProperty(h.Element.prototype, 'outerHTML', { configurable: true, set(html) {
    for (const match of html.matchAll(/([\w-]+)="([^"]*)"/g)) this.setAttribute(match[1], match[2]);
  } });
  let releaseArt;
  const art = new Promise(resolve => { releaseArt = resolve; });
  const actualSkip = ctx.ARTE.skip;
  if (!realArt) ctx.ARTE.ganar = () => immediateArt || ctx.MOTION.reduced() || ctx.ARTE.skipped() ? Promise.resolve() : art;
  ctx.ARTE.skip = game => { const skipped = actualSkip(game); if (ctx.G === game) releaseArt(); return skipped; };
  ctx.FX.win = () => { calls.winFX++; };
  ctx.FX.star = () => { calls.starFX++; }; ctx.FX.medal = () => { calls.medalFX++; }; ctx.FX.lose = () => 900;
  ctx.G = { n: 4, mode, proc: mode === 'av', L: { seconds: 100, par: 4, shelves: [] }, sh: [],
    used: 6, elapsedMs:(100-left)*1000, score: 1000, pen: penalty, hints: 2, undos: 2, over: false, box: [], boxFly: 0, goal: null, g: 0, lock: new Set() };
  function mount(html) {
    for (const child of [...modalRoot.children]) child.remove();
    const card = modalRoot.appendChild(new h.Element()); card.className = 'card'; card.innerHTML = html;
    modalRoot.classList.remove('off'); return card;
  }
  Object.assign(ctx, {
    VIDAS: { n: 2, ganar() { calls.lifeWon++; return ''; }, perder() { calls.lifeLost++; return 'Perdiste una vida. Te quedan: ' + this.n + '.'; }, pintar() {} },
    PROC: { MAX: 80, S: { n: 4, done: {} }, done: (...args) => { calls.progress.push(args); return 0; } },
    DIA: { enviar() { calls.sentToApp = (calls.sentToApp || 0) + 1; }, fecha: () => '2026-12-16', bonus: m => ({ silver: 5000, gold: 10000 })[m] || 0, done(won, earnedStars) { calls.daily.push({ won, stars: earnedStars, score: ctx.G.score }); return 'gold'; }, guardar() {}, note: '',
      endButtons: () => '<button data-a="home">Inicio</button>', medalHTML: (_medal, hidden) => `<div class="medalbox${hidden ? '' : ' on'}" id="rMedal"${hidden ? ' style="visibility:hidden"' : ''}><b>Oro</b></div>` },
    PERFIL: { nivel: (...args) => calls.profile.push(args) }, starsFor: () => stars,
    LEVELS: Array(40), TEST: null, P: { best: {}, open: 1 }, save() {},
    STAR: active => `<svg data-lit="${active ? 1 : 0}"></svg>`, ofertaTres: () => '', avLibre: () => true,
    LOG() {}, hud() {}, nameOf: value => value, compact: () => ({ sh: ctx.G.sh }), KE: require('../src/engine.js'),
    wait: ms => new Promise(resolve => ctx.setTimeout(resolve, ms)),
    modal(html) { calls.modal.push(html); return mount(html); }, UI_FOCUS: { sync() {} }, requestAnimationFrame() {}
  });
  vm.runInContext(source('clock.js') + '\n' + section(flow, 'async function win()', 'function lose(') +
    section(flow, 'async function perderNivel(', '// Versión vidas: en Aventura'), ctx);
  vm.runInContext(section(board, 'function show(id)', '/* ---------- juego'), ctx);
  return { ...h, calls, modalRoot, releaseArt, mount,
    leave: () => { modalRoot.classList.add('off'); ctx.show('#home'); },
    earnedStars: () => ctx.$('#rStars')?.children.filter(node => node.getAttribute('data-lit') === '1').length || 0 };
}

test('salir durante la victoria con el mismo G no vuelve a abrir un resultado', async () => {
  const h = resultHarness(), same = h.ctx.G, pending = h.ctx.win();
  assert.equal(h.calls.lifeWon, 1); assert.equal(h.calls.progress.length, 1); assert.equal(h.calls.profile.length, 1);
  h.leave(); h.releaseArt(); await pending;
  assert.equal(h.ctx.G, same); assert.equal(h.calls.modal.length, 0); assert.equal(h.calls.winFX, 0);
  assert.equal(h.ctx.G.presentation.disposed, true); assert.equal(h.ctx.G.score, 1080);
});

test('omitir llena las estrellas y conserva una única victoria sin cargos extra', async () => {
  const h = resultHarness(), pending = h.ctx.win();
  h.ctx.G.presentation.skip(); h.ctx.G.presentation.skip(); await pending; await h.ctx.win();
  assert.equal(h.calls.modal.length, 1); assert.equal(h.earnedStars(), 3);
  assert.equal(h.calls.lifeWon, 1); assert.equal(h.calls.lifeLost, 0); assert.equal(h.calls.progress.length, 1); assert.equal(h.calls.profile.length, 1);
  assert.equal(h.ctx.G.used, 6); assert.equal(h.ctx.G.hints, 2); assert.equal(h.ctx.G.undos, 2); assert.equal(h.ctx.G.score, 1080);
  assert.equal(h.calls.winFX + h.calls.starFX, 0); assert.equal(h.ctx.$('#modal .card').querySelector('.skip-animation'), null);
});

test('ganar ofrece sólo siguiente y mapa, sin reinicio ni metas, conservando el progreso', async () => {
  const h=resultHarness({reduced:true});
  h.ctx.PROC.resultJourney=()=>({html:'',buttons:'<button data-a="improve">Mejorar</button>',completedCampaign:false});
  await h.ctx.win();
  assert.deepEqual([...h.calls.modal[0].matchAll(/data-a="([^"]+)"/g)].map(m=>m[1]),['map','next']);
  assert.deepEqual(h.calls.progress,[[true,3]]);assert.equal(h.calls.lifeWon,1);
  const last=resultHarness({reduced:true});last.ctx.G.n=80;last.ctx.PROC.resultJourney=()=>({html:'',completedCampaign:true});await last.ctx.win();
  assert.deepEqual([...last.calls.modal[0].matchAll(/data-a="([^"]+)"/g)].map(m=>m[1]),['map']);
});

test('sólo el nivel 80 muestra un cierre de campaña, los demás barrios pasan al siguiente nivel', async () => {
  const barrios = ['Boedo', 'Almagro', 'San Telmo', 'Barracas', 'La Boca', 'Abasto', 'Once', 'Mataderos'];
  const journey = require('../src/journey.js');
  for (const [idx, name] of barrios.entries()) {
    const h = resultHarness({ reduced: true, stars: 1 }), final = idx === 7;
    h.ctx.G.n = (idx + 1) * 10;
    h.ctx.PROC.resultJourney = n => ({ completedBarrio: true, completedCampaign: final,
      html: journey.resultHTML({ won:n }, { n, milestone:{ name } }) });
    await h.ctx.win();
    const heading = h.calls.modal[0].match(/<h1>([^<]+)<\/h1>/)[1];
    assert.equal(heading, final ? '¡Recorrido completo!' : '¡Góndola vacía!');
    assert.equal(h.earnedStars(),1); assert.deepEqual(h.calls.progress,[[true,1]]);
    assert.equal(h.ctx.$('#modal .card').querySelector('.journey-celebrate'), null);
    if (final) assert.equal(h.ctx.$('#modal .card').querySelector('.journey-finish').textContent, '80/80 niveles ganados.');
    else assert.equal(h.ctx.$('#modal .card').querySelector('.journey-finish'), null);
    assert.deepEqual([...h.calls.modal[0].matchAll(/data-a="([^"]+)"/g)].map(m => m[1]), final ? ['map'] : ['map', 'next']);
    assert.equal(h.calls.modal.length, 1);
  }
});

test('ganar con cero estrellas completa el nivel sin titular de barrio ni repetir el nivel', async () => {
  const h = resultHarness({ reduced: true, stars: 0, left: 0 });
  h.ctx.G.n = 70;
  h.ctx.PROC.barrioOf = () => ({ name: 'Once' });
  h.ctx.PROC.resultJourney = () => ({ completedBarrio: true, html: '<p>¡Completaste Once!</p>' });
  await h.ctx.win();
  assert.match(h.calls.modal[0], /<h1>¡Góndola vacía!<\/h1>/);
  assert.doesNotMatch(h.calls.modal[0], /Once|result-barrio-headline/);
  assert.equal(h.earnedStars(), 0); assert.equal(h.ctx.$('#rTime').textContent, '0:00');
  assert.match(h.calls.modal[0], /data-a="next">Siguiente nivel/);
  assert.deepEqual(h.calls.progress, [[true, 0]]); assert.equal(h.calls.lifeWon, 1);
});

test('perder conserva reintentar y mapa con un solo cobro, aunque el reinicio se haya movido a Configuración', async () => {
  const h=resultHarness({reduced:true,left:0});await h.ctx.perderNivel('time');
  assert.deepEqual([...h.calls.modal[0].matchAll(/data-a="([^"]+)"/g)].map(m=>m[1]),['map','retry']);
  assert.equal(h.calls.lifeLost,1);assert.equal(h.calls.progress.length,1);assert.equal(h.calls.profile.length,1);
});

test('al terminar el nivel 10 gratuito, el aviso aclara el límite y ofrece asociarse', async () => {
  const h = resultHarness({ reduced: true });
  h.ctx.G.n = 10;
  h.ctx.avLibre = n => n <= 10;
  await h.ctx.win();
  assert.match(h.calls.modal[0], /Terminaste los 10 niveles gratuitos de Aventura\. Para jugar desde el nivel 11, asociate/);
  assert.match(h.calls.modal[0], /data-a="asociate"/);
  assert.doesNotMatch(h.calls.modal[0], /data-a="next"/);
  assert.equal(h.calls.lifeLost, 0);
});

test('al perder se omite el recuento de productos y sólo Aventura informa el saldo de vidas', async () => {
  for (const [mode, pedido] of [['av',false],['av',true],['dia',false]]) {
    const h = resultHarness({ mode, reduced: true, left:0 });
    if (pedido) h.ctx.G.goal={t:'mate',n:1};
    h.ctx.G.sh = [{ f: ['mate', 'mate', null], b: [['radio', null, null]] }];
    await h.ctx.perderNivel('time');
    assert.match(h.calls.modal[0], /<h1>Se terminó el tiempo<\/h1>/);
    assert.doesNotMatch(h.calls.modal[0], /productos para vaciar la góndola|Te faltaron|Esta no cuenta/);
    if (mode === 'av') assert.match(h.calls.modal[0], /Perdiste una vida\. Te quedan: 2\./);
    else assert.doesNotMatch(h.calls.modal[0], /Perdiste una vida/);
    assert.equal(h.calls.lifeLost,mode==='av'?1:0);
  }
});

test('derrota real del nivel 3 tras un reintento muestra el saldo descontado una sola vez', async () => {
  const h = resultHarness({ reduced: true, left: 0 });
  const { ctx } = h;
  ctx.APP.hoy = () => '2026-12-18';
  Object.assign(ctx, { P12: { asociado: false }, ADS: false, DBG: { vidasInf: false } });
  ctx.PROC.S = { n: 3, fails: 1, done: {} };
  ctx.PROC.done = () => ctx.PROC.S.fails++;
  ctx.G.n = 3;
  ctx.G.sh = Array.from({ length: 3 }, () => ({ f: ['mate', 'radio', 'mate'], b: [] }));
  vm.runInContext(source('lives.js').replace('const IMPRENTA =', 'var IMPRENTA_NUEVA ='), ctx);
  ctx.VIDAS.poner(2);
  ctx.VIDAS.enCurso();
  await ctx.perderNivel('time');
  await ctx.perderNivel('time');
  assert.equal(ctx.VIDAS.n, 1);
  assert.equal(h.calls.modal.length, 1);
  assert.match(h.calls.modal[0], /Perdiste una vida\. Te queda: 1\./);
  assert.doesNotMatch(h.calls.modal[0], /Esta no cuenta|Te faltaron|productos para vaciar/);
});

test('las victorias de Aventura y Diario sólo muestran avisos ante problemas de guardado', () => {
  for (const mode of ['av', 'dia']) {
    const h = resultHarness({ mode, reduced: true });
    const api = mode === 'av' ? h.ctx.PROC : h.ctx.DIA;
    const current = { status: 'disabled', local: 'local' };
    let refresh;
    api.saveStatus = () => current;
    api.onSaveStatus = cb => { refresh = cb; return () => {}; };
    h.ctx.G.won = true;
    vm.runInContext(section(source('flow.js'), 'function saveMessage(', '/* ---------- deshacer ---------- */'), h.ctx);
    h.ctx.modal(mode === 'av' ? '<p class="result-outcome">Nivel ganado.</p>' : '<p class="daily-medal-meaning">Oro</p>');
    const warning = h.modalRoot.querySelectorAll('*').find(e => e.getAttribute('aria-live') === 'polite');
    assert.ok(warning.hidden);
    current.status = 'pending'; refresh(); assert.ok(warning.hidden);
    current.status = 'rejected'; refresh(); assert.equal(warning.hidden, false);
    assert.match(warning.textContent, /No se pudo sincronizar/);
    current.local = 'memory'; refresh(); assert.match(warning.textContent, /hasta cerrar/);
    current.status = 'confirmed'; refresh(); assert.ok(warning.hidden);
    assert.equal(warning.textContent, '');
  }
});

test('Reiniciar depende de tener vidas y el resultado comunica los segundos extra de reintento', async () => {
  for (const [granted, lives, retry] of [[0, 2, true], [2, 2, true], [2, 0, false]]) {
    const h = resultHarness({ reduced: true });
    h.ctx.VIDAS.n = lives; h.ctx.PROC.done = () => granted;
    await h.ctx.perderNivel('time');
    assert.match(h.calls.modal[0], /Perdiste una vida/); assert.equal(h.calls.lifeLost,1);
    assert.equal(h.calls.modal[0].includes('data-a="retry"'), retry);
    assert.equal(h.calls.modal[0].includes('2 segundos extra al reintentar'), granted > 0);
    assert.doesNotMatch(h.calls.modal[0], /movimientos|Reintentar no cuesta/);
  }
});

test('cancelar internamente la presentación diaria conserva total, bonus y medalla definitivos sin volver a guardar', async () => {
  const h = resultHarness({ mode: 'dia', penalty: 100 }), pending = h.ctx.win();
  assert.equal(h.calls.daily[0].score, 980); h.ctx.G.presentation.skip(); await pending;
  assert.equal(h.ctx.$('#rScore').textContent, '10.980'); assert.equal(h.ctx.$('#rBonus').textContent, '+80');
  assert.notEqual(h.ctx.$('#rMedal').style.visibility, 'hidden'); assert.equal(h.ctx.$('#rMedal').classList.contains('on'), true);
  assert.equal(h.calls.daily.length, 1); assert.equal(h.calls.lifeWon + h.calls.lifeLost, 0); assert.equal(h.calls.medalFX, 0);
});

test('movimiento reducido inicial completa el resultado sin pausas ni cargos adicionales', async () => {
  const h = resultHarness({ reduced: true }); await h.ctx.win();
  assert.equal(h.earnedStars(), 3); assert.equal(h.calls.progress.length, 1); assert.equal(h.calls.lifeWon, 1);
  assert.equal(h.calls.winFX + h.calls.starFX, 0); assert.equal(h.ctx.G.score, 1080);
});

test('cambiar a reducido durante el festejo libera la espera y completa las estrellas', async () => {
  const h = resultHarness(), pending = h.ctx.win();
  h.ctx.ACCESS.set('motion', 'reduced'); await pending;
  assert.equal(h.ctx.G.presentation.skipped, true); assert.equal(h.earnedStars(), 3);
  assert.equal(h.calls.lifeLost, 0); assert.equal(h.calls.progress.length, 1); assert.equal(h.ctx.G.used, 6);
});

test('un nuevo G durante el cierre breve no recibe sonidos, modal ni valores del resultado viejo', async () => {
  const h = resultHarness(), pending = h.ctx.win(), old = h.ctx.G;
  old.presentation.dispose(); h.ctx.G = { ...old, mode: 'dia', score: 222, presentation: null };
  const card = h.mount('<div id="rMedal"></div>'); h.releaseArt(); await pending;
  assert.equal(h.ctx.G.score, 222); assert.equal(h.ctx.$('#modal .card'), card);
  assert.equal(h.calls.modal.length, 0); assert.equal(h.calls.winFX + h.calls.medalFX, 0);
});

test('el resultado automático contiene valores y estrellas definitivos sin botón ni conteos posteriores', async () => {
  for (const mode of ['av', 'dia', 'test']) {
    const h = resultHarness({ mode, immediateArt: true, penalty: 100 });
    await h.ctx.win();
    assert.equal(h.ctx.G.presentation.disposed, true); assert.equal(h.calls.modal.length, 1);
    assert.equal(h.game.querySelector('.skip-animation'), null); assert.equal(h.modalRoot.querySelector('.skip-animation'), null);
    assert.equal(h.ctx.G.score, 980);
    if (mode === 'dia') {
      assert.equal(h.ctx.$('#rScore').textContent, '10.980'); assert.equal(h.ctx.$('#rBonus').textContent, '+80');
      assert.equal(h.ctx.$('#rMedal').classList.contains('on'), true); assert.equal(h.calls.medalFX, 1);
    } else { assert.equal(h.earnedStars(), 3); assert.equal(h.calls.starFX, 1); }
    const html = h.calls.modal[0], sounds = h.sounds.length; h.advance(5000); await settle();
    assert.equal(h.calls.modal[0], html); assert.equal(h.sounds.length, sounds);
  }
});

test('la caja queda a la vista antes del resultado y el cierre no cobra ni guarda dos veces', async () => {
  for (const mode of ['av', 'dia']) {
    const h = resultHarness({ mode, realArt: true });
    h.ctx.CAJA.reset(); h.ctx.CAJA.fly(new h.Element('img'), 'mate');
    // resolveShelf deja300ms para la última venta; desde ahí se usa el scheduleEnd de producción.
    h.advance(300);
    const board = source('board.js');
    vm.runInContext(section(board, 'function scheduleEnd()', 'async function resolveShelf('), h.ctx);
    let pending; h.ctx.checkEnd = () => { pending = h.ctx.win(); };
    h.ctx.scheduleEnd(); h.advance(240); await settle();
    assert.equal(h.calls.modal.length, 0); assert.equal(h.ctx.G.box.length, 1);
    h.advance(1500); await settle();
    assert.equal(h.calls.modal.length, 0);
    assert.equal(h.game.querySelector('.caja.final').querySelector('.caja-items').children.length, 1);
    h.advance(400); await settle(); await pending;
    assert.equal(h.calls.modal.length, 1); assert.equal(h.ctx.G.presentation.disposed, true);
    assert.equal(h.ctx.G.score, 1080); assert.equal(h.ctx.G.used, 6); assert.equal(h.ctx.G.box.length, 1);
    assert.equal(h.calls.profile.length, 1); assert.equal(h.calls.lifeLost, 0);
    assert.equal(h.calls.progress.length + h.calls.daily.length, 1);
    assert.equal(h.calls.lifeWon, mode === 'av' ? 1 : 0);
    assert.equal(h.ctx.G.boxFly, 0);
  }
});

test('la tarjeta ya nace con cero, dos o tres estrellas exactas y el diario no solicita ocultar ni contar su medalla', async () => {
  for (const stars of [0, 2, 3]) {
    const h = resultHarness({ stars, immediateArt: true }); await h.ctx.win();
    assert.equal(h.earnedStars(), stars); assert.equal(h.calls.starFX, stars ? 1 : 0);
    assert.equal(h.calls.progress[0][1], stars);
  }
  const h = resultHarness({ mode: 'dia', immediateArt: true });
  await h.ctx.win();
  assert.match(h.calls.modal[0],/class="medalbox on" id="rMedal"><b>Oro<\/b>/);
  assert.equal(h.calls.medalFX,1); assert.equal(h.ctx.$('#rBonus').textContent,'+80');
  assert.equal(h.ctx.$('#rScore').textContent, '11.080'); assert.equal(h.calls.daily.length, 1);
});

test('Configuración abierta durante el festejo se conserva hasta cerrarla', async () => {
  const h = resultHarness(), pending = h.ctx.win();
  const settings = h.mount('<h1>Configuración</h1>'); h.ctx.G.presentation.skip(); await settle();
  assert.equal(h.calls.modal.length, 0); assert.equal(h.ctx.$('#modal .card'), settings);
  h.modalRoot.classList.add('off'); h.advance(80); await pending;
  assert.equal(h.calls.modal.length, 1); assert.equal(h.earnedStars(), 3);
});

test('omitir una derrota conserva un solo cobro de vida y el resultado ya guardado', async () => {
  const h = resultHarness({left:0}), pending = h.ctx.perderNivel('time');
  h.ctx.G.presentation.skip(); await pending; await h.ctx.perderNivel('stuck');
  assert.equal(h.calls.lifeLost, 1); assert.equal(h.calls.lifeWon, 0); assert.equal(h.calls.progress.length, 1);
  assert.deepEqual(h.calls.progress[0], [false]); assert.equal(h.calls.profile.length, 1); assert.equal(h.calls.modal.length, 1);
  assert.match(h.calls.modal[0], /Se terminó el tiempo/); assert.equal(h.ctx.G.score, 1000);
});

test('salir durante la derrota con G igual mantiene el guardado y no vuelve a abrir el modal', async () => {
  const h = resultHarness({left:0}), same = h.ctx.G, pending = h.ctx.perderNivel('time');
  h.leave(); await pending;
  assert.equal(h.ctx.G, same); assert.equal(h.calls.modal.length, 0); assert.equal(h.calls.lifeLost, 1); assert.equal(h.calls.progress.length, 1);
});

