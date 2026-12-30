'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const audioSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'audio.js'), 'utf8');
const settle = async () => { for (let i = 0; i < 18; i++) await Promise.resolve(); };
function audio({ saved, failMediaSource = false, manualDecode = false, manualPlay = () => false } = {}) {
  const storage = new Map(saved !== undefined ? [['kiosco-sonido', JSON.stringify(saved)]] : []), events = new Map(), docEvents = new Map();
  const requests = [], decodes = [], contexts = [], music = [], sources = [], gains = [], timers = new Map();
  let clock = 0, timerId = 0, maxPlaying = 0, writes = 0;
  const schedule = (fn, delay, interval = 0) => { timers.set(++timerId, { fn, at: clock + delay, interval }); return timerId; };
  function advance(ms) {
    const end = clock + ms;
    for (;;) {
      const next = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      const [id, timer] = next; timers.delete(id); clock = timer.at; timer.fn();
      if (timer.interval && !timers.has(id)) timers.set(id, { ...timer, at: clock + timer.interval });
    }
    clock = end;
  }
  const param = () => ({ value: 1, events: [], setTargetAtTime(value, at, tau) { this.value = value; this.events.push(['target', value, at, tau]); },
    setValueAtTime(value, at) { this.value = value; this.events.push(['set', value, at]); }, linearRampToValueAtTime(value, at) { this.events.push(['ramp', value, at]); }, cancelScheduledValues(at) { this.events.push(['cancel', at]); } });
  class FakeAudioContext {
    constructor() { this.state = 'running'; this.destination = {}; this.suspends = 0; this.resumes = 0; contexts.push(this); }
    get currentTime() { return clock / 1000; }
    createGain() { const node = { gain: param(), connections: [], connect(other) { this.connections.push(other); }, disconnect() { this.disconnected = true; } }; gains.push(node); return node; }
    createDynamicsCompressor() { return { threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), connect() {} }; }
    createBufferSource() {
      const node = { playbackRate: { value: 1 }, loop: false, started: false, stopped: false, connections: [],
        connect(other) { this.connections.push(other); }, disconnect() { this.disconnected = true; }, start(at = contexts[0].currentTime) { this.started = true; this.at = at; }, stop() { this.stopped = true; }, finish() { this.onended?.(); } };
      sources.push(node); return node;
    }
    decodeAudioData(bytes, ok, no) { const decode = { bytes, ok, no }; decodes.push(decode); if (!manualDecode) { decode.done = true; ok({ name: bytes.url }); } }
    createMediaElementSource(a) {
      if (typeof failMediaSource === 'function' ? failMediaSource(a) : failMediaSource) throw Error('Media source unavailable');
      a.connected = true; return { connect(node) { a.gain = node; } };
    }
    suspend() { this.suspends++; this.state = 'suspended'; return Promise.resolve(); }
    resume() { this.resumes++; this.state = 'running'; return Promise.resolve(); }
  }
  class FakeAudio {
    constructor(src) {
      this.src = src; this.currentTime = 0; this.duration = 60; this.paused = true; this.plays = 0; this.pauses = 0;
      this.connected = false; this.loads = 0; this.entries = []; this.listeners = new Map(); music.push(this);
    }
    addEventListener(name, fn) { this.listeners.set(name, fn); }
    emit(name) { this.listeners.get(name)?.(); }
    startPlaying() { this.paused = false; this.ended = false; maxPlaying = Math.max(maxPlaying, music.filter(a => !a.paused).length); }
    play() {
      this.plays++;
      if (!manualPlay(this)) { this.startPlaying(); return Promise.resolve(); }
      const entry = { cancelled: false };
      this.entries.push(entry);
      return new Promise((resolve, reject) => {
        entry.succeed = () => { if (!entry.cancelled) this.startPlaying(); resolve(); };
        entry.fail = () => reject(new Error('No se pudo reproducir'));
      });
    }
    load() { this.loads++; this.error = null; this.currentTime = 0; }
    pause() { this.pauses++; this.paused = true; if (this.entries.length) this.entries.at(-1).cancelled = true; }
  }
  const document = { hidden: false, addEventListener(name, fn) { docEvents.set(name, fn); } };
  const ctx = vm.createContext({ document, Audio: FakeAudio, AudioContext: FakeAudioContext, G: { n: 1 },
    localStorage: { getItem: k => storage.get(k) ?? null, setItem(k, value) { writes++; storage.set(k, value); } },
    addEventListener(name, fn) { events.set(name, fn); },
    setInterval: (fn, ms) => schedule(fn, ms, ms), clearInterval: id => timers.delete(id), setTimeout: (fn, ms) => schedule(fn, ms), clearTimeout: id => timers.delete(id),
    fetch: url => new Promise(resolve => requests.push({ url, resolve })), console });
  ctx.window = ctx; vm.runInContext(audioSource + '\nglobalThis.snd=SND;', ctx);
  async function complete(name, ok = true) {
    const request = requests.find(r => !r.done && r.url.endsWith('/' + name + '.mp3')); assert.ok(request, 'Debe existir solicitud ' + name);
    request.done = true; request.resolve({ ok, arrayBuffer: async () => ({ url: request.url }) }); await settle();
  }
  async function decode() { for (const item of decodes.filter(d => !d.done)) { item.done = true; item.ok({ name: item.bytes.url }); } await settle(); }
  return { ctx, snd: ctx.snd, contexts, requests, decodes, music, sources, gains, storage,
    get maxPlaying() { return maxPlaying; }, get writes() { return writes; },
    gesture(name = 'pointerdown') { events.get(name)(); }, advance, complete, decode,
    online() { events.get('online')(); },
    visibility(hidden) { document.hidden = hidden; docEvents.get('visibilitychange')(); },
    live: () => sources.filter(s => s.started && !s.stopped), playingMusic: () => music.filter(a => !a.paused) };
}

