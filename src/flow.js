async function win() {
  if (!G || G.resultHandled) return;
  if (G.dailyAttempt && !DIA.guard(G)) return;
  if(typeof document!=='undefined'&&document.hidden)return;
  if(typeof RESUME!=='undefined'&&!RESUME.guard(G))return;
  G.resultHandled = 'win';
  if (typeof RESUME !== 'undefined') RESUME.clear(G);
  G.over = true; G.won = true; const g0 = G;
  // La partida queda cerrada antes de las animaciones: recargar o salir al ganar no pierde una vida.
  const lifeNote = G.mode === 'av' ? VIDAS.ganar() : '';
  const left = CLOCK.left(G), stars = starsFor(), base = G.score;
  G.score = Math.max(0, G.score + left * 2 - (G.pen || 0)); hud();
  if (G.proc) PROC.done(true, stars);
  else if (G.mode === 'dia') {
    G.medal = DIA.done(true, stars, { salesPoints: base, timeBonus: left * 2, penalty: G.pen || 0 });
    if (G.dailyAttempt && !G.medal) return;
  }
  else {
    const prev = P.best[G.n];
    if (!prev || prev.stars < stars || prev.score < G.score) P.best[G.n] = { stars: Math.max(stars, prev ? prev.stars : 0), score: Math.max(G.score, prev ? prev.score : 0) };
    P.open = Math.max(P.open, Math.min(LEVELS.length, G.n + 1)); save();
  }
  PERFIL.nivel(true, stars);
  const present = beginPresentation();
  const zero = G.mode === 'av' && stars === 0;
  if (typeof A11Y !== 'undefined' && A11Y) A11Y.say(zero ? 'Nivel ganado.' : `Nivel ganado. ${stars} ${stars === 1 ? 'estrella' : 'estrellas'}.`);
  await ARTE.ganar();   // Cierre breve: el resultado llega completo, sin una segunda espera.
  if (!present.active()) return;
  LOG('gana', { usados: G.used, estrellas: stars, puntos: G.score });
  const last = G.proc ? G.n >= PROC.MAX : (G.n === LEVELS.length || (TEST && G.n >= TEST.to));
  const tope = G.proc && !avLibre(G.n + 1);   // terminó el último nivel para todos: el que sigue es de Asociados
  const journeyResult = G.proc && PROC.resultJourney ? PROC.resultJourney(G.n) : null;
  if (!await present.readyForResult()) return;
  modal(resultCard(journeyResult?.completedCampaign && G.n === PROC.MAX ? '¡Recorrido completo!' : '¡Góndola vacía!', left, base,
    lifeNote + (tope ? '<p>Terminaste los 10 niveles gratuitos de Aventura. Para jugar desde el nivel 11, asociate a Página/12.</p>' : G.proc ? (journeyResult?.reward || '') + ofertaTres(stars) : ''),
    G.mode === 'dia' ? DIA.endButtons()
    : tope ? '<button class="tag" data-a="map">Niveles</button><button class="tag red" data-a="asociate">Asociate</button>'
    : `${G.proc && !last ? '<button class="tag" data-a="map">Niveles</button>' : ''}${last ? (TEST ? '<button class="tag red" data-a="fin">Terminar</button>' : '<button class="tag red" data-a="map">Niveles</button>') : '<button class="tag red" data-a="next">Siguiente nivel</button>'}`, true, stars));
  const card = $('#modal .card');
  if (last && journeyResult?.html) card.querySelector('.body')?.insertAdjacentHTML('afterbegin', journeyResult.html);
  if (G.mode === 'dia') DIA.enviar();
  // Los valores guardados ya son definitivos. El acento visual no demora su lectura ni los botones.
  if (!present.skipped) {
    FX.win();
    if (G.mode === 'dia') FX.medal($('#rMedal'), G.medal);
    else if (stars > 0) FX.star($('#rStars')?.children[stars - 1], stars - 1, stars);
  }
  present.dispose();
}
function beginPresentation() {
  const g0 = G;
  let release, unsubscribe = null;
  const skipped = new Promise(resolve => { release = resolve; });
  const token = {
    disposed: false,
    skipped: typeof MOTION !== 'undefined' && MOTION.reduced(),
    active: () => G === g0 && !token.disposed && (typeof document === 'undefined' || !$('#game').classList.contains('off')),
    async readyForResult() {
      // Configuración y reglas conservan su diálogo hasta que la persona lo cierre.
      while (token.active() && typeof document !== 'undefined' && !$('#modal').classList.contains('off')) await wait(80);
      return token.active();
    },
    pause: ms => token.skipped ? Promise.resolve() : Promise.race([wait(ms), skipped]),
    skip() {
      if (!token.active() || token.skipped) return;
      token.skipped = true;
      if (ARTE.skip) ARTE.skip(g0);
      release();
    },
    dispose() { token.disposed = true; release(); if (unsubscribe) { unsubscribe(); unsubscribe = null; } },
    cancel() { if (G === g0 && ARTE.skip) ARTE.skip(g0); token.dispose(); }
  };
  if (typeof MOTION !== 'undefined' && MOTION.subscribe) unsubscribe = MOTION.subscribe(reduced => { if (reduced) token.skip(); });
  g0.presentation = token; return token;
}
// Una única prórroga opcional en las ediciones que usan anuncios.
function lose(why) {
  if (why === 'time' && G.mode === 'av' && !G.cont && ADS && !DBG.mapa) return ofrecerMas();
  perderNivel(why);
}
function ofrecerMas() {
  G.over = true; hud();
  LOG('tiempo_agotado_oferta');
  const aso = P12.asociado, g0 = G;
  const reward = '+' + AYUDA.EXTRA_SECONDS + ' segundos';
  modal('<div class="sign"><h1>Se terminó el tiempo</h1><div class="sub">Nivel ' + G.n + '</div></div><div class="body">' +
    '<p>Si terminás, perdés 1 vida.</p><div class="btns"><button class="tag" id="masNo">Terminar</button>' +
    '<button class="tag red" id="masSi">' + (aso ? '' : AD_ICO) + reward + '</button></div></div>');
  $('#masNo').onclick = () => { $('#modal').classList.add('off'); G.cont = true; perderNivel('time'); };
  $('#masSi').onclick = () => {
    $('#modal').classList.add('off');
    AD.ver(reward).then(ok => {
      if (G !== g0) return;
      G.cont = true;
      if (!ok) return perderNivel('time');
      const L = G.L;
      G.L = { ...L, seconds: L.seconds + AYUDA.EXTRA_SECONDS, baseSeconds: L.baseSeconds || L.seconds };
      G.over = false; LOG('mas_tiempo', { mas: AYUDA.EXTRA_SECONDS, anuncio: !aso });
      CLOCK.sync(G); hud(); RESUME.capture(G); bumpEl($('#hTimeBox'));
    });
  };
}
async function perderNivel(why) {
  if (!G || G.resultHandled) return;
  if (G.dailyAttempt && !DIA.guard(G)) return;
  if(typeof document!=='undefined'&&document.hidden)return;
  if(typeof RESUME!=='undefined'&&!RESUME.guard(G))return;
  if (typeof RESUME !== 'undefined') RESUME.clear(G);
  G.resultHandled = why;
  const quedan = compact().sh.reduce((a, x) => a + x.f.filter(Boolean).length + x.b.reduce((c, r) => c + r.filter(Boolean).length, 0), 0);
  LOG('pierde', { motivo: why, usados: G.used, quedan });
  G.over = true;
  const dailyBreakdown = G.mode === 'dia' ? { salesPoints: G.score, timeBonus: 0, penalty: G.pen || 0 } : null;
  if (G.mode === 'dia') G.score = Math.max(0, G.score - (G.pen || 0));
  const retrySeconds = G.proc ? PROC.done(false) : 0;
  if (G.mode === 'dia') {
    G.medal = DIA.done(false, 0, dailyBreakdown);
    if (G.dailyAttempt && !G.medal) return;
  }
  PERFIL.nivel(false);
  const nota = G.mode === 'av' ? VIDAS.perder() : '';
  const outcome = why === 'stuck' ? '<p>Ningún producto se puede mover. Dejá lugar libre en algún estante.</p>' : '';
  hud();
  // sin vidas no se ofrece Reiniciar (sería un botón que no puede hacer lo que dice): el aviso ya dice cuándo vuelve una vida
  const reintento = G.mode !== 'av' || VIDAS.n > 0;
  const present = beginPresentation();
  await present.pause(Math.min(80, FX.lose(why)));   // Una respuesta breve antes del cierre automático.
  if (!present.active()) return;
  await CIERRE.bajar(why);   // arte nuevo: baja la persiana con el cartel "Cerrado"
  if (!present.active()) return;
  if (!await present.readyForResult()) return;
  present.dispose();
  modal(resultCard(why === 'time' ? 'Se terminó el tiempo' : why === 'quit' ? 'Partida terminada' : 'Sin lugar libre', CLOCK.left(G), G.score,
    outcome + nota + (retrySeconds ? '<p>Tenés ' + retrySeconds + ' segundos extra al reintentar.</p>' : ''),
    G.mode === 'dia' ? DIA.endButtons()
    : TEST ? '<button class="tag" data-a="saltar">Saltar</button><button class="tag red" data-a="retry">Reiniciar</button>'
    : reintento ? '<button class="tag" data-a="map">Niveles</button><button class="tag red" data-a="retry">Reiniciar</button>'
    : '<button class="tag red" data-a="map">Niveles</button>'));
  if (G.mode === 'dia') DIA.enviar();
}
// Versión vidas: en Aventura, dejar un nivel empezado (Reiniciar, Volver o Cómo jugar) cuenta igual que perder.
// El nivel cuenta como empezado desde que corre el reloj. Salir durante la cuenta regresiva no cuesta nada.
function abandona() {
  if (!G || G.mode !== 'av' || G.over || G.resultHandled || !CLOCK.started(G)) return;
  if (typeof RESUME !== 'undefined') { if(!RESUME.guard(G))return; RESUME.clear(G); }
  G.resultHandled = 'quit';
  G.over = true; LOG('abandona', { usados: G.used });
  PERFIL.nivel(false); VIDAS.perder(); PROC.done(false);
}
function confirmUndo() {
  const av = G.mode === 'av';
  modal(`<div class="sign"><h1>¿Deshacer?</h1><div class="sub">${av ? 'Nivel ' + G.n : 'Partida del día'}</div></div><div class="body">
    <p>Volvés a la posición anterior. El reloj conserva el tiempo que te queda.</p>
    <div class="btns"><button class="tag" data-a="close">Cancelar</button><button class="tag red" data-a="undook">Deshacer</button></div></div>`);
}
function confirmHint() {
  const av = G.mode === 'av';
  modal(`<div class="sign"><h1>¿Usar una pista?</h1>${av ? `<div class="sub">Nivel ${G.n}</div>` : ''}</div><div class="body">
    <p>${av ? 'Te mostramos una jugada posible. La pista no descuenta segundos.' : 'La pista cuesta 100 puntos.'}</p>
    <div class="btns"><button class="tag" data-a="close">Cancelar</button><button class="tag red" data-a="pistaok">Usar pista</button></div></div>`);
}
function confirmRetry() {
  const av = G.mode === 'av';
  modal(`<div class="sign"><h1>¿Reiniciar el nivel?</h1><div class="sub">Nivel ${G.n}</div></div><div class="body">
    ${av ? (DBG.mapa ? '<p>Vas a volver al tablero inicial con el tiempo base.</p>' : '<p>Si reiniciás, perdés 1 vida. El nivel empieza de nuevo con el tiempo completo.</p>') : ''}
    <div class="btns"><button class="tag" data-a="close">Cancelar</button><button class="tag red" data-a="${av ? 'restart' : 'retry'}">Reiniciar</button></div></div>`);
}
// Aventura, en pleno nivel. Versión vidas: reiniciar cuesta 1 vida y el nivel arranca de cero
// (antes la góndola volvía al principio gratis: servía para zafar de una mala posición o de "Sin lugar libre").
function restartKeep() {
  if (!G) return;
  if (G.mode === 'av' && !G.over && CLOCK.started(G)) abandona();
  return retryLevel();
}
// Un reinicio conserva la modalidad y el nivel real, incluso al rejugar fuera del nivel actual.
function retryLevel() {
  if (!G) return;
  const { n, L, mode } = G;
  if (mode === 'av') {
    if (!VIDAS.hay()) return VIDAS.sinVidas();
    if (n === PROC.S.n) return PROC.play(true);   // respeta los segundos concedidos tras perder
  }
  return startLevel(n, true, L, mode);
}
function saveMessage({ status, local, reason }) {
  if (status === 'confirmed') return '';
  if (local !== 'local') return 'El avance dura hasta cerrar el juego.';
  if (status === 'rejected' || (status === 'pending' && reason)) return 'No se pudo sincronizar el avance con tu cuenta.';
  return '';
}
function modal(html) {
  if (G && (G.hintPending || G.hintShown)) clearHint();
  const m = $('#modal'); m.innerHTML = `<div class="card" role="dialog" aria-modal="true">${html}</div>`; m.classList.remove('off');
  modal.stopWatching?.();
  const line = m.querySelector('#rRow');
  const daily = G?.mode === 'dia';
  if (line && (daily || G?.mode === 'av')) {
    const source = daily ? DIA : PROC, status = document.createElement('p');
    status.setAttribute('aria-live','polite');
    line.after(status);
    const refresh = () => {
      if (!status.isConnected) return modal.stopWatching?.();
      const message = !daily && typeof DBG !== 'undefined' && DBG.mapa
        ? 'Nivel de prueba. El resultado no se guarda.' : saveMessage(source.saveStatus());
      status.hidden = !message;
      if (status.textContent !== message) status.textContent = message;
    };
    modal.stopWatching = source.onSaveStatus(refresh);
    refresh();
  }
  if (html.includes('class="oferta"')) SND.play('asociate', { delay: .5 });
  m.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
    const a = b.dataset.a;
    if (a === 'stats') return DIA.stats();             // la tarjeta queda abierta: la App muestra sus estadísticas
    if (m.querySelector('.oferta') && a !== 'asociate') PERFIL.cerro();   // perfil: vio la invitación y siguió de largo
    m.classList.add('off');
    LOG('boton', { a });
    if (a === 'otraad') return DIA.otraConAnuncio();
    if (a === 'close') return;
    if (a === 'asociate') { asociate(); if (G && G.proc && G.over && !$('#game').classList.contains('off')) PROC.map(); return; }
    if (a === 'fin') return TEST && testEnd();
    if (a === 'saltar') { LOG('saltar'); return G.n >= TEST.to ? testEnd() : startLevel(G.n + 1); }
    if (a === 'home') return HOME.show();
    if (a === 'nextdia') return DIA.play();
    if (a === 'restart') return restartKeep();
    if (a === 'undook') { if (G) { G.undoOk = true; undo(); } return; }
    if (a === 'pistaok') { if (G) { G.hintOk = true; $('#btnHint').onclick(); } return; }
    if (G && G.proc) {
      // en el modo procedural, el nivel actual siempre sale del modelo (puede tener más tiempo tras perder)
      if ((a === 'next' || a === 'retry') && !VIDAS.hay()) return VIDAS.sinVidas();
      if (a === 'next') { if (DBG.mapa || (DBG.todos && G.n !== PROC.S.n) || !avLibre(PROC.S.n)) PROC.replay(G.n + 1); else PROC.play(); } else if (a === 'retry') retryLevel(); else PROC.map();
      return;
    }
    if (a === 'next') startLevel(G.n + 1); else if (a === 'retry') retryLevel(); else { buildMap(); show('#map'); }
  });
}

