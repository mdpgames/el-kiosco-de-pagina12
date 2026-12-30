/* ---------- Versión vidas: perfil local, vidas, ofertas y racha ----------
   Todo queda en este navegador (localStorage). El perfil permite ofrecer la invitación a asociarse
   cuando al jugador le va bien. Cada derrota en Aventura descuenta una vida independientemente del perfil. */
const VIDA_IMG = 'skin/img/vidas/vida-p2.svg';   // interfaz «Mínima y limpia» (20/12/2026); el corazón de cartón queda en vida.webp
// la invitación dice siempre lo mismo, con los mismos números, en todos los carteles
const OFERTA_TXT = ADS ? 'Asociate y jugá con 10 vidas y sin anuncios.' : 'Asociate y jugá con 10 vidas.';
const sumaDias = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
var PERFIL = (() => {
  const KEY = STATE.key('kiosco-perfil'), SESION = 30 * 60000;
  const fresh = () => ({
    sesiones: 0, ultimaAccion: 0, horas: Array(24).fill(0),
    dias: {},                    // fecha → { s: segundos activos, g: niveles ganados, p: perdidos, e: estrellas, sv: veces sin vidas }
    racha: 0, ultimoDia: null, rachaSalvada: null,
    sinVidasT: 0, esperas: [],   // cuándo se quedó sin vidas y cuántos minutos tardó en volver a jugar
    asociate: 0, ofertas: 0, ofertasCerradas: 0, sesionOferta: -1,
    ultimaVuelta: 0
  });
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  const count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
  const activity = x => ({ s: count(x?.s), g: count(x?.g), p: count(x?.p), e: count(x?.e), sv: count(x?.sv) });

  function readProfile() {
    const profile = fresh();
    let saved;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return profile; }
    if (!record(saved)) return profile;
    for (const key of Object.keys(profile)) {
      if (profile[key] === null) profile[key] = date(saved[key]);
      else if (typeof profile[key] === 'number' && Number.isSafeInteger(saved[key]) && saved[key] >= profile[key]) profile[key] = saved[key];
    }
    if (Array.isArray(saved.horas)) profile.horas = profile.horas.map((_, i) => count(saved.horas[i]));
    if (Array.isArray(saved.esperas)) profile.esperas = saved.esperas.filter(x => Number.isSafeInteger(x) && x >= 0).slice(-10);
    if (record(saved.dias)) profile.dias = Object.fromEntries(Object.entries(saved.dias)
      .filter(([d, x]) => date(d) && record(x)).map(([d, x]) => [d, activity(x)]));
    return profile;
  }

  let F = readProfile();
  const store = () => {
    try { localStorage.setItem(KEY, JSON.stringify(F)); } catch (e) {}
  };
  const hoy = () => APP.hoy();
  const D = () => (F.dias[hoy()] ||= activity());
  // sesión nueva si pasaron 30 minutos sin hacer nada
  function sesion() {
    const now = Date.now();
    if (now - F.ultimaAccion > SESION) {
      // volvió después de 3 días o más sin jugar
      if (F.ultimaAccion && now - F.ultimaAccion > 3 * 864e5) F.ultimaVuelta = now;
      F.sesiones++; F.horas[new Date().getHours()]++;
    }
    F.ultimaAccion = now;
  }
  sesion(); store();
  let ultimaAct = 0;
  // cada acción en la góndola: suma tiempo activo (huecos de hasta 20 s)
  function act() {
    const now = Date.now();
    if (ultimaAct) D().s += Math.round(Math.min(20000, now - ultimaAct) / 1000);
    ultimaAct = now; sesion();
    if (now - (act.g || 0) > 5000) { act.g = now; store(); }
  }
  // empezó a jugar un nivel (Aventura o Partida del día): cuenta para la racha
  function jugo() {
    const d = hoy(); D();
    if (F.sinVidasT) { F.esperas = F.esperas.concat(Math.round((Date.now() - F.sinVidasT) / 60000)).slice(-10); F.sinVidasT = 0; }
    if (F.ultimoDia !== d) {
      if (F.ultimoDia === sumaDias(d, -1)) F.racha++;
      // Asociados: si faltaron 1 solo día, la racha no se corta
      else if (P12.asociado && F.ultimoDia === sumaDias(d, -2)) { F.racha++; F.rachaSalvada = d; }
      else F.racha = 1;
      F.ultimoDia = d;
      for (const k of Object.keys(F.dias)) if (k < sumaDias(d, -28)) delete F.dias[k];
    }
    store();
  }
  function nivel(won, stars) { const x = D(); if (won) { x.g++; x.e += stars || 0; } else x.p++; store(); }
  function sinVidas() { D().sv++; F.sinVidasT = Date.now(); store(); }
  function marca(q) { if (q === 'asociate') F.asociate++; store(); }
  // riesgo de que deje de jugar, de 0 a 1
  function riesgo() {
    const x = F.dias[hoy()] || { g: 0, p: 0, sv: 0 }, S = PROC.S;
    let r = Math.min(.5, (S ? S.fails : 0) * .25);                       // derrotas seguidas en el nivel actual
    if (x.p >= x.g + 2) r += .2;                                         // hoy perdió bastante más de lo que ganó
    if (x.sv) r += .2;                                                   // hoy ya se quedó sin vidas
    if (F.ultimaVuelta && Date.now() - F.ultimaVuelta < 864e5) r += .2;  // volvió hace poco después de varios días sin jugar
    return Math.min(1, r);
  }
  // ¿se puede mostrar la invitación a asociarse ahora? Como mucho 1 por sesión, nunca en la primera sesión
  // ni con riesgo alto; si cerró varias sin asociarse, se muestra cada 3 sesiones.
  function ofrecer() {
    if (P12.asociado || F.sesiones < 2 || F.sesionOferta === F.sesiones || riesgo() >= .5) return false;
    if (F.ofertasCerradas >= 3 && !F.asociate && F.sesiones % 3) return false;
    F.sesionOferta = F.sesiones; F.ofertas++; store(); return true;
  }
  function cerro() { F.ofertasCerradas++; store(); }
  function racha() { return F.ultimoDia === hoy() || F.ultimoDia === sumaDias(hoy(), -1) || (P12.asociado && F.ultimoDia === sumaDias(hoy(), -2)) ? F.racha : 0; }
  function reset() { F = { ...fresh(), sesiones: F.sesiones, ultimaAccion: Date.now() }; store(); }
  return { act, jugo, nivel, sinVidas, marca, riesgo, ofrecer, cerro, racha, reset, store, get F() { return F; } };
})();

