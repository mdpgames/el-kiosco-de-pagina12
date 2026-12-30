/* ---------- Partida del día ----------
   Fija (la de Página/12, desde el 25/11/2026): la misma góndola para todos ese día, armada solo con la fecha (PROC.makeFija).
   No Asociados: 1 partida por día. Asociados: rejuegan esa misma góndola todas las veces que quieran (Jugar de nuevo).
   A la App va su mejor partida. (Del 26/11/2026 hasta este cambio los Asociados seguían con 50 góndolas «extra»; se sacó.)
   Se guardan el tablero y el tiempo activo, incluida la última acción aceptada.
   Medalla (solo en este modo): bronce por jugar (perder o ganar con 1 estrella), plata ganando con 2, oro ganando con 3.
   La guía de P12 pide que toda partida terminada dé al menos bronce: si no se manda nada, la App no la registra.
   A la App va la mejor partida del día,
   con score = puntos + bonus de medalla (plata +5000, oro +10000): así los umbrales del Panel (0 / 5000 / 10000)
   dan la misma medalla que el juego. Los puntos de una partida no llegan a 5000.
   Debug: "Partida del día: adaptativa" usa el algoritmo de Aventura (PROC.makeDia), como antes del 25/11/2026. */
const insignia = metal => `<span class="insignia ${metal}" aria-hidden="true">${STAR(true)}</span>`;
const DIA = (() => {
  const ACCOUNT_KEY = STATE.key('kiosco-dia'), KEY = APP.app ? ACCOUNT_KEY + ':date:' + APP.fecha : ACCOUNT_KEY;
  const RKEY = STATE.key('kiosco-record');
  // Estas claves viejas ya identificaban a la cuenta; conservarlas es seguro. Las claves globales nunca se importan.
  if (APP.app && APP.userId) {
    const legacyDay = 'kiosco-dia:' + APP.userId, legacyRecord = 'kiosco-record:' + APP.userId;
    const candidates = [ACCOUNT_KEY, ...(legacyDay.startsWith('kiosco-dia:user:') ? [] : [legacyDay])];
    if (STATE.read(KEY) === null) for (const previous of candidates) {
      const saved = DAILY_SAVE.day(STATE.json(previous), APP.fecha);
      if (saved) { STATE.write(KEY, JSON.stringify(saved)); break; }
    }
    if (STATE.read(RKEY) === null && !legacyRecord.startsWith('kiosco-record:user:') && STATE.read(legacyRecord) !== null)
      STATE.write(RKEY, STATE.read(legacyRecord));
  }
  const BONUS = { bronze: 0, silver: 5000, gold: 10000 }, METAL = { bronze: 'Bronce', silver: 'Plata', gold: 'Oro' };
  const adapt = () => { try { return P12.prueba && localStorage.getItem('kiosco-dia-adapt') === '1'; } catch (e) { return false; } };
  const fecha = () => APP.app ? APP.fecha : APP.hoy();
  // copia en memoria: si el navegador no deja usar localStorage (iframe con el almacenamiento de terceros bloqueado),
  // la partida del día sigue entera mientras la página esté abierta
  const leer = STATE.read, escribir = STATE.write;
  const clone = value => JSON.parse(JSON.stringify(value));
  const REM = APP.app && !TEST, SCHEMA = 1, SAFE = KEY + ':valido';
  const token = () => typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
  const owner = token(), leaseKey = day => KEY + ':turno:' + day, lease = day => STATE.json(leaseKey(day));
  const taken = day => { const l = lease(day); return l && l.owner !== owner && l.until > Date.now(); };
  function reserve(day) {
    if (taken(day)) return false;
    escribir(leaseKey(day),JSON.stringify({owner,until:Date.now()+15000}));
    return lease(day)?.owner === owner;
  }
  function release() {
    if (cur && lease(cur.day)?.owner === owner) STATE.remove(leaseKey(cur.day));
  }
  function load() {
    const day = fecha(), raw = STATE.json(KEY);
    return DAILY_SAVE.day(raw,day) || DAILY_SAVE.day(STATE.json(SAFE),day) ||
      DAILY_SAVE.day(raw,day,false) || {fecha:day,jugadas:[]};
  }
  let S = load(), cur = null, loadingDay = false;
  function persist(day) {
    if (!DAILY_SAVE.day(day,fecha())) return false;
    const text = JSON.stringify(day);
    const local = escribir(KEY,text);
    if (local === 'local' && leer(KEY) === text) escribir(SAFE,text);
    return true;
  }
  function store(defer = false) {
    STATE.mark(S);
    if (!persist(S)) { S = load(); return false; }
    if (cur) cur.rev = S.changeId;
    if (REM) saver.save(snapshot(),defer);
    return true;
  }
  // La envoltura de la API es la misma para un intento abierto o terminado.
  const snapshot = () => ({ schemaVersion: SCHEMA, partida_finalizada: !S.enCurso && terminadas().length > 0, fecha: S.fecha,
    updatedAt: S.updatedAt || 0, revision: S.revision || 0, changeId: S.changeId || '',
    dia: S, result: !S.enCurso && mejor() ? contracts(mejor()) : null });
  const validRemote = st => st?.schemaVersion === SCHEMA && (st.fecha == null || st.fecha === fecha()) &&
    DAILY_SAVE.count(st.updatedAt ?? 0,Number.MAX_SAFE_INTEGER-1) && DAILY_SAVE.count(st.revision ?? 0,Number.MAX_SAFE_INTEGER-1) &&
    !!DAILY_SAVE.day(st.dia,fecha());
  // Validar también lo que se va a enviar. El resultado se deriva del mejor
  // intento y nunca admite datos adicionales introducidos en la cola local.
  function validPost(st) {
    if (!validRemote(st)) return false;
    const best = !st.dia.enCurso && st.dia.jugadas.reduce((a,j) =>
      !a || j.puntos + BONUS[j.medal] > a.puntos + BONUS[a.medal] ? j : a,null);
    if (st.partida_finalizada !== !!best) return false;
    if (!best) return st.result == null;
    const r = st.result;
    if (!r) return false;
    // points repite a score. Se aceptan también las partidas guardadas con las reglas anteriores, para no perderlas:
    // hasta la 0.15.4, points sin el bonus; en la 0.15.5 y la 0.15.6, sin points.
    const total = best.puntos + BONUS[best.medal], conPoints = 'points' in r;
    return Object.keys(r).length === (conPoints ? 4 : 3) && (!conPoints || r.points === total || r.points === best.puntos) &&
      r.medal === best.medal && r.score === total && r.moves === best.movimientos;
  }
  // Actualizar la captura antes del envío de salida que registra STATE.queue.
  // Conservar el tablero estable aunque esté volando una venta.
  function saveTime(defer = false) {
    if (!cur?.started || !G || G.dailyAttempt !== cur.id || G.over || G.resumeReplay || !S.enCurso?.snap) return;
    CLOCK.sync(G);
    const e = S.enCurso;
    if (e.snap.elapsedMs === G.elapsedMs && e.L.seconds === G.L.seconds) return;
    e.snap.elapsedMs = G.elapsedMs;
    e.L.seconds = G.L.seconds;
    store(defer);
  }
  const park = () => { if (cur?.started && owns()) saveTime(true); };
  addEventListener('pagehide',park);
  document.addEventListener('visibilitychange',() => { if (document.hidden) park(); });
  const saver = STATE.queue({ storageKey: STATE.key('kiosco-dia-pendiente') + ':' + fecha(), date: fecha(), enabled: REM, validate:validPost });
  function recoverPending() {
    const pending = saver.pending;
    if (taken(fecha()) || !validRemote(pending)) return;
    const recovered = DAILY_SAVE.day(pending.dia,fecha());
    if (STATE.compare(recovered,S) > 0 && persist(recovered)) S = recovered;
  }
  recoverPending();
  if (REM) setInterval(() => { if (cur?.started && owns() && S.enCurso) saver.save(snapshot()); }, 15000);
  const saveStatus = () => ({local:STATE.storage(KEY), ...saver.status(snapshot())});
  const onSaveStatus = fn => saver.subscribe(fn);
  // Registros anteriores sin revisión: comparar progreso antes de usar savedAt como fecha de referencia.
  function legacyAhead(local, remote) {
    if (local.jugadas.length !== remote.jugadas.length) return local.jugadas.length > remote.jugadas.length;
    const completed = state => state.jugadas.filter(j => j.medal).length;
    if (completed(local) !== completed(remote)) return completed(local) > completed(remote);
    return (local.enCurso?.snap?.elapsedMs || 0) > (remote.enCurso?.snap?.elapsedMs || 0);
  }
  // Nunca reemplazar una captura local más nueva por una copia remota anterior.
  async function cargar() {
    if (!REM || loadingDay) return;
    loadingDay = true;
    try {
      for (const wait of [0,2000]) {
        if (wait) await new Promise(r => setTimeout(r,wait));
        try {
          const r = await fetch('api/game-state?' + new URLSearchParams({date:APP.fecha,userId:APP.userId}), {cache:'no-store',signal:AbortSignal.timeout(8000)});
          const d = await r.json().catch(() => null);
          if (!r.ok || typeof d?.found !== 'boolean') continue;
          S = load();
          if (cur || taken(fecha())) return;
          recoverPending();
          if (!d.found) { if (S.jugadas.length) saver.save(snapshot()); return; }
          const st = d.state;
          if (!validRemote(st)) {
            // Si nunca hubo copia local, rescatar resultados independientes de un intento corrupto.
            if (!S.jugadas.length && !S.changeId && st?.schemaVersion === SCHEMA && (st.fecha == null || st.fecha === fecha())) {
              const partial = DAILY_SAVE.day(st.dia,fecha(),false);
              if (partial?.jugadas.length && persist(partial)) S = partial;
            }
            return;
          }
          const remote = DAILY_SAVE.day(st.dia,fecha());
          const keepLegacy = !S.updatedAt && !remote.updatedAt && legacyAhead(S,remote);
          if (!remote.updatedAt) remote.updatedAt = +st.updatedAt || Date.parse(d.savedAt || '') || 0;
          // Un intento ya cerrado no vuelve a abrirse por una respuesta atrasada.
          const finished = remote.enCurso && S.jugadas[remote.enCurso.k]?.medal &&
            (!remote.enCurso.id || S.jugadas[remote.enCurso.k].id === remote.enCurso.id);
          if (keepLegacy || finished || STATE.compare(S,remote) > 0) {
            if (!S.updatedAt) store(); else saver.save(snapshot());
          } else if (persist(remote)) {
            S = remote; saver.adopt(snapshot());
          }
          return;
        } catch (e) {}
      }
      console.warn('[kiosco] No se pudo leer la partida de Página/12. Se usa la de este navegador.');
    } finally { loadingDay = false; saver.resume(); }
  }
  // hoy: todos; días anteriores: solo Asociados; días futuros: nadie
  function acceso() { const f = fecha(), h = APP.hoy(); return f > h ? 'futuro' : f < h && !P12.asociado ? 'archivo' : 'ok'; }
  const available = () => P12.asociado ? Infinity : S.enCurso ? 1 : Math.max(0, 1 + (S.extra || 0) - S.jugadas.length);
  function left() {
    S = load();
    return acceso() === 'ok' ? available() : 0;
  }
  function homeStatus() {
    const access = acceso();
    if (access === 'futuro') return 'future';
    if (access === 'archivo') return 'archive';
    if (loadingDay) return 'loading';
    S = load();
    if (!available()) return 'result';
    if (taken(S.fecha)) return 'busy';
    return S.enCurso ? 'resume' : 'play';
  }
  // Versión anuncios: quien no es Asociado puede jugar 1 partida más por día mirando un anuncio (decisión propia, sin fuente)
  const OTRA_MAX = 1;
  const puedeOtraAd = () => ADS && !P12.asociado && acceso() === 'ok' && !S.enCurso && (S.extra || 0) < OTRA_MAX && left() === 0;
  function otraConAnuncio() {
    if (!puedeOtraAd()) return HOME.show();
    AD.ver('+1 partida').then(ok => { if (!ok) return; S = load(); S.extra = (S.extra || 0) + 1; store(); LOG('premio_anuncio', { premio: 'partida' }); play(); });
  }

  const terminadas = () => S.jugadas.filter(j => j.medal);
  const bonus = m => BONUS[m] || 0;
  const valor = j => j.puntos + bonus(j.medal);
  const mejor = () => terminadas().reduce((a, j) => !a || valor(j) > valor(a) ? j : a, null);
  // El único puntaje que sale del juego es score: el final, con el bonus por medalla. Así está cargado en el CMS (Joaco, 29/12/2026).
  // La ficha del juego en el CMS exige score, points y moves: si falta uno, la App rechaza la partida entera (30/12/2026).
  // score y points llevan el mismo número, el puntaje final con el bonus: así hay un solo puntaje en toda la App.
  const contracts = j => ({ medal: j.medal, score: valor(j), points: valor(j), moves: j.movimientos });
  // Mejores puntajes (puntos sin bonus): del día y de siempre
  function records() {
    const raw = STATE.json(RKEY), r = {};
    const valid = row => row && DAILY_SAVE.count(row.puntos);
    r.dia = valid(raw?.dia) && raw.dia.fecha === fecha() ? raw.dia : {fecha:fecha(),puntos:0};
    r.siempre = valid(raw?.siempre) ? raw.siempre : {fecha:null,puntos:0};
    return r;
  }
  let note = '', lastResult = null;   // la tarjeta compara el intento con el mejor de hoy y el récord de puntos
  function record(pts) {
    const r = records();
    if (pts > r.dia.puntos) r.dia.puntos = pts;
    const nuevo = pts > r.siempre.puntos;
    if (nuevo) r.siempre = { fecha: fecha(), puntos: pts };
    note = nuevo ? '<p class="rec">¡Récord nuevo!</p>' : '';
    escribir(RKEY, JSON.stringify(r));
    return r;
  }
  let playId = 0;
  const loading = () => PROC.generationLoading(() => { playId++; PROC.cancelGeneration(); HOME.show(); });
  // La reserva no viaja a la App. Web Locks serializa la toma local. La caducidad
  // permite recuperar un cierre abrupto aunque no se haya recibido pagehide.
  function owns() {
    if (!cur || cur.day !== fecha() || lease(cur.day)?.owner !== owner) return false;
    const saved = load();
    if (saved.changeId !== cur.rev) return false;
    if (!cur.started) return !saved.enCurso && saved.jugadas.length === cur.k;
    return saved.enCurso?.k === cur.k && saved.enCurso.id === cur.id;
  }
  function displaced() {
    const day = cur?.day;
    if (cur && G?.mode === 'dia') { G.over = true; clearTimeout(G.endT); }
    cancelPending();
    S = load(); lastResult = null;
    if (day && day !== S.fecha) return HOME.show();
    if (!S.enCurso && mejor()) return verResultado();
    modal('<div class="sign"><h1>Partida en otra pestaña</h1></div><div class="body"><p>Seguí jugando ahí. Si cerrás esa pestaña, podés retomar la partida desde acá.</p><div class="btns"><button class="tag red" data-a="home">Inicio</button></div></div>');
  }
  function guard(g) {
    if (g?.mode !== 'dia' || !g.dailyAttempt) return true;
    if (!cur || g.dailyAttempt !== cur.id || g !== G) return false;
    if (owns()) return true;
    displaced(); return false;
  }
  setInterval(() => {
    if (!cur || document.hidden) return;
    if (!owns()) return displaced();
    reserve(cur.day);
    saveTime(true);
  },5000);
  addEventListener('pagehide',release);
  addEventListener('pageshow',() => {
    if (cur && !(cur.day === fecha() && reserve(cur.day) && owns())) displaced();
  });
  document.addEventListener('visibilitychange',() => {
    if (!document.hidden && cur && !owns()) displaced();
  });
  async function play() {
    if (loadingDay || cur) return;
    const id = ++playId;
    if (!left()) return mejor() ? verResultado() : HOME.show();
    const day = S.fecha, initial = S.changeId, k0 = S.jugadas.length;
    if (taken(day)) return displaced();
    let generated;
    // Generar antes de reservar permite cancelar sin descontar un intento.
    if (!S.enCurso && (adapt() || !S.L || S.L.fecha !== day)) {
      try {
        loading();
        generated = adapt() ? await PROC.makeDia(k0+1) : await PROC.makeFija(day);
        if (id !== playId) return;
      } catch (e) { if (id === playId) PROC.generationError(play,HOME.show); return; }
    }
    const claim = () => {
      if (id !== playId || day !== fecha() || !left() || S.changeId !== initial || S.jugadas.length !== k0 || !reserve(day)) return false;
      const e = S.enCurso;
      cur = { k:e ? e.k : k0, started:!!e, day, id:e?.id || token(), rev:S.changeId };
      return true;
    };
    let ok;
    if (typeof navigator !== 'undefined' && navigator.locks?.request) {
      try { ok = await navigator.locks.request(leaseKey(day),claim); }
      catch (error) { ok = claim(); }
    } else ok = claim();
    if (id !== playId) return;
    if (!ok) return day !== fecha() ? HOME.show() : displaced();
    const e = S.enCurso;
    if (e) {
      // Migrar intentos anteriores sin identificador y liquidar una sola vez la
      // acción que quedó entre la aceptación y el final de la animación.
      if (!e.id || e.pending) {
        e.id = cur.id; S.jugadas[e.k].id = e.id;
        if (e.pending) { e.snap = DAILY_SAVE.project(e.L,e.snap,e.pending); delete e.pending; }
        store();
      }
      startLevel(e.k+1,true,clone(e.L),'dia',true);
      const g0 = G;
      g0.dailyAttempt = cur.id;
      if (e.snap) {
        const snap = clone(e.snap);
        Object.assign(g0,{sh:snap.sh,used:snap.used,elapsedMs:snap.elapsedMs,score:snap.score,m:snap.m,g:snap.g || 0,pen:snap.pen || 0,
          hintOk:typeof snap.hintOk === 'boolean' ? snap.hintOk : !!snap.pen,undoOk:!!snap.undoOk,
          boardRevision:snap.boardRevision || 0,paidHint:snap.paidHint || null,hist:snap.hist || [],resumeReplay:true});
        if (snap.undos != null) g0.undos = snap.undos;
        if (e.hints != null) g0.hints = e.hints;
        if (typeof requestAnimationFrame === 'function') await new Promise(resolve => requestAnimationFrame(resolve));
        if (id !== playId || G !== g0 || !guard(g0)) return;
        g0.box = snap.box || []; g0.boxFly = 0; g0.resumeReplay = false;
        if (typeof CAJA !== 'undefined') CAJA.items();
        if (typeof render === 'function') render(true);
        if (typeof KE !== 'undefined' && typeof compact === 'function') {
          const state = compact();
          if (KE.solved(state) || CLOCK.expired(g0) || KE.stuck(state)) {
            if (typeof CIERRE !== 'undefined') CIERRE.cancelCuenta();
            if (typeof scheduleEnd === 'function') scheduleEnd();
          }
        }
      }
      if (typeof DIAG !== 'undefined') DIAG.begin(G);
      return;
    }
    if (generated && !adapt()) S.L = generated;
    const L = {...(generated || S.L),n:k0+1};
    startLevel(k0+1,false,L,'dia');
  }
  function begin() {
    if (!cur || cur.started) return;
    if (!owns()) { displaced(); return false; }
    cur.started = true;
    G.dailyAttempt = cur.id;
    S.jugadas.push({ id:cur.id,dificultad:G.L.D,estado:'jugando' });
    S.enCurso = { id:cur.id,k:cur.k,L:clone(G.L),snap:null,hints:G.hints };
    if (!store()) { cancelPending(); PROC.generationError(play,HOME.show); return false; }
    return true;
  }
  const started = () => !!cur?.started;
  function checkpoint(g) {
    CLOCK.sync(g);
    return {sh:g.sh.map(x => ({f:x.f.map(cloneIt),b:x.b.map(r => r.map(cloneIt)),k:x.k,belt:x.belt})),
      used:g.used,elapsedMs:g.elapsedMs,score:g.score,m:g.m,g:g.g,pen:g.pen || 0,hintOk:!!g.hintOk,undoOk:!!g.undoOk,
      boardRevision:g.boardRevision || 0,paidHint:clone(g.paidHint || null),hist:g.hist || [],undos:g.undos,box:clone(g.box || [])};
  }
  // La App y el respaldo local tienen cuota. Limitar sólo el historial
  // persistido mantiene Deshacer completo durante la sesión.
  const portable = snap => ({...snap,hist:snap.hist.slice(-12)});
  function beforeMove(g,mv) {
    if (!g.dailyAttempt) return true;
    if (!started() || !guard(g) || !S.enCurso) return false;
    // Si aún vuela una venta, la segunda jugada parte del resultado lógico
    // de la primera. Nunca se conserva un trío a medio vender en Deshacer.
    const previous = cur.projected || checkpoint(g);
    if (cur.projected) { CLOCK.sync(g); previous.elapsedMs = g.elapsedMs; }
    const projected = DAILY_SAVE.project(g.L,previous,mv);
    if (!projected) return false;
    S.enCurso = {...S.enCurso,L:clone(g.L),snap:portable(previous),pending:mv,hints:g.hints};
    if (!store()) return false;
    cur.projected = projected;
    return true;
  }
  function guardar() {
    if (!started() || G.mode !== 'dia' || G.over || G.resumeReplay || G.lock?.size || G.hintPending || !guard(G) || !S.enCurso) return;
    if (cur.projected) {
      G.hist = cur.projected.hist;
      cur.projected = null;
    }
    const snap = portable(checkpoint(G));
    if (!S.enCurso.pending && S.enCurso.hints === G.hints && JSON.stringify(S.enCurso.snap) === JSON.stringify(snap)) return;
    S.enCurso = {id:cur.id,k:cur.k,L:clone(G.L),snap,hints:G.hints};
    store();
  }
  const medalOf = (won, stars) => won && stars === 3 ? 'gold' : won && stars === 2 ? 'silver' : 'bronze';
  function done(won, stars, breakdown) {
    if (!started() || !guard(G) || !S.enCurso) return null;
    const previous = mejor(), previousBest = previous ? { ...previous } : null;
    const j = S.jugadas[cur.k], medal = medalOf(won, stars), oldRecord = records().siempre.puntos;
    Object.assign(j, { estado: won ? 'ganó' : 'perdió', puntos: G.score, estrellas: won ? stars : 0, movimientos: G.used, elapsedMs: G.elapsedMs, medal });
    // Se captura antes del clamp de puntos en flow. Una partida antigua sin desglose no se reconstruye por conjetura.
    if (breakdown && ['salesPoints', 'timeBonus', 'penalty'].every(key => Number.isFinite(breakdown[key]) && breakdown[key] >= 0))
      j.breakdown = { salesPoints: breakdown.salesPoints, timeBonus: breakdown.timeBonus, penalty: breakdown.penalty };
    delete S.enCurso;
    if (!store()) return null;
    release();
    if (adapt()) PROC.learnDia(won, stars, false);
    record(G.score);
    lastResult = { entry: j, fecha: S.fecha, previousBest, newRecord: G.score > oldRecord };
    cur = null;
    return medal;
  }
  // El resultado sale solo, una vez, cuando aparece el panel final (Joaco, 29/12/2026). Siempre va la mejor partida del día.
  let sent = null;
  function enviar() {
    const b = mejor(); if (!b) return;
    P12.resultado(contracts(b)); sent = S.fecha;
  }
  // "Ver estadísticas" sólo pide la pantalla de la App. Si en esta visita no salió el resultado (se cerró el juego
  // antes del panel final, o se reabrió una partida terminada), lo manda antes: si no, la App podría no tenerlo.
  // La App descarta los resultados que llegan en los primeros 5 segundos, así que ese reenvío espera hasta que los acepte.
  const APP_ACEPTA = 5500;
  let espera = 0;
  function stats() {
    if (!mejor() || espera) return;
    if (sent === S.fecha) return P12.verResultados();
    const falta = APP.enIframe && typeof performance !== 'undefined' ? APP_ACEPTA - performance.now() : 0;
    const mandar = () => { espera = 0; enviar(); P12.verResultados(); };
    if (falta > 0) espera = setTimeout(mandar, falta); else mandar();
  }
  // Al abrir no se reenvía nada: la App responde al resultado con su pantalla y taparía el inicio (y Aventura) a quien ya jugó hoy.
  const medalHTML = (m, hidden) => `<div class="medalbox${hidden ? '' : ' on'}" id="rMedal"${hidden ? ' style="visibility:hidden"' : ''}>${insignia(m)}<b>${METAL[m]}</b></div>`;
  const medalMeaning = j => j.medal === 'gold' ? 'Oro: ganaste con 3 estrellas.' : j.medal === 'silver' ? 'Plata: ganaste con 2 estrellas.' :
    j.estado === 'ganó' ? `Bronce: completaste la partida${j.estrellas === 1 ? ' con 1 estrella' : ''}.` : 'Bronce por jugar, aunque no hayas ganado.';
  function resultData(entry) {
    const latest = lastResult?.fecha === S.fecha ? lastResult : null, j = entry || latest?.entry || mejor();
    if (!j || !j.medal) return null;
    const r = records(), best = mejor(), previous = !entry && latest?.entry === j ? latest.previousBest : null;
    return { fecha: S.fecha, attempt: { ...contracts(j), points: j.puntos, won: j.estado === 'ganó', stars: j.estrellas ?? null, elapsedMs: j.elapsedMs ?? null,
        medalName: METAL[j.medal], medalBonus: BONUS[j.medal], meaning: medalMeaning(j), breakdown: j.breakdown ? { ...j.breakdown } : null },
      bestToday: best ? { ...contracts(best), points: best.puntos, medalName: METAL[best.medal] } : null,
      allTime: { ...r.siempre }, newRecord: !entry && !!latest?.newRecord,
      keptPrevious: !!previous && valor(previous) >= valor(j), improvedToday: !!previous && valor(j) > valor(previous) };
  }
  // Los mismos botones en la App y en el link directo (Lutte, 30/12/2026): "Ver estadísticas" y, para el Asociado,
  // "Jugar de nuevo". Al consultar un resultado ya jugado se suma "Volver", que lleva al inicio: sin ese botón no se podría entrar a Aventura.
  function endButtons(consulta = false) {
    const otra = P12.asociado && acceso() === 'ok';
    const otraAd = puedeOtraAd() ? `<button class="tag" data-a="otraad">${AD_ICO}Jugar de nuevo</button>` : '';
    return (consulta ? '<button class="tag" data-a="home">Volver</button>' : '') + (otra ? '<button class="tag" data-a="nextdia">Jugar de nuevo</button>' : otraAd) +
      '<button class="tag red" data-a="stats">Ver estadísticas</button>';
  }
  // la partida de hoy ya se jugó (no Asociado): se ve su resultado
  function verResultado() {
    S = load();
    const j = mejor() || S.jugadas[S.jugadas.length - 1]; if (!j) return;
    const nota = S.fecha === APP.hoy() ? '<p>Ya jugaste hoy. Mañana hay una partida nueva.</p>' : '';
    modal(IMPRENTA.resultado({ titulo: 'Tu resultado', dia: S.fecha, puntos: j.puntos, medalla: j.medal, btns: endButtons(true), extra: nota }));
  }
  // debug: vuelve a habilitar las partidas de hoy
  function cancelPending() {
    playId++;
    if (cur?.started && owns()) saveTime();
    release();
    if (cur && G?.dailyAttempt === cur.id) { clearTimeout(G.endT); G.over = true; }
    cur = null;
  }
  function reset() { cancelPending(); PROC.cancelGeneration?.(); S = { fecha: fecha(), jugadas: [] }; lastResult = null; store(); }
  function resetRecords() { STATE.remove(RKEY); }
  return { fecha, otraConAnuncio, play, begin, guard, beforeMove, saveStatus, onSaveStatus, get loading() { return loadingDay; }, homeStatus, started, done, guardar, enviar, stats, cargar, endButtons, left, acceso, reset, resetRecords, records, bonus, medalHTML, resultData, verResultado, adapt, cancelPending,
    jugadas: () => (S = load()).jugadas, get note() { return note; } };
})();