/* ---------- deshacer ---------- */
const cloneIt = it => it ? { id: it.id, t: it.t, w: it.w } : null;
function snap() {
  return { sh: G.sh.map(x => ({ f: x.f.map(cloneIt), b: x.b.map(r => r.map(cloneIt)), k: x.k, belt: x.belt })), used: G.used, score: G.score, m: G.m, g: G.g, box: G.box ? G.box.length : 0 };
}
function undo() {
  if(G?.resumeReplay)return;
  if (G?.dailyAttempt && !DIA.guard(G)) return;
  if (G && typeof RESUME !== 'undefined' && !RESUME.guard(G)) return;
  if (!G || G.over || G.cuenta || G.finishing || CLOCK.expired(G) || G.lock.size || !G.hist.length || AD.on) return;
  if (limitado() && G.undos <= 0 && !ADS) return;
  if ((G.mode === 'av' || G.mode === 'dia') && !G.undoOk) return confirmUndo();   // una vez por partida
  if (ADS && limitado() && G.undos <= 0) {
    const g0 = G;
    return AD.ver(`+${AYUDA.DESHACER_AD} Deshacer`).then(ok => { if (!ok || G !== g0) return; G.undos += AYUDA.DESHACER_AD; LOG('premio_anuncio', { premio: 'deshacer' }); hud(); undo(); });
  }
  if (limitado()) G.undos--;
  LOG('deshacer', { usados: G.used });
  const s = G.hist.pop();
  clearTimeout(G.endT); clearHint(); clearSel();
  Object.assign(G, { sh: s.sh, score: s.score, m: s.m, g: s.g || 0 });
  G.boardRevision = (G.boardRevision || 0) + 1;
  G.paidHint = null;
  if (G.box) { G.box.length = Math.min(G.box.length, s.box || 0); CAJA.items(); }   // lo vendido que se deshace sale de la caja
  SND.play('deshacer');
  const antes = FX.undoBefore();
  document.querySelectorAll('#board .it, #board .pt, #board .float').forEach(e => e.remove()); els.clear();
  render(true); FX.undoAfter(antes);
  if (G.mode === 'dia') DIA.guardar();
  if (typeof RESUME !== 'undefined') RESUME.capture(G);
}