test('frío no crea audio ni descarga SFX; el primer gesto abre sólo un tema y la demanda deduplica una solicitud', async () => {
  const h = audio(); assert.equal(h.contexts.length, 0); assert.equal(h.music.length, 0); assert.equal(h.requests.length, 0);
  h.snd.play('boton'); assert.equal(h.requests.length, 0);
  h.gesture(); h.gesture('keydown'); assert.equal(h.contexts.length, 1); assert.equal(h.music.length, 1); assert.ok(h.music[0].src.endsWith('/musica-1.mp3'));
  assert.equal(h.music[0].preload, 'none'); assert.equal(h.requests.length, 0, 'No descarga los 41 SFX al inicializar');
  h.snd.play('boton'); h.snd.play('boton'); h.snd.play('boton');
  assert.equal(h.requests.length, 1); assert.equal(h.snd.stats().loading, 1);
  await h.complete('boton'); assert.equal(h.snd.stats().loaded, 1); assert.equal(h.snd.stats().loading, 0); assert.equal(h.live().length, 1);
  h.advance(40); h.snd.play('boton'); await settle(); assert.equal(h.requests.length, 1, 'El buffer se reutiliza'); assert.equal(h.live().length, 2);
});

test('preferencias corruptas de otro tipo conservan los valores iniciales sin impedir el arranque', () => {
  for (const saved of [null, [], 'incorrecto', 42, false]) {
    const h = audio({ saved });
    assert.equal(h.snd.C.sfx, true); assert.equal(h.snd.C.mus, true);
    assert.equal(h.snd.C.vs, .8); assert.equal(h.snd.C.vm, .5);
    h.gesture(); assert.equal(h.music.length, 1);
  }
});

test('una descarga fallida permite reintentar sin reservar voces ni bloquear el sonido', async () => {
  const h = audio({ saved: { mus: false } }); h.gesture(); h.snd.play('soltar'); await h.complete('soltar', false);
  assert.equal(h.snd.stats().loading, 0); assert.equal(h.snd.stats().loaded, 0); assert.equal(h.live().length, 0);
  h.snd.play('soltar'); await h.complete('soltar'); assert.equal(h.requests.length, 2); assert.equal(h.live().length, 1);
});