var VIDAS = (() => {
  const KEY = STATE.key('kiosco-vidas'), MAXN = 3, MAXA = 10, LATIDO = 5000;
  // t: medianoche argentina de reposición; juego: formato legado; juegos: marcador por intento.
  const fresh = () => ({ n: MAXN, t: null, aso: false, juego: null, juegos: {}, resueltos: [], visto: 0, reset: null });
  const empty = JSON.stringify(fresh());
  let saved = fresh(), savedText = null;
  // Los cambios reales se vuelven a aplicar sobre lo último que guardaron las otras pestañas.
  // Esto conserva los débitos en memoria si la lectura funciona pero la escritura falla.
  const pending = [];
  const token = () => typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  const DOC = token();
  let TAB = token();
  try {
    const key = STATE.key('kiosco-tab');
    TAB = sessionStorage.getItem(key) || TAB;
    sessionStorage.setItem(key, TAB);
  } catch (e) {}
  const record = x => x && typeof x === 'object' && !Array.isArray(x);
  const level = x => Number.isInteger(x?.n) && x.n > 0;
  const text = x => typeof x === 'string' && x.length <= 250 && x.length ? x : null;
  const time = x => Number.isFinite(x) && x > 0 ? x : null;
  const attempt = (id, x, legacy = false) => ({ id, n: x.n, hb: time(x.hb) || 0, tab: text(x.tab), doc: text(x.doc), ...(legacy || x.legacy === true ? { legacy: true } : {}) });
  const hasAttempt = (v, id) => Object.hasOwn(v.juegos, id);

  function decode(raw) {
    const v = fresh();
    let old;
    try { old = JSON.parse(raw); } catch (e) { return v; }
    if (!record(old)) return v;
    v.aso = old.aso === true;
    v.n = Number.isFinite(old.n) ? Math.max(0, Math.min(v.aso ? MAXA : MAXN, Math.floor(old.n))) : v.aso ? MAXA : MAXN;
    v.t = time(old.t);
    v.visto = time(old.visto) || 0;
    v.reset = text(old.reset);
    v.resueltos = Array.isArray(old.resueltos) ? [...new Set(old.resueltos.filter(text))].slice(-128) : [];
    if (record(old.juegos)) {
      v.juegos = Object.fromEntries(Object.entries(old.juegos)
        .filter(([id, x]) => text(id) && level(x) && !v.resueltos.includes(id))
        .map(([id, x]) => [id, attempt(id, x)]));
    }
    if (level(old.juego)) {
      const x = old.juego;
      let ganado = !!(x.over || x.won || ['ganó', 'ganado', 'terminado', 'won', 'finished'].includes(x.estado || x.status));
      // Algunas versiones dejaban el nivel 10 ganado marcado en curso.
      if (!ganado) try {
        const progreso = JSON.parse(localStorage.getItem(STATE.key('kiosco-proc')) || '{}');
        ganado = [0, 1, 2, 3].includes(progreso?.done?.[x.n]);
      } catch (e) {}
      const id = text(x.id) || `legacy-${text(x.tab) || 'sin-tab'}-${x.n}-${time(x.hb) || 0}`.slice(0, 250);
      if (!ganado && !v.resueltos.includes(id) && !hasAttempt(v, id)) {
        v.juegos = { ...v.juegos, [id]: attempt(id, x, true) };
      }
    }
    return v;
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw !== savedText) { saved = decode(raw); savedText = raw; }
    } catch (e) {}
    return saved;
  }
  const max = (aso = P12.asociado) => aso ? MAXA : MAXN;
  // 00:00 de Argentina (UTC-3, sin horario de verano), no la del dispositivo
  const medianoche = t => { const D = 864e5, H = 3 * 36e5; return (Math.floor((t - H) / D) + 1) * D + H; };
  // Una vez recibida la hora del servidor, sólo avanza por el reloj monotónico del documento.
  const monotonic = () => typeof performance.now === 'function' ? performance.now() : Date.now();
  let serverClock = null, pausedAt = null, debugDelay = 0;
  const tiempoReal = () => serverClock ? serverClock.at + Math.max(0, monotonic() - serverClock.sample) : Date.now();
  function ahora() {
    const now = tiempoReal();
    if (DBG.congelar) pausedAt ??= now;
    else if (pausedAt !== null) { debugDelay += Math.max(0, now - pausedAt); pausedAt = null; }
    return (pausedAt ?? now) - debugDelay;
  }
  try {
    fetch('runtime-config.json', { method: 'HEAD', cache: 'no-store' }).then(r => {
      const at = Date.parse(r.headers.get('Date') || '');
      if (Number.isFinite(at)) { serverClock = { at, sample: monotonic() }; latido(); pintar(); }
    }).catch(() => {});
  } catch (e) {}

  function saldo(v, now, aso) {
    const limite = max(aso);
    if (aso !== v.aso) { v.n = aso ? MAXA : Math.min(v.n, MAXN); v.t = null; v.aso = aso; }
    if (v.t != null && now >= v.t) v.n = limite;
    v.t = v.n >= limite ? null : v.t || medianoche(now);
  }

  function view(now = ahora(), aso = P12.asociado) {
    const base = load(), v = { ...base };
    saldo(v, now, aso);
    if (pending.length) {
      v.juegos = { ...base.juegos };
      for (const update of pending) if (update.reset === v.reset) update.apply(v, now);
      saldo(v, now, aso);
    }
    return v;
  }

  function persist(v) {
    const raw = JSON.stringify(v);
    if (raw !== savedText && !(savedText === null && raw === empty)) {
      try { localStorage.setItem(KEY, raw); } catch (e) { return v; }
      savedText = raw; saved = v;
    }
    pending.length = 0;
    return v;
  }
  function sync() { return persist(view()); }
  function update(v, apply) { pending.push({ reset: v.reset, apply }); return sync(); }

  // Liquidar un intento es idempotente, incluso si lo notifican derrota, salida y recarga.
  function liquidar(v, id, cobrar, when, now) {
    if (!hasAttempt(v, id) || v.resueltos.includes(id)) return;
    delete v.juegos[id];
    v.resueltos = v.resueltos.concat(id).slice(-128);
    if (cobrar && now < medianoche(when) && v.n > 0) {
      v.n--;
      v.t ??= medianoche(when);
    }
  }

  function cerrar(id, resultado) {
    const v = view(), when = ahora();
    if (!hasAttempt(v, id)) return null;
    const cobrar = resultado === 'perdió' && !DBG.vidasInf;
    const after = update(v, (s, now) => liquidar(s, id, cobrar, when, now));
    return { cobro: after.n < v.n, n: after.n };
  }
  // Las recargas de esta pestaña pagan una vez. Otra pestaña no se considera abandonada por
  // un latido viejo: el navegador puede haberla suspendido. El cierre normal se registra en pagehide.
  const initial = view(), startedAt = ahora();
  const reload = (() => { try { return performance.getEntriesByType('navigation')[0]?.type === 'reload' || performance.navigation?.type === 1; } catch (e) { return false; } })();
  // Duplicar una pestaña puede copiar sessionStorage. Si la anterior sigue viva, esta
  // navegación recibe otro propietario; recargarla después no debe cobrar ambas partidas.
  if (!reload && Object.values(initial.juegos).some(x => x.tab === TAB && (x.doc || (x.hb && tiempoReal() - x.hb < 15000)))) {
    TAB = token();
    try { sessionStorage.setItem(STATE.key('kiosco-tab'), TAB); } catch (e) {}
  }
  const interrupted = Object.values(initial.juegos).filter(x => {
    if (typeof RESUME !== 'undefined' && RESUME.keepLife(x.id)) return false;
    return (x.tab === TAB && (reload || x.legacy || !x.hb || tiempoReal() - x.hb >= 15000)) || (x.legacy && !x.tab);
  });
  if (interrupted.length || initial.aso !== load().aso) {
    const cobrar = !DBG.vidasInf;
    update(initial, (v, now) => interrupted.forEach(x => liquidar(v, x.id, cobrar, startedAt, now)));
  } else persist(initial);
  const hay = () => view().n > 0 || DBG.vidasInf;
  const falta = () => { const now = ahora(); return Math.max(0, (view(now).t || now) - now); };
  // Redondear el total evita mostrar 00:00 antes de la recarga o minutos en 60.
  function reloj(ms = falta()) {
    const minutos = Math.ceil(ms / 60000);
    return [Math.floor(minutos / 60), minutos % 60].map(n => String(n).padStart(2, '0')).join(':');
  }
  const nota = txt => `<p class="vnote"><img src="${VIDA_IMG}" alt="">${txt}</p>`;
  // arranque del reloj en un nivel de Aventura: desde acá, dejarlo cuesta 1 vida
  function intentoActual(v, crear) {
    if (!G || G.mode !== 'av' || G.vidaTerminada) return null;
    if (G.vidaId) return hasAttempt(v, G.vidaId) && v.juegos[G.vidaId].doc === DOC ? G.vidaId : null;
    if (!crear) return null;
    const id = DOC + ':' + token();
    G.vidaId = id;
    const active = { id, n: G.n, hb: tiempoReal(), tab: TAB, doc: DOC };
    update(v, s => { if (!hasAttempt(s, id) && !s.resueltos.includes(id)) s.juegos[id] = active; });
    return id;
  }
  function enCurso() {
    if (!G || G.mode !== 'av' || G.over || G.vidaTerminada) return;
    intentoActual(view(), true);
  }
  // mientras se juega, la pestaña avisa que sigue viva (ver arriba)
  function latido() {
    // Un iframe antiguo puede tener otro estado de suscripción. El reloj y el
    // latido no revierten el tipo de cuenta establecido por una acción posterior.
    const current = load(), v = view(ahora(), pending.length ? P12.asociado : current.aso), now = tiempoReal();
    const id = !document.hidden && G && !G.over ? intentoActual(v, false) : null;
    if (id && now - v.juegos[id].hb >= LATIDO) v.juegos = { ...v.juegos, [id]: { ...v.juegos[id], hb: now } };
    return persist(v);
  }
  // perdió un nivel de Aventura: devuelve el aviso para la tarjeta
  function perder() {
    if (!G || G.mode !== 'av' || G.vidaTerminada) return '';
    const id = intentoActual(view(), CLOCK.started(G));
    G.vidaTerminada = true;
    if (!id) return '';
    const fin = cerrar(id, 'perdió');
    if (!fin) return '';
    if (DBG.vidasInf) return nota('Debug: vidas infinitas, no se gastó ninguna.');
    const saldo = fin.n === 1 ? 'Te queda: 1.' : `Te quedan: ${fin.n}.`;
    bump(fin.cobro ? -1 : 0);
    return nota((fin.cobro ? 'Perdiste una vida. ' : '') + saldo + (fin.n ? '' : ' Volvé mañana.'));
  }
  // ganó un nivel de Aventura. Hasta el 11/12/2026 los Asociados sumaban 1 vida con 3 estrellas; se sacó (feedback del equipo:
  // recuperar vidas era demasiado fácil). Las vidas vuelven solo a las 00:00.
  function ganar() {
    if (!G || G.mode !== 'av' || G.vidaTerminada) return '';
    const id = intentoActual(view(), false); G.vidaTerminada = true;
    if (id) cerrar(id, 'ganó');
    return '';
  }
  // Indicador de vidas: el mismo bloque en inicio (#homeVidas), mapa (#mapVidas) y nivel (#gameVidas, solo en Aventura; fuera del HUD porque las vidas son de la cuenta, no del nivel).
  // Se arma una vez y después solo cambian los textos (así no se cortan las animaciones de +1 / −1).
  function armar(e) {
    if (e.firstChild) return;
    e.innerHTML = `<div class="vh"><img src="${VIDA_IMG}" alt=""><b></b></div><div class="vk">Vidas</div><div class="vt"></div>`;
  }
  // Esto corre una vez por segundo. Escribir lo mismo igual obliga al navegador a recalcular toda la página: sólo se toca lo que cambió.
  const texto = (e, x) => { if (e.textContent !== String(x)) e.textContent = x; };
  const rotulo = (e, x) => { if (e.rotulo !== x) { e.rotulo = x; e.setAttribute('aria-label', x); } };
  const ocultar = (e, x) => { if (e.hidden !== x) e.hidden = x; };
  function pintar() {
    const now = ahora(), v = view(now);
    const carga = v.n < max(), aviso = carga ? `Se recargan en ${reloj(v.t - now)}` : '';
    const label = `Vidas: ${v.n}` + (carga ? `. ${aviso}` : '');
    ['#homeVidas', '#mapVidas', '#gameVidas'].forEach(s => {
      const e = $(s); if (!e) return;
      armar(e);
      if (DBG.mapa && s === '#gameVidas') {
        rotulo(e, 'Debug. Vidas ilimitadas.');
        texto(e.querySelector('b'), '∞');
        texto(e.querySelector('.vk'), 'Debug');
        ocultar(e.querySelector('.vt'), true);
        return;
      }
      e.classList.toggle('cero', v.n === 0);
      rotulo(e, label);
      texto(e.querySelector('b'), v.n);
      const vt = e.querySelector('.vt'); ocultar(vt, !carga);
      // La tarjeta conserva el aviso completo para lectores de pantalla.
      const corto = s === '#gameVidas' && typeof matchMedia === 'function' && matchMedia('(orientation:landscape) and (max-width:900px)').matches;
      texto(vt, carga && corto ? reloj(v.t - now) : aviso);
    });
  }
  setInterval(() => { if (!document.hidden) { latido(); pintar(); } }, 1000);
  // otra pestaña cambió las vidas: se actualiza el contador
  window.addEventListener('storage', ev => { if (ev.key === KEY || ev.key === null) pintar(); });
  window.addEventListener('pagehide', ev => {
    if (ev.persisted || !G || G.mode !== 'av' || G.over || G.vidaTerminada) return;
    if (typeof RESUME !== 'undefined' && RESUME.park(G)) return;
    const id = intentoActual(view(), false);
    if (id) { G.vidaTerminada = true; cerrar(id, 'perdió'); }
  });
  // el corazón late y muestra −1 o +1 al lado, en el indicador que se ve
  function bump(k) {
    pintar();
    if (k) SND.play(k < 0 ? 'perder-vida' : k >= 3 ? 'vidas-regalo' : 'ganar-vida', { delay: k < 0 && G && !$('#game').classList.contains('off') ? 1.1 : 0 });
    const e = [$('#gameVidas'), $('#mapVidas'), $('#homeVidas')].find(x => x && x.offsetParent && !x.hidden);
    if (!e) return;
    e.classList.remove('bump'); e.offsetWidth; e.classList.add('bump');
    if (!k) return;
    const f = document.createElement('div'); f.className = 'vdelta' + (k > 0 ? ' mas' : ''); f.textContent = k > 0 ? '+' + k : '−' + -k;
    e.appendChild(f); setTimeout(() => f.remove(), 1300);
  }
  // cartel al querer jugar sin vidas
  function sinVidas() {
    PERFIL.sinVidas();
    const dia = DIA.acceso() === 'ok' && DIA.left();
    const adVida = ADS && (AD.hoy().vidas || 0) < AYUDA.VIDAS_AD_DIA;
    modal(`<div class="sign"><h1>Sin vidas</h1></div><div class="body sinvidas">
      <div class="big"><img src="${VIDA_IMG}" alt=""></div>
      <p>Mañana recuperás todas las vidas.</p>
      <p>Se recargan en <span class="reloj" id="svReloj">${reloj()}</span></p>
      ${dia ? '<p>Mientras tanto, tenés la Partida del día.</p>' : ''}
      ${adVida ? `<div class="btns"><button class="tag red" id="svAd">${AD_ICO}+1 vida</button></div>` : ''}
      <div class="oferta"><p>${OFERTA_TXT}</p></div>
      <div class="btns"><button class="tag" id="svVolver">Volver</button><button class="tag${adVida ? '' : ' red'}" data-a="asociate">Asociate</button></div></div>`);
    if (adVida) $('#svAd').onclick = () => {
      $('#modal').classList.add('off'); clearInterval(t);
      AD.ver('+1 vida').then(ok => { if (!ok) return; AD.marca('vidas'); sumarAd(); LOG('premio_anuncio', { premio: 'vida' }); PROC.map(); });
    };
    $('#svVolver').onclick = () => { $('#modal').classList.add('off'); clearInterval(t); if (!$('#game').classList.contains('off')) PROC.map(); else pintar(); };
    const t = setInterval(() => {
      const r = $('#svReloj'); if (!r || $('#modal').classList.contains('off')) return clearInterval(t);
      if (hay()) { clearInterval(t); $('#modal').classList.add('off'); PROC.map(); return; }
      r.textContent = reloj();
    }, 1000);
  }
  // debug
  // premio de un anuncio: 1 vida (el reloj de la siguiente sigue corriendo)
  function sumarAd() {
    const v = view();
    if (v.n < max()) { update(v, s => { s.n = Math.min(max(), s.n + 1); }); bump(1); }
  }
  function poner(k) {
    const when = ahora(), v = view(when);
    if (!Number.isFinite(k)) return;
    update(v, s => { s.n = Math.max(0, Math.min(max(), Math.floor(k))); s.t = s.n < max() ? medianoche(when) : null; });
    pintar();
  }
  function reset() {
    const v = view();
    const reset = token();
    if (G && G.mode === 'av') G.vidaTerminada = true;
    update(v, s => Object.assign(s, fresh(), { n: max(), aso: P12.asociado, reset }));
  }
  // debug: las vidas se recuperan ya (como si fueran las 00:00)
  function adelantar() { const v = view(); if (v.t != null) update(v, s => { s.n = max(); s.t = null; }); pintar(); }
  // debug: salir o recargar en medio de un nivel no cobra la vida
  function sinCobro() { const id = intentoActual(view(), false); if (G && G.mode === 'av') G.vidaTerminada = true; if (id) cerrar(id, 'cancelado'); }
  const cancelAttempt = id => { if (id) cerrar(id, 'cancelado'); };
  return { falta, reloj, adelantar, sinCobro, cancelAttempt, sumarAd, hay, perder, ganar, enCurso, latido, pintar, sinVidas, sync, poner, reset, MAXN, MAXA, get n() { return view().n; } };
})();