/* ---------- pista y tutorial ---------- */
let hintTimer = null;
let hintRequest = 0;
let hintObservation = null;
// Ayuda didáctica gratuita de la introducción y del tutorial original.
// Las pistas del botón pasan por HINTS.prepare y requieren una ruta completa.
function findHint(s = compact()) {
  // 1) completar un trío directo
  for (let b = 0; b < s.sh.length; b++) {
    if (s.sh[b].k > s.m) continue;
    const f = s.sh[b].f; if (!f.includes(null)) continue;
    const c = {}; f.forEach(t => t && t !== KE.BOX && (c[t] = (c[t] || 0) + 1));
    for (const t in c) if (c[t] === 2) for (let a = 0; a < s.sh.length; a++) {
      if (t === KE.WILD || a === b || s.sh[a].k > s.m) continue; const sa = s.sh[a].f.indexOf(t); if (sa >= 0) return [a, sa, b, f.indexOf(null)];
    }
  }
  // 2) el solucionador
  const sol = KE.solveP(s, 40) || KE.solve(s, 40);
  return sol && sol.length ? sol[0] : null;
}
function requestMoveHint() {
  clearSel();
  clearHint();
  const owner = G, state = compact(), key = JSON.stringify(state), request = ++hintRequest;
  const revision = G.boardRevision || 0, used = G.used, mode = G.mode;
  // Cota de trabajo del buscador, independiente del tiempo y de las jugadas realizadas.
  const budget = Math.max(64, KE.itemsLeft(state) * 3);
  const belt = typeof DIAG !== 'undefined' ? DIAG.beltMode?.(owner) : undefined;
  const observe = (reason, move = null) => {
    if (typeof DIAG !== 'undefined') DIAG.hint?.(owner, { budget, repeat: false, reason, move, belt });
  };
  hintObservation = observe;
  const active = () => G === owner && request === hintRequest;
  const current = () => active() && !G.over && !G.cuenta && !G.resumeReplay && !G.lock.size &&
    !document.hidden && !AD.on && !$('#game').classList.contains('off') && $('#modal').classList.contains('off') &&
    G.used === used && G.mode === mode && (G.boardRevision || 0) === revision &&
    G.hints > 0 && key === JSON.stringify(compact());
  G.hintPending = true; CLOCK.sync(G);
  hud();
  const finish = (mv, reason) => {
    if (!active()) return;
    if (!current() || (owner.dailyAttempt && !DIA.guard(owner)) || (typeof RESUME !== 'undefined' && !RESUME.guard(owner))) {
      if (active()) { hintObservation = null; observe('stale'); clearHint(); }
      return;
    }
    // showMove también limpia las marcas anteriores. A partir de aquí el pedido
    // se registra por su resultado y no como si esa limpieza lo hubiera cancelado.
    hintObservation = null;
    G.hintPending = false;
    if (!mv || showMove(mv, 'drag', owner) === false) {
      observe(mv ? 'presentation' : reason || 'no-route', mv);
      clearHint();
      floatText(0, 'No encontré una pista', true);
      hud();
      return;
    }
    G.hintShown = true;
    G.hintHold = !!(G.sh[mv[0]]?.belt || G.sh[mv[2]]?.belt);
    observe('shown', mv);
    hintTimer = setTimeout(clearHint, 6000);
    LOG('pista', { mv });
    G.hints--; SND.play('pista');
    CLOCK.sync(G);
    if (mode === 'dia') { G.pen = (G.pen || 0) + 100; floatText(mv[2], '−100'); }
    G.paidHint = { mv: mv.slice(), key, revision };
    if (mode === 'dia') DIA.guardar();
    if (typeof RESUME !== 'undefined') RESUME.capture(G);
    hud();
  };
  const start = () => {
    if (current()) HINTS.prepare(state, budget, null, current, finish);
    else if (active()) { hintObservation = null; observe('stale'); clearHint(); }
  };
  hintTimer = setTimeout(start, 30);
}
function clearHint() {
  hintRequest++;
  const observation = hintObservation; hintObservation = null; observation?.('cancelled');
  HINTS.cancel();
  const pending = G && G.hintPending;
  if (G) G.hintPending = G.hintShown = G.hintHold = false;
  if (pending) { CLOCK.sync(G); ayudasHud(); }
  clearTimeout(hintTimer);
  document.querySelectorAll('.it.hint').forEach(e => e.classList.remove('hint'));
  document.querySelectorAll('.shelf.hintdest').forEach(e => e.classList.remove('hintdest'));
  document.querySelectorAll('.hand').forEach(e => e.remove());
  if (typeof syncBeltFrame === 'function') syncBeltFrame();
}
// how: 'drag' (la mano arrastra), 'tap' (toca el producto y después el estante) o 'dest' (solo toca el estante)
function showMove(mv, how = 'drag', expectedGame = G) {
  if (!G || G !== expectedGame || G.over || G.cuenta || G.lock.size || !Array.isArray(mv)) return false;
  const [a, sa, b, sb] = mv;
  if (![a,sa,b,sb].every(Number.isSafeInteger) || a < 0 || b < 0 || a === b || sa < 0 || sa > 2 || sb < 0 || sb > 2) return false;
  const source = G.sh[a], target = G.sh[b], it = source?.f[sa], el = it && els.get(it.id), dest = G.shelfEls[b];
  if (!source || !target || !it || it.t === KE.BOX || it.t === KE.WILD || target.f[sb] !== null || source.k > G.m || target.k > G.m ||
    !el?.classList || !dest?.classList || el.it !== it || el.layer !== 0) return false;
  clearHint();
  el.classList.add('hint'); dest.classList.add('hintdest');
  if (MOTION.reduced() || source.belt || target.belt) return true;
  const from = slotXY(mv[0], mv[1], 0), to = slotXY(mv[2], mv[3], 0), g = G.geo;
  const hand = document.createElement('div'); hand.className = 'hand';
  // Apuntar con la yema del índice. La mano completa debe entrar hasta
  // en el último hueco de la fila inferior, también durante el toque.
  const board = $('#board'), lado = Math.min(64, Math.max(22, g.iw * 1.03));
  Object.assign(hand.style, { left:'0', top:'0', width:lado+'px', height:lado+'px', transformOrigin:'44% 7%' });
  hand.innerHTML = '<img src="skin/img/carton/mano.webp" alt="" draggable="false" style="display:block;width:100%;height:100%">';
  board.appendChild(hand);
  const apunta = p => ({
    x: Math.max(0, Math.min(board.clientWidth - lado, p.x + g.vw * .5 - lado * .44)),
    y: Math.max(0, Math.min(board.clientHeight - lado, p.y + g.ih * .45 - lado * .07))
  });
  const A = apunta(from), B = apunta(to);
  const at = (P, s, o, offset) => ({ transform: `translate(${P.x}px,${P.y}px) scale(${s})`, opacity: o, offset });
  // un toque: la mano aparece, aprieta y se va, sin viajar por la pantalla
  const tap = P => [at(P, 1, 0), at(P, 1, 1), at(P, .75, 1), at(P, 1, 1), at(P, 1, 0)];
  if (how === 'dest') { hand.animate(tap(B).map((k, j) => ({ ...k, offset: j / 4 })), { duration: 1100, iterations: Infinity, easing: 'ease-in-out' }); return true; }
  if (how === 'tap') { hand.animate([...tap(A), ...tap(B)].map((k, j) => ({ ...k, offset: j / 9 })), { duration: 2200, iterations: Infinity, easing: 'ease-in-out' }); return true; }
  hand.animate([{ transform: `translate(${A.x}px,${A.y}px)`, opacity: 0 }, { transform: `translate(${A.x}px,${A.y}px) scale(.9)`, opacity: 1, offset: .2 },
                { transform: `translate(${B.x}px,${B.y}px) scale(.9)`, opacity: 1, offset: .75 }, { transform: `translate(${B.x}px,${B.y}px)`, opacity: 0 }],
               { duration: 1600, iterations: Infinity, easing: 'ease-in-out' });
  return true;
}
$('#btnHint').onclick = function pista() {
  if(G?.resumeReplay)return;
  if (G && typeof RESUME !== 'undefined' && !RESUME.guard(G)) return;
  if (!G || G.cuenta || G.lock.size || G.over || G.hintPending || G.hintShown || AD.on || $('#game').classList.contains('off') || !$('#modal').classList.contains('off')) return;
  if (ADS && limitado() && G.hints <= 0 && G.hintAds < AYUDA.PISTAS_AD_MAX) {
    const g0 = G;
    return AD.ver(`+${AYUDA.PISTAS_AD} Pista`).then(ok => { if (!ok || G !== g0) return; G.hintAds++; G.hints += AYUDA.PISTAS_AD; LOG('premio_anuncio', { premio: 'pista' }); hud(); pista(); });
  }
  if (G.hints <= 0) return SND.play('sin-ayuda');
  if (G.finishing || CLOCK.expired(G)) return;
  if ((G.mode === 'av' || G.mode === 'dia') && !G.hintOk) return confirmHint();   // la primera vez de cada nivel dice cuánto cuesta
  requestMoveHint();
};
let tipEl = null, tipNoticeTimer = 0;
function dismissHint() { if (G && (G.hintPending || G.hintShown)) clearHint(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) dismissHint(); });
window.addEventListener('pagehide', dismissHint);
window.addEventListener('resize', dismissHint);
document.addEventListener('keydown', e => { if (e.key === 'Escape') dismissHint(); });
function showTip() {
  hideTip();
  tipEl = document.createElement('div'); tipEl.className = 'tag bubble';
  // Partida del día con varios obstáculos: cada uno en su propio cartel, uno abajo del otro (Joaco, 28/12/2026)
  if (G.mode === 'dia' && G.L.mechs?.length > 1) tipEl.classList.add('varios');
  const copy = document.createElement('span'); copy.className = 'rule-copy';
  // cada oración en su propio span: en el celular va una por renglón, como en el ejemplo aprobado del frente 2
  String(G.tip).split(/(?<=[.!?])\s+/).forEach((o, i) => { if (i) copy.append(' '); const f = document.createElement('span'); f.className = 'fr'; f.textContent = o; copy.append(f); });
  tipEl.append(copy); $('#game>.tips').appendChild(tipEl);
}
function hideTip() { G?.dismissTouch?.(); clearTimeout(tipNoticeTimer); if (tipEl) { tipEl.remove(); tipEl = null; } }
// La barra comunica tiempo y premios; las reglas se consultan en Configuración.
// El consejo y el tutorial viven en .tips, una franja propia fuera del tablero.
// Su altura la distribuye el layout; G.tipH queda en cero para no descontarla dos veces.
const LAND = matchMedia('(orientation: landscape) and (min-width:480px)');
// Escala fija con base 1920×1080: en pantallas más grandes (2K, 4K) todo se agranda en la misma proporción.
// Las coordenadas del puntero y de getBoundingClientRect vienen agrandadas: se dividen por Z.
let Z = 1;
function zoomUI() {
  const z = Math.max(1, Math.min(innerWidth / 1920, innerHeight / 1080));
  document.documentElement.style.setProperty('--cz', String(+Math.max(1, Math.min(2.4, innerHeight / 500 / z)).toFixed(2)));
  if (Math.abs(z - Z) < .001 && document.documentElement.style.zoom) return;
  Z = z; document.documentElement.style.zoom = z === 1 ? '' : String(z);
  document.documentElement.style.setProperty('--z', String(z));
}
zoomUI();
addEventListener('resize', zoomUI);
function placeTips() {
  if (!G) return;
  const side = $('#game>.tips');
  const els = [...document.querySelectorAll('#game .bubble, #game .tutbox')];
  els.forEach(e => { e.classList.add('side'); side.appendChild(e); });
  G.tipH = 0;   // .tips ocupa su propio espacio; nunca se dibuja sobre los productos.
}
ACCESS.subscribe((next, previous) => {
  if (next.textLarge === previous.textLarge || !G || !G.geo) return;
  const g0 = G;
  requestAnimationFrame(() => { if (G === g0) { placeTips(); layout(); render(true); CAJA.place(); } });
});
MOTION.subscribe(reduced => {
  if (!reduced) return;
  document.querySelectorAll('.hand').forEach(e => e.remove());
  document.querySelectorAll('#board .it img, #board .float, #game .stat .v').forEach(e => e.getAnimations().forEach(a => { try { a.finish(); } catch (err) {} }));
});