test('mute, escena, ocultar o cambiar partida durante carga/decodificación impiden una reproducción tardía', async () => {
  for (const cancel of [h => h.snd.set('sfx', false), h => h.snd.scene(), h => h.visibility(true), h => { h.ctx.G = { n: 2 }; }]) {
    const h = audio({ saved: { mus: false }, manualDecode: true }); h.gesture(); h.snd.play('trio-desaparecen'); await h.complete('trio-desaparecen');
    assert.equal(h.decodes.length, 1); cancel(h); await h.decode(); assert.equal(h.live().length, 0); assert.equal(h.snd.stats().voices, 0);
  }
  const stale = audio({ saved: { mus: false } }); stale.gesture(); stale.snd.play('puntos'); stale.advance(1500); await stale.complete('puntos'); assert.equal(stale.live().length, 0);
});

test('cancelar la escena detiene también voces ya programadas para después', async () => {
  const h = audio({ saved: { mus: false } }); h.gesture(); h.snd.play('soltar', { delay: 2 }); await h.complete('soltar');
  assert.equal(h.live().length, 1); assert.equal(h.live()[0].at, 2); h.snd.scene();
  assert.equal(h.live().length, 0); assert.equal(h.snd.stats().voices, 0);
});

test('cooldown y límite del mismo SFX conservan como máximo dos voces y liberan la más vieja', async () => {
  const h = audio({ saved: { mus: false } }); h.gesture(); h.snd.play('boton'); await h.complete('boton');
  const first = h.live()[0]; h.advance(20); h.snd.play('boton'); await settle(); assert.equal(h.sources.length, 1);
  h.advance(20); h.snd.play('boton'); await settle(); assert.equal(h.live().length, 2);
  h.advance(40); h.snd.play('boton'); await settle(); assert.equal(h.live().length, 2); assert.equal(first.stopped, true); assert.equal(first.disconnected, true);
  h.live()[0].finish(); assert.equal(h.snd.stats().voices, 1);
});

test('muchos sonidos distintos respetan ocho voces totales sin crecer fuera del presupuesto', async () => {
  const h = audio({ saved: { mus: false } }); h.gesture();
  const names = ['agarrar', 'soltar', 'boton', 'puntos', 'trio-desaparecen', 'persiana-contador', 'capa-avanza', 'envuelto-mover', 'ultimo-movimiento', 'movimiento-invalido', 'boton-2'];
  for (const name of names) { h.snd.play(name); await h.complete(name); h.advance(40); assert.ok(h.live().length <= 8); }
  assert.equal(h.snd.stats().voices, 8); assert.equal(h.sources[3].stopped, true); assert.equal(h.sources[4].stopped, true);
  h.snd.set('sfx', false); assert.equal(h.live().length, 0); assert.equal(h.snd.stats().voices, 0);
});

test('loop se pide a demanda, no se duplica y se apaga al ocultar sin volver solo', async () => {
  const h = audio({ saved: { mus: false } }); h.gesture(); h.snd.loop(true); h.snd.loop(true); assert.equal(h.requests.length, 1);
  await h.complete('rotativa-loop'); assert.equal(h.live().filter(s => s.loop).length, 1); assert.equal(h.snd.stats().loop, true);
  h.visibility(true); assert.equal(h.snd.stats().loop, false); assert.equal(h.live().length, 0); assert.equal(h.contexts[0].state, 'suspended');
  h.visibility(false); await settle(); assert.equal(h.snd.stats().loop, false); assert.equal(h.contexts[0].state, 'running');
  h.snd.loop(true); await settle(); assert.equal(h.requests.length, 1); assert.equal(h.snd.stats().loop, true);
  h.snd.loop(false); assert.equal(h.snd.stats().loop, false);
});