// invitación a asociarse cuando le va bien (3 estrellas en Aventura), si el perfil dice que es buen momento
function ofertaTres(stars) {
  if (typeof DBG !== 'undefined' && DBG.mapa) return '';
  if (P12.asociado || !(stars === 3 || AD.hoy().vistos >= 3) || !PERFIL.ofrecer()) return '';
  return `<div class="oferta"><p>${OFERTA_TXT}</p>
    <div class="btns"><button class="tag red small" data-a="asociate">Asociate</button></div></div>`;
}

// Edición impresa. No genera otra partida ni altera la fecha elegida por la App.
const IMPRENTA = (() => {
  const meses = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  const fecha = d => Number(d.slice(8,10)) + ' ' + meses[Number(d.slice(5,7))-1] + ' ' + d.slice(0,4);
  const rotulo = (seccion, texto) => `<div class="rotulo">
    <span class="marca">Página<span>/</span>12</span>
    <span class="edicion"><strong>${seccion}</strong><span>${texto}</span></span></div>`;
  const cabecera = (d,titulo) => `<header class="impreso">${rotulo('Partida del día',fecha(d))}<h1>${titulo}</h1></header>`;
  function portada(L) {
    // Sólo se muestran los titulares y las ilustraciones del catálogo local.
    const pieza = Object.keys(HEADS).find(t => HEADS[t].includes(L.title));
    const titular = pieza ? L.title : 'Abre el kiosco del barrio';
    return `${rotulo('Partida del día',fecha(DIA.fecha()))}
      <div class="noticia"><strong>${titular}</strong><img alt="" src="${SPR(pieza || 'diario')}"></div>
      <div class="pie-tapa"><small class="pre">El kiosco abre en</small><b class="num"></b></div>`;
  }
  // Medalla, puntos y de dónde salen. El número grande es el mismo que recibe la App (score): los puntos de la partida
  // más el bonus por medalla. Al terminar, el desglose muestra el bonus en su propio renglón; al volver a entrar va solo el total.
  const miles = n => Number(n).toLocaleString('es-AR');
  function resultado({ titulo, dia: d, puntos, medalla, desglose = '', extra = '', btns, vivo = false }) {
    const bonus = DIA.bonus(medalla);
    if (bonus && desglose) desglose += `<div><span>Bonus por medalla</span><b>+${miles(bonus)}</b></div>`;
    return `${cabecera(d, titulo)}
      <div class="body">
        <div class="premio"${vivo ? ' id="rRow"' : ''}>
          ${medalla ? DIA.medalHTML(medalla, false) : ''}
          <div class="puntaje"><span>Puntos</span><b class="v"${vivo ? ' id="rScore"' : ''}>${miles(puntos + bonus)}</b></div>
        </div>
        ${desglose && `<div class="desglose">${desglose}</div>`}
        ${extra}<div class="btns">${btns}</div>
      </div>`;
  }
  return { fecha, miles, portada, resultado };
})();