$('#btnRetry').onclick = () => {
  LOG('reiniciar_toque'); if (!G || G.resumeReplay || G.cuenta || G.lock.size || G.over) return;
  if (CLOCK.started(G)) confirmRetry();
  else retryLevel();
};
$('#btnUndo').onclick = undo;
$('#btnMap').onclick = () => {
  // Versión vidas: salir de un nivel de Aventura empezado cuenta como perder (si no, salir sería la forma de no perder nunca vidas)
  if (G && G.mode === 'av' && !G.over && CLOCK.started(G)) {
    modal(`<div class="sign"><h1>¿Salir del nivel?</h1><div class="sub">Nivel ${G.n}</div></div><div class="body">
      <p>${DBG.mapa ? 'Termina la prueba de este nivel. Tu progreso queda intacto.' : 'Si salís ahora, perdés 1 vida.'}</p>
      <div class="btns"><button class="tag" data-a="close">Seguir jugando</button><button class="tag red" id="salirOk">Salir</button></div></div>`);
    $('#salirOk').onclick = () => { $('#modal').classList.add('off'); abandona(); goMap(); };
    return;
  }
  // en la Partida del día no hay "Terminar": la góndola queda guardada y al volver sigue donde quedó
  goMap();
};
document.querySelectorAll('.cfg').forEach(b => b.onclick = () => CFG.open());
// Configuración (tuerca) es igual en todos lados: sonido y Cómo jugar. Borrar progreso y Debug son solo de la prueba.
// Hasta el 11/12 dentro de Página/12 era un "?" que abría Cómo jugar directo; cambió para poder llegar al sonido.
// sonido de los botones: los que tienen sonido propio (niveles, Deshacer, Pista, Configuración) se saltean
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled || b.closest('#dbg')) return;
  if (b.matches('#btnHint,#btnUndo,.lvl,.cfg,#tutNext') || b.dataset.a === 'undook') return;
  const atras = b.matches('#btnMap,#btnHome,#svVolver,#tutSkip,#adX') || ['close', 'map', 'home'].includes(b.dataset.a) || /^(Cancelar|Cerrar|Volver|Seguir jugando)$/.test(b.textContent.trim());
  SND.play(atras ? 'boton-atras' : 'boton');
}, true);
// rotativa: zumbido de fondo mientras se juega un nivel con cinta
// La rotativa no hace ruido de fondo: gira todo el nivel y el sonido cansaría.
// Resguardo: si algo la dejó en pausa sin avisar al terminar, vuelve a girar.
setInterval(() => { if (G?.nb) syncBeltFrame(); }, 400);
window.addEventListener('resize', () => { if (G && !$('#game').classList.contains('off')) { placeTips(); layout(); render(true); CAJA.place(); } });