test('loop pendiente tampoco arranca después de mutear, ocultar o cancelar una escena', async () => {
  for (const cancel of [h => h.snd.set('sfx', false), h => h.visibility(true), h => h.snd.scene()]) {
    const h = audio({ saved: { mus: false } }); h.gesture(); h.snd.loop(true); cancel(h); await h.complete('rotativa-loop');
    assert.equal(h.snd.stats().loop, false); assert.equal(h.live().length, 0);
  }
});

test('música abre un tema y usa dos sólo en crossfade; luego pausa la anterior y reutiliza las pistas', async () => {
  const h = audio(); h.gesture(); assert.equal(h.music.length, 1); assert.equal(h.playingMusic().length, 1);
  await settle(); h.music[0].currentTime = 56.1; h.advance(200); await settle(); assert.equal(h.music.length, 2); assert.equal(h.playingMusic().length, 2);
  assert.ok(h.music.every(a => a.connected), 'Toda pista pasa por el gain musical');
  h.advance(4200); assert.equal(h.music[0].paused, true); assert.equal(h.playingMusic().length, 1);
  h.music[1].currentTime = 56.1; h.advance(200); await settle(); assert.equal(h.music.length, 2); assert.equal(h.playingMusic().length, 2);
  h.advance(4200); assert.equal(h.playingMusic().length, 1); assert.equal(h.maxPlaying, 2);
});

test('ocultar durante crossfade pausa ambas pistas y al volver retoma sólo la actual', async () => {
  const h = audio(); h.gesture(); await settle(); h.music[0].currentTime = 56.1; h.advance(200); await settle(); assert.equal(h.playingMusic().length, 2);
  h.visibility(true); h.advance(5000); assert.equal(h.playingMusic().length, 0);
  h.visibility(false); await settle(); assert.equal(h.playingMusic().length, 1); assert.equal(h.music[0].paused, true); assert.equal(h.maxPlaying, 2);
  h.snd.set('mus', false); assert.equal(h.playingMusic().length, 0);
});

test('preferencias son independientes, persistentes y acotadas; sólo booleanos y números finitos las cambian', () => {
  const h = audio({ saved: { sfx: 'no', mus: false, vs: 9, vm: -2 } });
  assert.deepEqual(JSON.parse(JSON.stringify(h.snd.C)), { sfx: true, mus: false, vs: 1, vm: 0 }); h.gesture(); assert.equal(h.music.length, 0);
  h.snd.set('vm', .4); assert.equal(h.snd.C.mus, false); assert.equal(h.gains[1].gain.value, 0); assert.equal(h.gains[0].gain.value, 1);
  h.snd.set('sfx', false); h.snd.set('mus', true); assert.equal(h.gains[0].gain.value, 0); assert.equal(h.gains[1].gain.value, .4); assert.equal(h.playingMusic().length, 1);
  h.snd.set('vs', .2); assert.equal(h.snd.C.sfx, false); assert.equal(h.gains[0].gain.value, 0); assert.equal(h.gains[1].gain.value, .4);
  h.snd.set('sfx', true); assert.equal(h.gains[0].gain.value, .2); h.snd.set('vm', 4); assert.equal(h.snd.C.vm, 1); h.snd.set('vs', -1); assert.equal(h.snd.C.vs, 0);
  const before = h.writes; for (const [k, v] of [['sfx', 1], ['mus', 'true'], ['vs', NaN], ['vm', Infinity], ['other', true]]) assert.equal(h.snd.set(k, v), false);
  assert.equal(h.writes, before); assert.deepEqual(JSON.parse(h.storage.get('kiosco-sonido')), JSON.parse(JSON.stringify(h.snd.C)));
});