// Asociate de prueba: animación de bienvenida
const ASOC = {
  debug() {
    try { localStorage.setItem('kiosco-cuenta-prueba', 'aso'); } catch (e) {}
    VIDAS.sync();
    const chispas = Array.from({ length: 18 }, (_, i) => {
      const a = i / 18 * Math.PI * 2, d = 70 + Math.random() * 50;
      return `<span class="chispa" style="--x:${Math.round(Math.cos(a) * d)}px;--y:${Math.round(Math.sin(a) * d)}px;animation-delay:${(Math.random() * .25).toFixed(2)}s">${STAR(true)}</span>`;
    }).join('');
    SND.play('bienvenida');
    modal(`<div class="sign"><h1>¡Ya sos Asociado!</h1></div><div class="body asocel">
      <div class="corazon"><div class="rayos"></div><img src="${VIDA_IMG}" alt="">${chispas}</div>
      <p>Gracias por bancar a Página/12. Ahora tenés 10 vidas.</p>
      <div class="btns"><button class="tag red" id="asoOk">Seguir</button></div></div>`);
    $('#asoOk').onclick = () => {
      $('#modal').classList.add('off');
      if (!$('#map').classList.contains('off')) PROC.map();
      else if (!$('#home').classList.contains('off')) HOME.show();
      else if (G && G.proc && G.over) PROC.map();
      else if (G) { if (G.mode === 'av') G.hints = Math.max(G.hints, 3); hud(); }
    };
  }
};

