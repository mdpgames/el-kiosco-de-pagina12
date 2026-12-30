
(() => {
const $ = s => document.querySelector(s);
const wait = ms => new Promise(r => setTimeout(r, ms));
/* Debug entra por recarga: todas las closures nacen sobre almacenamiento separado. */
const DEBUG_SCOPE = (() => {
  const flag = 'kiosco-debug-sandbox', prefix = 'kiosco-debug-v1:';
  let rawLocal = null, rawSession = null;
  try { rawLocal = globalThis.localStorage; } catch (e) {}
  try { rawSession = globalThis.sessionStorage; } catch (e) {}
  const q = new URLSearchParams(location.search);
  const allowed = !/(^|\.)pagina12\.com\.ar$|^p12[a-z0-9-]*\.vercel\.app$/.test(location.hostname) && !q.has('date') && !q.has('userId');
  let active = false;
  try { active = allowed && rawSession?.getItem(flag) === '1'; } catch (e) {}
  // El mapa de prueba se inicia sin leer ni escribir las partidas de la cuenta
  // o del panel Debug persistente. Sólo existe hasta salir o recargar.
  const canPreview = allowed && globalThis.self === globalThis.top && !q.has('prueba');
  const preview = canPreview && q.getAll('debugMapa').length === 1 && q.get('debugMapa') === '1';
  if (preview) active = true;
  function switchMap() {
    if (!canPreview) return;
    const url = new URL(location.href);
    if (preview) { url.searchParams.delete('debugMapa'); url.hash = 'niveles'; }
    else { url.searchParams.set('debugMapa', '1'); url.searchParams.delete('medir'); }
    location.replace(url.href);
  }
  function storage(raw) {
    if (!active && raw) return raw;
    const memory = new Map(), name = key => (active ? prefix : '') + String(key);
    const keys = () => {
      const out = new Set(memory.keys());
      try { for (let i = 0; i < raw.length; i++) { const key = raw.key(i); if (key && (!active || key.startsWith(prefix))) out.add(active ? key.slice(prefix.length) : key); } } catch (e) {}
      return [...out];
    };
    return {
      getItem(key) { try { const value = raw?.getItem(name(key)); if (value != null) return value; } catch (e) {} return memory.get(String(key)) ?? null; },
      persistentItem(key) { try { return raw ? raw.getItem(name(key)) : undefined; } catch (e) { return undefined; } },
      setItem(key, value) { memory.set(String(key), String(value)); try { raw?.setItem(name(key), String(value)); } catch (e) {} },
      removeItem(key) { memory.delete(String(key)); try { raw?.removeItem(name(key)); } catch (e) {} },
      clear() { keys().forEach(key => this.removeItem(key)); }, key: i => keys()[i] ?? null, get length() { return keys().length; }
    };
  }
  function transition(on) {
    if (preview) { if (!on) switchMap(); return false; }
    if (!allowed || !rawSession) return false;
    try {
      on ? rawSession.setItem(flag, '1') : rawSession.removeItem(flag);
      rawSession.setItem((on ? prefix : '') + 'kiosco-dbg-abierto', '1');
      // Entrar al panel de pruebas no penaliza el intento real; los saldos no se editan.
      if (typeof VIDAS !== 'undefined' && VIDAS.sinCobro) VIDAS.sinCobro();
      location.reload(); return true;
    } catch (e) { return false; }
  }
  const local = storage(preview ? null : rawLocal);
  if (preview) {
    // Respetar el silencio y volumen del dispositivo sin compartir escrituras.
    try {
      const sound = rawLocal?.getItem('kiosco-sonido');
      if (sound != null) local.setItem('kiosco-sonido', sound);
    } catch (e) {}
  }
  return { active, allowed, canPreview, preview, switchMap,
    local, session: storage(preview ? null : rawSession),
    enter: () => transition(true), exit: () => transition(false) };
})();
const localStorage = DEBUG_SCOPE.local, sessionStorage = DEBUG_SCOPE.session;
/* ---------- modo prueba (?prueba o ?prueba=1-20): registra mouse y jugadas ---------- */
const TEST = (() => { const m = location.search.match(/[?&]prueba(?:=(\d+)-(\d+))?/); return m ? { from: +(m[1] || 1), to: +(m[2] || 20) } : null; })();
const T0 = performance.now(), LOGQ = [], LOGALL = [];
let PROC = null; // modo procedural (se define más abajo)
function LOG(e, d) { if (typeof DIAG !== 'undefined') DIAG.event(e, d || {}); if (PROC && G && (G.proc || G.mode === 'dia')) PROC.ev(e, d || {});
  if (PERFIL && G && (G.proc || G.mode === 'dia') && ['agarrar', 'mover', 'deshacer', 'pista'].includes(e)) PERFIL.act();
  if (VIDAS && e === 'mover' && G && G.mode === 'av') VIDAS.enCurso(); if (!TEST) return; const o = Object.assign({ t: Math.round(performance.now() - T0), e, lv: G ? G.n : 0, at: G ? G.att : 0 }, d || {}); LOGQ.push(o); LOGALL.push(o); }
const NAMES = {diario:'Diario Página/12',radio:'Radio AM 750',sifon:'Sifón',alfajor:'Alfajor',mate:'Mate',casete:'Casete NO',bondi:'Bondi del 12',
  pinguino:'Pingüino de bodegón',empanada:'Empanada',ancho:'Ancho de espadas',damajuana:'Damajuana',pava:'Pava enlozada',chupetin:'Chupetín',
  joystick:'Joystick Jugá 12',vinilo:'Vinilo Radar',balero:'Balero',bombo:'Bombo legüero',pelota:'Pelota de potrero',bandoneon:'Bandoneón',subte:'Subte A',maquina:'Máquina de escribir'};
const ANIM = {diario:'sway',radio:'pulse',sifon:'wob',alfajor:'bob',mate:'wob',casete:'sway',bondi:'drive',pinguino:'wob',empanada:'bob',ancho:'swing',
  damajuana:'wob',pava:'wob',chupetin:'swing',joystick:'pulse',vinilo:'sway',balero:'bounce',bombo:'pulse',pelota:'bounce',bandoneon:'squeeze',subte:'swing',maquina:'pulse',
  caramelo:'pulse'};
// piezas especiales (no son productos de la planilla): la caja y el caramelo
const SPECIAL = { caja: 'Caja', caramelo: 'Caramelo' };
const SPR = t => 'sprites/' + t + '.webp';   // juego3d: todas las imágenes salen de los modelos 3D (la caja y el caramelo también)
const nameOf = t => NAMES[t] || SPECIAL[t];
const COLORS = ['#74b9e6','#ffffff','#c2272d','#f2b632','#2f8a87'];
// Glosario fijo (ver GDD, secciones 9.1 y 15.6). Cada cosa se nombra siempre igual: góndola (todos los estantes), estante,
// producto, frente, atrás, venta, movimiento, persiana, rotativa, pliego, envuelto, caja, caramelo, estrellas, pista,
// reiniciar, lugar libre, barrio, Aventura, Partida del día, Configuración, Cómo jugar.
const TIPS = {
  1:'Arrastrá un producto a otro estante. Juntá 3 iguales en un estante y se venden.',
  2:'Los productos oscuros están atrás. Vaciá el frente de su estante y pasan adelante.',
  3:'Terminá con tiempo de sobra para ganar más estrellas.',
  16:TUTORIAL_COPY.mechanics.persiana,
  31:TUTORIAL_COPY.mechanics.rotativa,
  35:TUTORIAL_COPY.mechanics.envuelto
};
const NEW = {1:'Para arrancar', 2:'Nuevo: productos de atrás', 3:'Estrellas', 16:'Nuevo: persiana', 31:'Nuevo: rotativa', 35:'Nuevo: paquetes envueltos'};
// Mecánicas de Aventura: cartel de la tapa del nivel que la presenta (volanta, titular y una línea de ayuda)
const MECH = {
  persiana: { name: 'Persiana', vol: 'Nuevo: persiana', title: 'Bajó la persiana', tip: TIPS[16] },
  envuelto: { name: 'Paquete envuelto', vol: 'Nuevo: paquetes envueltos', title: 'Llegó envuelto en diario', tip: TIPS[35] },
  rotativa: { name: 'Rotativa', vol: 'Nuevo: rotativa', title: 'Arrancó la rotativa', tip: TIPS[31] },
  caja: { name: 'Caja', vol: 'Nuevo: caja', title: 'Llegó el reparto', tip: 'La caja no se mueve. Desaparece con una venta en un estante pegado: arriba, abajo o al costado.' },
  caramelo: { name: 'Caramelo', vol: 'Nuevo: caramelo', title: 'Vuelto en caramelos', tip: 'El caramelo no se mueve. Llevá 2 productos iguales a su estante y se venden con él.' }
};
const HEADS = {
  diario:['Página/12 se agotó en todos los kioscos','Edición especial: los canillitas no dan abasto'],
  radio:['AM 750: la radio que no se apaga','Alguien movió la antena y se armó'],
  sifon:['Se destapó el sifón','Soda: presión récord en el barrio'],
  alfajor:['Alfajor: crisis de triple capa','Confirmado: el relleno es de dulce de leche'],
  mate:['El mate pasó de mano en mano','Ronda de mate: nadie dijo gracias'],
  casete:['El casete que dijo NO','Vuelve el método de rebobinar con birome'],
  bondi:['El 12 vino lleno y no paró','El bondi dobló en la esquina de siempre'],
  pinguino:['El pingüino volvió al bodegón','Vino de la casa: el pingüino sirve primero'],
  empanada:['Empanadas: el repulgue que divide al barrio','Ganó la de carne cortada a cuchillo'],
  ancho:['El ancho de espadas mató al siete','Truco: cantaron retruco y se armó'],
  damajuana:['La damajuana resiste','El bodegón brinda con damajuana'],
  pava:['Hirvió la pava: el mate, en peligro','La pava silbó antes de tiempo'],
  chupetin:['El chupetín más largo del barrio','El kiosco se quedó sin monedas'],
  joystick:['Jugá 12: récord de partidas','Insert coin: vuelven los fichines'],
  vinilo:['Radar gira a 33 revoluciones','Lado B: el disco que nadie esperaba'],
  balero:['Balero: emboque histórico','El balero no se dejó embocar'],
  bombo:['El bombo legüero se oyó en todo el barrio','Llegó la chacarera a la góndola'],
  pelota:['Picado en el potrero: terminó en empate','Pan y queso: la pelota elige equipo'],
  bandoneon:['El bandoneón respiró hondo','Tango en la góndola: el fuelle no para'],
  subte:['La línea A vuelve con todo','Subte A: los vagones de madera, en la memoria'],
  maquina:['Cierre de edición: la máquina echa humo','La máquina de escribir no perdona errores']
};
const TITLES = Object.fromEntries(LEVELS.map(L => [L.n, [L.title || 'Abrió el kiosco', '']]));
const STAR_ORO = () => `<svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="gOro" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7cf"/><stop offset=".4" stop-color="#ffe08a"/><stop offset=".65" stop-color="#e9a93a"/><stop offset="1" stop-color="#b36a1c"/></linearGradient></defs><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2 6.4 20.2l1.1-6.3L2.9 9.5l6.3-.9z" fill="url(#gOro)" stroke="#2a1206" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
// Segundos de juego activo. El tiempo de gracia nunca modifica las metas de dos y tres estrellas.
function starLims(baseSeconds, level) {
  const goals=level?.rewardClock;
  if (goals?.base===baseSeconds && Number.isInteger(goals.s3) && Number.isInteger(goals.s2)
      && goals.s3 > 0 && goals.s3 < goals.s2 && goals.s2 < baseSeconds)
    return {s3:goals.s3,s2:goals.s2,s1:baseSeconds};
  // Intentos iniciados en la edición anterior conservan sus metas originales.
  return { s3: Math.floor(baseSeconds * .65), s2: Math.floor(baseSeconds * .85), s1: baseSeconds };
}
const STAR = on =>`<svg viewBox="0 0 24 24" aria-hidden="true"${on ? ' class="on"' : ''}><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2 6.4 20.2l1.1-6.3L2.9 9.5l6.3-.9z" fill="${on ? '#f2b632' : 'rgba(0,0,0,.12)'}" stroke="${on ? '#8f5527' : '#6b4a2b'}" stroke-width="1.4" stroke-linejoin="round"/></svg>`;

/* ---------- progreso ---------- */
// tut: ya vio Cómo jugar; avIntro: ya vio la bienvenida de Aventura
let P = { best: {}, open: 1, all: false, tut: false, avIntro: false, vistas: {} };
try { Object.assign(P, JSON.parse(localStorage.getItem('kiosco-p12') || '{}')); } catch (e) {}
for (const key of ['best','vistas']) if (!P[key] || typeof P[key] !== 'object' || Array.isArray(P[key])) P[key] = {};
delete P.snd; delete P.vol; // versiones anteriores tenían sonido (se sacó el 26/11/2026)
const save = () => { if (TEST) return; try { localStorage.setItem('kiosco-p12', JSON.stringify(P)); } catch (e) {} };

/* ---------- Página/12 ----------
   Si la persona es asociada sale de una sola señal. En la prueba: ?asociado=1 en el link, o window.KIOSCO_ASOCIADO = true
   antes de cargar el juego. Todo lo que se manda a la plataforma pasa por P12.enviar (postMessage a la página que contiene el juego). */
/* La App de Página/12 abre el juego en un iframe con ?date=AAAA-MM-DD&userId=…&cfg=1 (cfg=1 = Asociado).
   Cada parámetro cuenta solo si viene una única vez. Sin date y userId válidos, el juego corre en modo local con la fecha de Argentina. */
const APP = (() => {
  const q = new URLSearchParams(location.search), one = k => { const v = q.getAll(k); return v.length === 1 ? v[0] : null; };
  const hoy = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);   // Argentina (UTC−3), cambia a la medianoche
  const valida = s => { if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false; const d = new Date(s + 'T12:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === s; };
  const date = one('date'), user = one('userId');
  const app = !DEBUG_SCOPE.active && valida(date) && !!user && user.length <= 191;
  return {
    app, userId: app ? user : null, cfg: one('cfg') === '1', hoy,
    fecha: app ? date : hoy(),
    enIframe: window.self !== window.top,
    // webs de la App autorizadas; las mismas van en vercel.json (frame-ancestors) y runtime-config.json (appOrigins)
    ORIGENES: ['https://juegos.pagina12.com.ar', 'https://keen-alfajores-9c13b3.netlify.app'],
    URL_JUEGO: 'https://juegos.pagina12.com.ar/juegos/p12kiosco',
    URL_ASOCIATE: 'https://www.pagina12.com.ar/socios/'
  };
})();
const P12 = {
  // Manda un mensaje a la web autorizada que abrió el juego. Si no se puede saber cuál es, a todas las autorizadas:
  // el navegador lo entrega solo a la que coincide con la página de afuera. Nunca '*'.
  aLaApp(msg) {
    if (!APP.enIframe) return;
    let padre = '';
    try { const ao = location.ancestorOrigins; padre = ao && ao.length ? ao[0] : new URL(document.referrer).origin; } catch (e) {}
    for (const o of APP.ORIGENES.includes(padre) ? [padre] : APP.ORIGENES) try { window.parent.postMessage(msg, o); } catch (e) {}
  },
  // Debug (botones de prueba en Configuración): solo en la PC de desarrollo, en GitHub Pages y en el HTML único abierto como archivo, nunca en la versión de Página/12
  // Ahora se ve en cualquier lugar donde se suba (protos, generaciondigitalgames.com, HTML único) y se apaga solo en la versión de Página/12:
  // dentro de la App (date + userId), en pagina12.com.ar o en los proyectos de Vercel p12*.vercel.app
  prueba: !(APP.app || /(^|\.)pagina12\.com\.ar$|^p12[a-z0-9-]*\.vercel\.app$/.test(location.hostname)),
  // Tipo de cuenta: 'aso' (Asociado), 'free' (con sesión, no Asociado) o 'out' (sin sesión).
  // En la prueba se elige en el panel Debug (queda guardado y recarga el juego) o con ?cuenta=aso|free|out en el link.
  // Dentro de la App: cfg=1 es Asociado; con userId es 'free'; sin userId es 'out' (modo local).
  get cuenta() {
    if (APP.cfg) return 'aso';
    if (!this.prueba) return APP.app ? 'free' : 'out';
    const m = location.search.match(/[?&]cuenta=(aso|free|out)\b/);
    if (m) return m[1];
    if (/[?&]asociado=(1|si|true)/.test(location.search)) return 'aso';
    let g = null, viejo = null;
    try { g = localStorage.getItem('kiosco-cuenta-prueba'); viejo = localStorage.getItem('kiosco-asociado-prueba'); } catch (e) {}
    return g === 'aso' || g === 'free' || g === 'out' ? g : viejo === '1' ? 'aso' : 'free';
  },
  get asociado() { return this.cuenta === 'aso'; },
  get logueado() { return this.cuenta !== 'out'; },
  // resultado de la Partida del día para la App: un objeto (no texto JSON), solo al origen de la App, Medal igual a contracts.medal
  resultado(contracts) {
    if (DEBUG_SCOPE.active) return;
    const msg = { Medal: contracts.medal, contracts };
    this.aLaApp(msg);
    if (TEST || this.prueba) console.log('[P12] resultado', msg);
  },
  // Después del resultado: pide a la App que muestre su pantalla, aunque ese resultado ya lo tuviera.
  verResultados() {
    if (DEBUG_SCOPE.active) return;
    // En el link directo no hay App alrededor: se abre el Kiosco de la App, donde están las estadísticas.
    if (!APP.enIframe) return void window.open(APP.URL_JUEGO, '_blank', 'noopener');
    this.aLaApp({ show: 'results' });
  },
  // Aviso a la App (HUB) de que se abrió Aventura, sin progreso ni datos de la persona. Uno por cada entrada desde el inicio: la App descarta los repetidos.
  aventura() {
    if (DEBUG_SCOPE.active) return;
    const msg = { type: 'P12_ADVENTURE_ENTER', mode: 'adventure' };
    this.aLaApp(msg);
    if (TEST || this.prueba) console.log('[P12] aventura', msg);
  },
  // eventos internos: solo se anotan en la consola de prueba (a la App van el resultado de la Partida del día y la entrada a Aventura)
  enviar(ev, datos) { if (DEBUG_SCOPE.active) return; if (TEST || /[?&]debug/.test(location.search)) console.log('[P12]', ev, datos); }
};
/* ---------- Debug (solo en la prueba: PC, GitHub Pages y el HTML único abierto como archivo) ----------
   Pedido de Joaco (Slack, 09/12/2026): el debug tiene que poder desbloquear todos los niveles, recargar el juego como
   Asociado / Free / Deslogueado y frenar o modificar todo lo que el juego tenga. El panel está más abajo (DBGUI);
   acá quedan solo las opciones que otras partes del juego consultan. En Página/12 (Vercel) P12.prueba es false: todo esto no hace nada. */
const DBG = (() => {
  const KEY = 'kiosco-dbg'; let F = {};
  try { F = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
  const g = k => P12.prueba && !!F[k];
  return {
    get mapa() { return DEBUG_SCOPE.preview; },
    get todos() { return this.mapa || g('todos'); },
    get vidasInf() { return this.mapa || g('vidasInf'); },
    get congelar() { return g('congelar'); },     // el reloj de la próxima vida se frena
    get adRapido() { return g('adRapido'); },     // los anuncios duran 1 s en vez de 5 s
    libre: false, stars: 0,                       // libre: salta el candado de Asociados una sola vez; stars: fuerza las estrellas al ganar
    toggle(k) { F[k] = !F[k]; try { localStorage.setItem(KEY, JSON.stringify(F)); } catch (e) {} return !!F[k]; }
  };
})();
// Versión vidas: en la prueba (PC y GitHub Pages) Asociate no sale del juego: te hace Asociado con una animación.
// Se deshace en Configuración > Debug. En Página/12 abre la página de socios como siempre.
const asociate = () => {
  if (PERFIL) PERFIL.marca('asociate');
  if (P12.prueba && !P12.asociado) return ASOC.debug();
  window.open(APP.URL_ASOCIATE, '_blank', 'noopener');
};
/* ---------- Versión anuncios: anuncio simulado ----------
   Pedido de Joaco (Slack, 01/12/2026): anuncio de prueba que dura 5 s y da el premio. No usa ninguna herramienta de anuncios.
   AD.ver(premio): pantalla completa con cuenta regresiva de 5 s; al terminar aparece la X y se entrega el premio.
   Siempre lo pide el jugador con un botón que lleva el ícono de pantalla; nunca aparece solo.
   El botón de borde punteado es solo para probar (no aparece en Página/12): termina el anuncio en el acto y da el premio.
   Devuelve una promesa: true si se ganó el premio. Los Asociados nunca ven anuncios: reciben el premio directo. */
const AD_ICO = '<img class="adico" src="skin/img/carton/icono-anuncio.webp" alt="" aria-hidden="true" draggable="false">';   // juego3d: ícono de cartón (Codex u6)
/* Primer lanzamiento en la App de Página/12: SIN anuncios (Santi Peñalver vía Joaco, Slack, 09/12/2026). Las vidas quedan; las recompensas por anuncio se van.
   Todo el código de anuncios queda guardado y apagado con ADS = false, porque más adelante van a volver. Para probarlo: ?ads=1 en el link (solo en la prueba). */
const ADS = P12.prueba && /[?&]ads=1/.test(location.search);
const AD = (() => {
  const KEY = 'kiosco-anuncios';
  let on = false, SEG = 5;
  // cuántos anuncios vio hoy (para la invitación a asociarse y para Debug)
  function hoy() { let d = {}; try { d = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {} if (d.fecha !== APP.hoy()) d = { fecha: APP.hoy(), vistos: 0, total: d.total || 0 }; return d; }
  function suma() { const d = hoy(); d.vistos++; d.total = (d.total || 0) + 1; try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
  function ver(premio) {
    if (P12.asociado) return Promise.resolve(true);
    if (on) return Promise.resolve(false);
    on = true; clearSel(); SEG = DBG.adRapido ? 1 : 5;
    const el = $('#ad');
    el.innerHTML = `<div class="adtop"><span class="adlbl">Anuncio</span><span class="adt" id="adT">${SEG}</span></div>
      <div class="adbar"><i id="adBar"></i></div>
      <div class="admid"><div class="adbox">Acá va un anuncio<small>Anuncio de prueba · ${SEG} s</small></div>
        <div class="adpremio" id="adPremio">${premio}</div></div>
      ${P12.prueba ? '<button class="adtest" id="adTest">Saltar ya (prueba)</button>' : ''}`;
    el.classList.remove('off'); SND.play('anuncio-abre');
    LOG('anuncio', { premio });
    return new Promise(res => {
      const t0 = performance.now();
      let fin = false, raf = 0;
      const cerrar = () => { if (!on) return; on = false; cancelAnimationFrame(raf); el.classList.add('off'); el.innerHTML = ''; suma(); res(true); };
      const terminar = () => {
        if (fin) return; fin = true; SND.play('anuncio-recompensa');
        $('#adBar').style.width = '100%';
        $('#adPremio').classList.add('ok'); $('#adPremio').textContent = '✓ ' + premio;
        $('#adT').outerHTML = '<button class="adx" id="adX" aria-label="Cerrar anuncio">✕</button>';
        $('#adX').onclick = cerrar; $('#adX').focus(); if ($('#adTest')) $('#adTest').hidden = true;
      };
      const paso = t => {
        if (!on || fin) return;
        const sg = (t - t0) / 1000;
        $('#adBar').style.width = Math.min(100, 100 * sg / SEG) + '%';
        $('#adT').textContent = Math.max(0, Math.ceil(SEG - sg));
        if (sg >= SEG) return terminar();
        raf = requestAnimationFrame(paso);
      };
      raf = requestAnimationFrame(paso);
      if ($('#adTest')) $('#adTest').onclick = () => { terminar(); cerrar(); };
    });
  }
  function marca(k) { const d = hoy(); d[k] = (d[k] || 0) + 1; try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
  return { ver, hoy, marca, get on() { return on; } };
})();
/* Ayudas en Aventura sin asociarse (Asociados: Deshacer sin límite, 3 pistas y tiempo adicional con anuncios).
   Cantidades: decisión propia, sin fuente (documentos/INVESTIGACION.md, 01/12/2026). El premio de cada anuncio es
   siempre el mismo: no se encarece ni se achica con los intentos. */
const AYUDA = { DESHACER: 3, DESHACER_AD: 3, PISTAS: 1, PISTAS_AD: 1, PISTAS_AD_MAX: 2, EXTRA_SECONDS: 20, VIDAS_AD_DIA: 3 };
const limitado = () => !!G && G.mode === 'av' && !P12.asociado;

// Aventura: los niveles 1 a 10 son para todos; desde el 11, solo Asociados (Joaco en Slack, 27/11/2026; Lutte, 01/12/2026).
// Las vidas valen para todos dentro de lo que cada uno puede jugar.
const AV_LIBRES = 10;
const avLibre = n => P12.asociado || n <= AV_LIBRES || DBG.todos || DBG.libre;
const AV_ASO = 'Los niveles 1 a 10 de Aventura son para todos. Desde el nivel 11, Aventura es exclusiva para Asociados de Página/12.';
// cartel de lo exclusivo para Asociados: Asociate abre la página de Página/12 en otra pestaña, así no se pierde el juego
const exclusivo = txt => modal(`<div class="sign"><h1>Exclusivo para Asociados</h1></div><div class="body"><p>${txt}</p>
    <div class="btns"><button class="tag" data-a="close">Volver</button><button class="tag red" data-a="asociate">Asociate</button></div></div>`);