test('si MediaElementSource falla nunca reproduce Audio directo fuera de los controles de volumen', async () => {
  const h = audio({ failMediaSource: true }); assert.doesNotThrow(() => h.gesture());
  h.snd.set('mus', false); assert.doesNotThrow(() => h.snd.set('mus', true)); h.advance(1000);
  assert.equal(h.music.reduce((sum, a) => sum + a.plays, 0), 0); assert.equal(h.playingMusic().length, 0);
  const later = audio({ failMediaSource: a => a.src.endsWith('/musica-2.mp3') }); later.gesture(); await settle();
  later.music[0].currentTime = 56.1; assert.doesNotThrow(() => later.advance(200));
  assert.equal(later.music[0].paused, false);
  assert.ok(!later.music[0].gain.gain.events.some(e => e[0] === 'ramp' && e[1] === 0));
  later.snd.set('mus', false); later.snd.set('mus', true); await settle(); later.visibility(true); later.visibility(false); await settle();
  assert.equal(later.music[1].connected, false); assert.equal(later.music[1].plays, 0); assert.ok(later.playingMusic().every(a => a.connected));
});

test('una venta importante usa el golpe de caja y baja de forma temporal ambos ruidos de rotativa', async () => {
  const h = audio({ saved: { mus: false } });
  const name = source => path.basename(source.buffer.name, '.mp3');
  h.gesture(); h.snd.loop(true); await h.complete('rotativa-loop');
  h.snd.play('rotativa-pliego'); await h.complete('rotativa-pliego');
  const [loop, cart] = h.live(), belt = loop.connections[0].connections[0];
  assert.equal(cart.connections[0].connections[0], belt);

  h.snd.sale(); h.snd.sale({ box: true }); h.snd.sale();
  await h.complete('trio-venta'); await h.complete('soltar');
  assert.deepEqual(h.live().map(name), ['rotativa-loop', 'rotativa-pliego', 'soltar']);
  const hit = h.live().find(source => name(source) === 'soltar');
  assert.ok(hit.playbackRate.value < 1);
  const duck = belt.gain.events.filter(event => event[0] === 'target');
  assert.ok(duck[0][1] < 1);
  assert.equal(duck[1][1], 1);
  assert.ok(duck[1][2] > duck[0][2]);

  h.snd.scene(); assert.equal(belt.gain.value, 1); assert.equal(h.live().length, 0);
});

test('los fondos conservan su efecto, las ventas normales alternan y varias acciones seguidas no apilan campanas', async () => {
  const h = audio({ saved: { mus: false } }); h.gesture();
  h.snd.sale(); h.snd.sale(); h.snd.sale();
  await h.complete('trio-venta');
  assert.equal(h.requests.length, 1); assert.equal(h.live().length, 1);
  h.advance(200); h.snd.sale(); await h.complete('trio-seguido-2');
  h.advance(200); h.snd.sale(); await settle();
  assert.deepEqual(h.live().map(s => path.basename(s.buffer.name, '.mp3')), ['trio-venta', 'trio-seguido-2', 'trio-venta']);
  h.snd.play('capa-avanza'); h.snd.play('capa-avanza'); await h.complete('capa-avanza');
  assert.equal(h.live().filter(s => s.buffer.name.endsWith('/capa-avanza.mp3')).length, 1);
});

test('a ocho voces, la carga tardía de pliego no reemplaza caja ni fondo', async () => {
  const h = audio({ saved: { mus: false } }); h.gesture();
  for (const name of ['agarrar', 'soltar', 'boton', 'pista', 'envuelto-mover', 'persiana-toque', 'ultimo-movimiento', 'movimiento-invalido']) {
    h.snd.play(name); await h.complete(name);
  }
  h.snd.play('rotativa-pliego');
  h.snd.play('capa-avanza'); h.snd.sale({ box: true });
  await h.complete('capa-avanza');
  await h.complete('rotativa-pliego');
  assert.equal(h.snd.stats().voices, 8);
  assert.ok(h.live().some(s => s.buffer.name.endsWith('/soltar.mp3') && s.playbackRate.value < 1));
  assert.ok(h.live().some(s => s.buffer.name.endsWith('/capa-avanza.mp3')));
  assert.ok(h.live().every(s => !s.buffer.name.endsWith('/rotativa-pliego.mp3')));
});

