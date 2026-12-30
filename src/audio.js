/* Audio bajo demanda. Música/SFX conservan sus controles; no se cambia el volumen del sistema. */
const SND = (() => {
  const DIR = 'sonidos/web/', XF = 4, KEY = 'kiosco-sonido';
  const VOL = { agarrar: .45, soltar: .5, boton: .4, 'boton-atras': .4, puntos: .35, 'trio-desaparecen': .4, 'persiana-contador': .5,
    'rotativa-loop': .18, 'rotativa-pliego': .25, 'capa-avanza': .55, 'envuelto-mover': .45, 'movimiento-invalido': .55, 'ultimo-movimiento': .6 };
  const PRIORITY = { 'rotativa-pliego': 0, 'trio-desaparecen': 1, puntos: 1, 'capa-avanza': 3, caja: 4 };
  const COOLDOWN = { 'rotativa-pliego': .23, 'capa-avanza': .14, venta: .16, caja: .21 };
  const saved = (() => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } })();
  const C = { sfx: typeof saved.sfx === 'boolean' ? saved.sfx : true, mus: typeof saved.mus === 'boolean' ? saved.mus : true,
    vs: Number.isFinite(saved.vs) ? Math.max(0, Math.min(1, saved.vs)) : .8, vm: Number.isFinite(saved.vm) ? Math.max(0, Math.min(1, saved.vm)) : .5 };
  const buffers = new Map(), pending = new Map(), voices = new Set(), recent = new Map(), tracks = [];
  const MAX_VOICES = 8, MAX_SAME = 2;
  let ctx = null, gS, gM, gB, loopSrc = null, loopWanted = false, epoch = 0;
  let lastSale = -Infinity, alternateSale = false, quietSalesUntil = 0;
  const game = () => typeof G === 'undefined' ? null : G;
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(C)); } catch (e) {} };
  function release(voice) {
    if (!voices.delete(voice)) return;
    try { voice.s.stop(); } catch (e) {}
    try { voice.s.disconnect(); voice.g.disconnect(); } catch (e) {}
  }
  function stopVoices() { [...voices].forEach(release); }
  function load(n) {
    if (buffers.has(n)) return Promise.resolve(buffers.get(n));
    if (pending.has(n)) return pending.get(n);
    if (!ctx || !/^[a-z0-9-]+$/.test(n)) return Promise.resolve(null);
    const request = fetch(DIR + n + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error('audio-load')))
      .then(bytes => new Promise((ok, no) => ctx.decodeAudioData(bytes, ok, no)))
      .then(buffer => { buffers.set(n, buffer); return buffer; }).catch(() => null).finally(() => pending.delete(n));
    pending.set(n, request); return request;
  }
  function apply() {
    if (!ctx) return;
    gS.gain.setTargetAtTime(C.sfx ? C.vs : 0, ctx.currentTime, .02);
    gM.gain.setTargetAtTime(C.mus ? C.vm : 0, ctx.currentTime, .05);
  }
  function init() {
    if (document.hidden) return;
    if (ctx) {
      const current = tracks[cur < 0 ? 0 : cur];
      // Un nuevo gesto puede satisfacer una autorización que el navegador
      // rechazó. Reintentar el tema actual sin cambiar antes de canción.
      if (current?.a.paused && !starting) current.retryAt = 0;
      wake(); return;
    }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { ctx = new AC(); } catch (e) { ctx = null; return; }
    gS = ctx.createGain(); gM = ctx.createGain(); gB = ctx.createGain();
    // Un limitador suave evita acumular picos de varias ventas simultáneas.
    if (ctx.createDynamicsCompressor) {
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10; limiter.knee.value = 12; limiter.ratio.value = 6; limiter.attack.value = .005; limiter.release.value = .15;
      gS.connect(limiter); limiter.connect(ctx.destination);
    } else gS.connect(ctx.destination);
    gM.connect(ctx.destination); gB.connect(gS); apply();
    wake();
  }
  ['pointerdown', 'keydown', 'touchend'].forEach(ev => addEventListener(ev, init, { capture: true, passive: true }));
  function voiceToRelease(pool, priority) {
    let quietest = null;
    for (const v of pool) if (v.priority <= priority && (!quietest || v.priority < quietest.priority)) quietest = v;
    return quietest;
  }
  function play(n, o = {}, cue = n) {
    if (!ctx || !C.sfx || !C.vs || document.hidden) return;
    const ownEpoch = epoch, ownGame = game(), requested = ctx.currentTime, delay = Math.max(0, Math.min(3, +o.delay || 0));
    load(n).then(buffer => {
      if (!buffer || ownEpoch !== epoch || document.hidden || !C.sfx || !C.vs || (ownGame && game() !== ownGame) || ctx.currentTime - requested > delay + 1) return;
      const now = ctx.currentTime, at = Math.max(now, requested + delay), priority = PRIORITY[cue] ?? 2;
      if (cue === 'venta' && at < quietSalesUntil) return;
      if (recent.has(cue) && at - recent.get(cue) < (COOLDOWN[cue] ?? .035)) return;
      const same = [...voices].filter(v => v.name === n);
      const full = same.length >= MAX_SAME ? same : voices.size >= MAX_VOICES ? voices : null;
      if (full) {
        const disposable = voiceToRelease(full, priority);
        if (!disposable) return;
        release(disposable);
      }
      recent.set(cue, at);
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffer;
      if (Number.isFinite(o.rate)) s.playbackRate.value = Math.max(.5, Math.min(2, o.rate));
      g.gain.value = (VOL[n] ?? .8) * (Number.isFinite(o.vol) ? Math.max(0, Math.min(1.5, o.vol)) : 1);
      s.connect(g); g.connect(n === 'rotativa-pliego' ? gB : gS);
      const voice = { s, g, name: n, priority, cue }; voices.add(voice); s.onended = () => release(voice);
      try { s.start(at); } catch (e) { release(voice); }
    });
  }
  function sale({ box = false } = {}) {
    if (!ctx || !C.sfx || !C.vs || document.hidden) return;
    const now = ctx.currentTime;
    if (box) {
      quietSalesUntil = now + .25;
      for (const voice of voices) if (voice.cue === 'venta') voice.g.gain.setTargetAtTime(.1, now, .025);
      gB.gain.cancelScheduledValues(now);
      gB.gain.setTargetAtTime(.25, now, .015);
      gB.gain.setTargetAtTime(1, now + .5, .13);
      play('soltar', { rate: .65, vol: 1.45 }, 'caja');
      return;
    }
    if (now < quietSalesUntil || now - lastSale < COOLDOWN.venta) return;
    alternateSale = now - lastSale < 1.4 && !alternateSale;
    lastSale = now;
    play(alternateSale ? 'trio-seguido-2' : 'trio-venta', { vol: .83 }, 'venta');
  }
  function stopLoop() {
    if (!loopSrc) return;
    try { loopSrc.s.stop(); loopSrc.s.disconnect(); loopSrc.g.disconnect(); } catch (e) {}
    loopSrc = null;
  }
  function loop(on) {
    loopWanted = !!on && !document.hidden && C.sfx && C.vs > 0;
    if (!loopWanted) return stopLoop();
    if (loopSrc || !ctx) return;
    const ownEpoch = epoch;
    load('rotativa-loop').then(buffer => {
      if (!buffer || loopSrc || !loopWanted || document.hidden || !C.sfx || ownEpoch !== epoch) return;
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffer; s.loop = true;
      g.gain.value = VOL['rotativa-loop']; s.connect(g); g.connect(gB);
      try { s.start(); loopSrc = { s, g }; } catch (e) { s.disconnect(); g.disconnect(); }
    });
  }
  function track(i) {
    if (tracks[i]) return tracks[i];
    const a = new Audio(DIR + 'musica-' + (i + 1) + '.mp3'); a.preload = 'none';
    const g = ctx.createGain(); g.gain.value = 0;
    let routed = false;
    try { ctx.createMediaElementSource(a).connect(g); routed = true; } catch (e) { a.muted = true; }
    g.connect(gM);
    const t = tracks[i] = { i, a, g, routed, retryAt: 0, reload: false };
    a.addEventListener?.('playing', () => {
      if (starting?.track === t) playing(starting);
      if (fade?.incoming === t) { clearTimeout(fade.stall); fade.stall = 0; }
    });
    a.addEventListener?.('error', () => trackFailed(t));
    a.addEventListener?.('waiting', () => {
      if (fade?.incoming !== t || fade.stall) return;
      const current = fade;
      current.stall = setTimeout(() => { if (fade === current) trackFailed(t); }, 850);
    });
    a.addEventListener?.('ended', music);
    return t;
  }

  let cur = -1, starting = null, fade = null;
  const wantMusic = () => C.mus && C.vm > 0 && !document.hidden;
  const audible = t => t && !t.a.paused && !t.a.ended && !t.a.error;
  const available = i => !tracks[i] || (tracks[i].routed && tracks[i].retryAt <= ctx.currentTime);
  function gain(t, value, seconds = 0) {
    const p = t.g.gain, now = ctx.currentTime;
    if (seconds && p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(now);
    else {
      const held = p.value;
      p.cancelScheduledValues(now);
      p.setValueAtTime(seconds ? held : value, now);
    }
    if (seconds) p.linearRampToValueAtTime(value, now + seconds);
  }
  function clearStart() {
    const previous = starting;
    if (previous) clearTimeout(previous.timer);
    starting = null;
    return previous;
  }
  function clearFade() {
    const previous = fade;
    if (previous) { clearTimeout(previous.timer); clearTimeout(previous.stall); }
    fade = null;
    return previous;
  }
  function stopTrack(t) { t.a.pause(); gain(t, 0); }
  function pauseMusic() {
    clearStart(); clearFade();
    for (const t of tracks) if (t) stopTrack(t);
  }
  function retry(t, reload) {
    t.retryAt = ctx.currentTime + 2.5;
    t.reload ||= reload;
    stopTrack(t);
  }
  function startFailed(request, reload = true) {
    if (starting !== request) return;
    clearStart();
    retry(request.track, reload);
  }
  function trackFailed(t) {
    if (starting?.track === t) { startFailed(starting); return; }
    if (fade?.outgoing === t) {
      const { incoming } = clearFade();
      retry(t, true); gain(incoming, 1, .12);
      return;
    }
    if (tracks[cur] !== t) return;
    const previous = clearFade()?.outgoing;
    retry(t, true);
    if (previous) { cur = previous.i; gain(previous, 1, .12); }
  }
  function playing(request) {
    if (starting !== request || !wantMusic()) return;
    const t = request.track, previous = tracks[cur];
    if (t.a.paused || t.a.ended) { startFailed(request); return; }
    clearStart();
    t.retryAt = 0;
    cur = t.i;
    if (!previous || previous === t || !audible(previous)) {
      if (previous && previous !== t) stopTrack(previous);
      gain(t, 1); return;
    }
    const remaining = previous.a.duration - previous.a.currentTime;
    const duration = Number.isFinite(remaining) ? Math.min(XF, Math.max(.12, remaining)) : XF;
    gain(t, 1, duration);
    gain(previous, 0, duration);
    const transition = fade = { incoming: t, outgoing: previous, timer: 0, stall: 0 };
    transition.timer = setTimeout(() => {
      if (fade !== transition) return;
      clearFade(); stopTrack(previous);
    }, duration * 1000 + 100);
  }
  function start(i, restart) {
    const t = track(i);
    if (!t.routed) return;
    const candidate = starting = { track: t, timer: 0 };
    candidate.timer = setTimeout(() => startFailed(candidate, false), cur >= 0 ? 2400 : 5500);
    const old = tracks[cur];
    gain(t, old && old !== t && audible(old) ? 0 : 1);
    try {
      if (t.reload) { t.reload = false; t.a.load?.(); }
      if (starting !== candidate) return;
      if (restart || t.a.ended) t.a.currentTime = 0;
      const promise = t.a.play();
      promise?.then?.(() => playing(candidate), error => startFailed(candidate, error?.name !== 'NotAllowedError'));
    } catch (e) { startFailed(candidate, e?.name !== 'NotAllowedError'); }
  }
  function music() {
    if (!ctx) return;
    if (!wantMusic()) { if (starting || fade || tracks.some(audible)) pauseMusic(); return; }
    if (ctx.state !== 'running' || starting || fade) return;
    const current = tracks[cur];
    if (!audible(current)) {
      const preferred = cur < 0 ? 0 : current.a.ended ? 1 - cur : cur;
      if (available(preferred)) start(preferred, preferred !== cur);
      else if (available(1 - preferred)) start(1 - preferred, 1 - preferred !== cur);
      return;
    }
    const { duration, currentTime } = current.a;
    if (Number.isFinite(duration) && duration > XF && currentTime >= duration - XF && available(1 - cur)) start(1 - cur, true);
  }
  function wake() {
    if (!ctx || document.hidden) return;
    if (ctx.state === 'running') return music();
    try { ctx.resume()?.then?.(music, () => {}); } catch (e) {}
  }
  addEventListener('online', () => {
    for (const t of tracks) if (t) t.retryAt = 0;
    wake();
  });
  setInterval(music, 200);
  function scene() {
    epoch++; recent.clear(); lastSale = -Infinity; alternateSale = false; quietSalesUntil = 0;
    stopVoices(); loopWanted = false; stopLoop();
    if (gB) { gB.gain.cancelScheduledValues(ctx.currentTime); gB.gain.setValueAtTime(1, ctx.currentTime); }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      scene(); pauseMusic();
      ctx?.suspend?.()?.catch?.(() => {});
    } else wake();
  });
  function set(k, v) {
    if (!['sfx', 'mus', 'vs', 'vm'].includes(k) || (k === 'sfx' || k === 'mus' ? typeof v !== 'boolean' : !Number.isFinite(v))) return false;
    C[k] = typeof v === 'number' ? Math.max(0, Math.min(1, v)) : v;
    if ((k === 'sfx' || k === 'vs') && (!C.sfx || !C.vs)) scene();
    store(); apply(); music(); return true;
  }
  return { play, sale, loop, set, scene, get C() { return C; }, stats: () => ({ loaded: buffers.size, loading: pending.size, voices: voices.size, tracks: tracks.filter(Boolean).length, loop: !!loopSrc, maxVoices: MAX_VOICES, maxSame: MAX_SAME }) };
})();