// El HUD puede mostrar vidas o cambiar de alto después del primer render.
// Medir sólo el tablero corrige esa redistribución sin observar sus productos ni los textos del HUD.
const BOARD_RESIZE = (() => {
  const board = $('#board');
  if (!board || typeof ResizeObserver === 'undefined') return null;
  let frame = 0, pendingOwner = null, lastOwner = null, width = -1, height = -1;
  const visible = () => G && G.geo && !document.hidden && !$('#game').classList.contains('off') && board.clientWidth > 0 && board.clientHeight > 0;
  const observer = new ResizeObserver(() => {
    if (!visible()) return;
    pendingOwner = G;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const owner = pendingOwner; pendingOwner = null;
      if (G !== owner || !visible()) return;
      const nextWidth = board.clientWidth, nextHeight = board.clientHeight;
      if (lastOwner === owner && width === nextWidth && height === nextHeight) return;
      lastOwner = owner; width = nextWidth; height = nextHeight;
      layout(); render(true); CAJA.place();
    });
  });
  observer.observe(board);
  return observer;
})();

/* ---------- modo prueba: mouse, envío y pantallas ---------- */
if (TEST) {
  TEST.sid = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const flush = () => {
    if (typeof DEBUG_SCOPE !== 'undefined' && DEBUG_SCOPE.active) return;
    if (!LOGQ.length) return;
    const batch = LOGQ.splice(0);
    fetch('log?s=' + TEST.sid, { method: 'POST', body: JSON.stringify(batch), keepalive: true })
      .then(r => { TEST.ok = r.ok; }).catch(() => { TEST.ok = false; });
  };
  TEST.flush = flush;
  setInterval(flush, 2000);
  addEventListener('pagehide', flush);
  // qué hay debajo del mouse: estante.lugar:producto, ^ = parte de arriba (donde se ve lo de atrás)
  const hoverCode = (cx, cy) => {
    if (!$('#modal').classList.contains('off')) { const b = document.elementFromPoint(cx, cy); const btn = b && b.closest('button'); return 'modal' + (btn ? ':' + btn.textContent.trim() : ''); }
    if (!G || $('#game').classList.contains('off')) return 'mapa';
    const br = $('#board').getBoundingClientRect(), x = (cx - br.left) / Z, y = (cy - br.top) / Z;
    if (x < 0 || y < 0 || x > br.width / Z || y > br.height / Z) { const b = document.elementFromPoint(cx, cy); const btn = b && b.closest('button,.stat'); return btn ? (btn.id || btn.textContent.trim().replace(/\s+/g, ' ')) : 'afuera'; }
    if (!G.geo) return 'tablero';
    const i = shelfAt(x, y); if (i < 0) return 'tablero';
    const r = shelfRect(i), s = Math.floor((x - r.x - G.geo.pad) / G.geo.iw);
    let c = 'e' + i;
    if (s >= 0 && s < 3) { const it = G.sh[i].f[s]; c += '.' + s + ':' + (it ? (it.w ? '?' : it.t) : '_'); if (y < slotXY(i, s, 0).y + G.geo.ih * .15) c += '^'; }
    return c;
  };
  let lastM = 0, lx = -9, ly = -9;
  const appXY = e => { const r = $('#app').getBoundingClientRect(); return { x: Math.round(e.clientX - r.left), y: Math.round(e.clientY - r.top) }; };
  document.addEventListener('pointermove', e => {
    const now = performance.now(); if (now - lastM < 50 || Math.abs(e.clientX - lx) + Math.abs(e.clientY - ly) < 3) return;
    lastM = now; lx = e.clientX; ly = e.clientY; LOG('m', Object.assign(appXY(e), { c: hoverCode(e.clientX, e.clientY) }));
  }, true);
  document.addEventListener('pointerdown', e => LOG('clic', Object.assign(appXY(e), { c: hoverCode(e.clientX, e.clientY) })), true);
  const screenInfo = () => { const r = $('#app').getBoundingClientRect(); LOG('pantalla', { w: innerWidth, h: innerHeight, appW: Math.round(r.width), appH: Math.round(r.height) }); };
  addEventListener('resize', screenInfo);
  // botón Saltar en la barra de arriba
  $('#btnCfg').insertAdjacentHTML('beforebegin', '<button class="tag" id="btnSkip" style="font-size:12px;min-height:44px;padding:0 8px">Saltar</button>');
  $('#btnSkip').onclick = () => { if (!G) return; LOG('saltar_toque');
    modal(`<div class="sign"><h1>¿Saltar el nivel?</h1><div class="sub">Nivel ${G.n}</div></div><div class="body">
      <div class="btns"><button class="tag" data-a="close">Cancelar</button><button class="tag red" data-a="saltar">Saltar</button></div></div>`); };
  P = { best: {}, open: 1, all: true, vol: P.vol, tut: true };
  screenInfo(); LOG('inicio', { desde: TEST.from, hasta: TEST.to, ua: navigator.userAgent });
}
function testEnd() {
  LOG('fin'); TEST.flush();
  modal(`<div class="sign"><h1>Prueba terminada</h1></div><div class="body">
    <p>Gracias. El registro se guarda solo.</p>
    <div class="btns"><button class="tag" id="dlLog">Descargar registro</button></div></div>`);
  $('#dlLog').onclick = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([LOGALL.map(o => JSON.stringify(o)).join('\n')],{ type: 'application/json' }));
    a.download = 'prueba-kiosco-' + TEST.sid + '.jsonl'; a.click();
  };
}