test('la pista anterior conserva volumen hasta que la nueva efectivamente reproduce, incluso después de un fallo y reconexión', async () => {
  const h = audio({ manualPlay: a => a.src.endsWith('/musica-2.mp3') });
  h.gesture(); await settle();
  const old = h.music[0]; old.currentTime = 56.2;
  h.advance(200);
  const next = h.music[1];
  assert.equal(h.playingMusic().length, 1);
  assert.equal(old.gain.gain.value, 1); assert.equal(next.gain.gain.value, 0);
  next.entries[0].fail(); await settle(); h.advance(400);
  assert.equal(old.paused, false);
  assert.equal(old.gain.gain.value, 1);
  assert.equal(next.plays, 1, 'El intervalo no vuelve a pedir la pista fallida en cada tick');

  h.online(); assert.equal(next.loads, 1); assert.equal(next.plays, 2);
  assert.equal(old.gain.gain.value, 1);
  next.entries[1].succeed(); await settle();
  assert.ok(old.gain.gain.events.some(e => e[0] === 'ramp' && e[1] === 0));
  assert.ok(next.gain.gain.events.some(e => e[0] === 'ramp' && e[1] === 1));
  h.advance(4200); assert.deepEqual(h.playingMusic(), [next]);
});

test('si la pista confirmada se traba durante el fundido se recupera la anterior', async () => {
  const h = audio(); h.gesture(); await settle();
  const old = h.music[0]; old.currentTime = 56.2;
  h.advance(200); await settle();
  const next = h.music[1]; assert.deepEqual(h.playingMusic(), [old, next]);
  next.emit('waiting'); h.advance(400); next.emit('playing'); h.advance(600);
  assert.deepEqual(h.playingMusic(), [old, next], 'Un retraso breve puede recuperarse sin cancelar el fundido');
  next.emit('waiting'); h.advance(850);
  assert.deepEqual(h.playingMusic(), [old]);
  assert.equal(old.gain.gain.events.at(-1)[1], 1, 'Se restaura a todo volumen el tema saliente');
  assert.equal(old.currentTime, 56.2);
});

test('un error durante el fundido y la caída definitiva de la siguiente pista permiten seguir con el tema anterior', async () => {
  const h = audio(); h.gesture(); await settle();
  const old = h.music[0]; old.currentTime = 56.2;
  h.advance(200); await settle();
  const next = h.music[1]; next.error = {}; next.emit('error');
  assert.deepEqual(h.playingMusic(), [old]);
  old.currentTime = 60; old.ended = true; old.paused = true; old.emit('ended'); await settle();
  assert.deepEqual(h.playingMusic(), [old]);
  assert.equal(old.currentTime, 0, 'El tema anterior puede volver a empezar si el otro aún está en espera');
});

test('ocultar o apagar música cancela un tema no confirmado y conserva la posición de la pista anterior', async () => {
  for (const pause of [h => h.visibility(true), h => h.snd.set('mus', false), h => h.snd.set('vm', 0)]) {
    const h = audio({ manualPlay: a => a.src.endsWith('/musica-2.mp3') });
    h.gesture(); await settle();
    const old = h.music[0]; old.currentTime = 56.2; h.advance(200);
    const next = h.music[1];
    pause(h);
    next.entries[0].succeed(); await settle();
    h.online(); h.advance(6000); await settle();
    assert.deepEqual(h.playingMusic(), []); assert.equal(next.plays, 1);
    if (!h.snd.C.mus) h.snd.set('mus', true);
    else if (!h.snd.C.vm) h.snd.set('vm', .5);
    else h.visibility(false);
    await settle();
    assert.deepEqual(h.playingMusic(), [old]); assert.equal(old.currentTime, 56.2);
  }
});

test('modificar volumen musical no interrumpe un efecto todavía en carga', async () => {
  const h = audio({ saved: { mus: false } }); h.gesture();
  h.snd.play('capa-avanza'); h.snd.set('vm', .2); await h.complete('capa-avanza');
  assert.equal(h.live().length, 1);
  assert.equal(h.music.length, 0);
});
