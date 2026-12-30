/* ---------- mapa ---------- */
function buildMap() {
  const box = $('#mapScroll');
  const sects = PROC.BARRIOS.map(b => [b.from, b.from + 9, b.name]);
  let h = `<button class="tag red procbtn" id="btnProc">Modo procedural</button><div class="tag intro">Cumplí el objetivo antes de que se termine el tiempo.</div>`;
  for (const [a, b, name] of sects) {
    h += `<div class="sect">${name}</div>`;
    for (let r = a; r <= b; r += 5) {
      h += '<div class="row">';
      for (let n = r; n < r + 5 && n <= b; n++) {
        const best = P.best[n], open = P.all || n <= P.open, cur = n === P.open && !best;
        h += `<button class="tag lvl${open ? '' : ' lock'}${cur ? ' cur' : ''}" data-n="${n}" ${open ? '' : 'disabled aria-disabled="true"'} aria-label="Nivel ${n}">
          ${open ? '' : '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true" style="position:absolute;top:3px;right:3px;width:12px;height:12px"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'}
          <b>${String(n).padStart(2, '0')}</b><span class="st">${[1, 2, 3].map(i => STAR(best && best.stars >= i)).join('').replace(/<svg /g, '<svg width="13" height="13" ')}</span></button>`;
      }
      h += '</div>';
    }
  }
  h += `<div class="mapfoot"><button class="tag" id="btnAll">${P.all ? 'Cerrar niveles (prueba)' : 'Abrir todos (prueba)'}</button><button class="tag" id="btnReset">Borrar progreso</button></div>`;
  box.innerHTML = h;
  $('#map').dispatchEvent(new Event('armar-cuadras'));
  box.querySelectorAll('.lvl').forEach(b => b.onclick = () => { if (!b.disabled) startLevel(+b.dataset.n); });
  $('#btnProc').onclick = () => PROC.map();
  $('#btnAll').onclick = () => { P.all = !P.all; save(); buildMap(); };
  $('#btnReset').onclick = () => { P.best = {}; P.open = 1; save(); buildMap(); };
}
// Todas las tarjetas comparten #modal; observarlo también cubre los cierres directos con .off.
const UI_FOCUS = (() => {
  const screens = ['#home', '#map', '#game'].map(s => $(s)), modalRoot = $('#modal'), adRoot = $('#ad');
  let dialog = null, returnFocus = null, activeScreen = null;
  const visible = e => e && !e.hidden && !e.closest('[hidden], [inert]') && e.getClientRects().length > 0;
  const inDebug = e => {
    const root = P12.prueba && $('#dbg');
    return !!(root && !root.hidden && root.contains(e));
  };
  const usable = x => !x.disabled && visible(x);
  const all = e => [...e.querySelectorAll('button, input, select, textarea, summary, a[href], [tabindex]:not([tabindex="-1"])')];
  const controls = e => all(e).filter(usable), first = e => all(e).find(usable);   // el primero no obliga a medir los 80 niveles
  const focus = e => {
    if (!e) return;
    e.focus({ preventScroll: true });
    // El tablero conserva su posición; un control oculto por el scroll de la tarjeta sí debe entrar a la vista.
    if (dialog && e !== dialog && dialog.contains(e)) {
      const item = e.getBoundingClientRect(), frame = dialog.getBoundingClientRect();
      if (item.top < frame.top || item.bottom > frame.bottom || item.left < frame.left || item.right > frame.right) {
        e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
  };
  function sync() {
    const adOpen = adRoot && !adRoot.classList.contains('off'), modalOpen = !modalRoot.classList.contains('off');
    const next = adOpen ? adRoot : modalOpen ? modalRoot.querySelector('[role="dialog"]') || modalRoot : null;
    if (next && !dialog) {
      const element = document.activeElement;
      const anchor = activeScreen === screens[2] && typeof A11Y !== 'undefined' ? A11Y?.captureFocus?.(element) : null;
      returnFocus = { element, anchor, screen: activeScreen };
    }
    screens.forEach(e => {
      const hidden = e.classList.contains('off');
      e.inert = hidden || !!next;
      e.setAttribute('aria-hidden', String(hidden || !!next));
    });
    const active = screens.find(e => !e.classList.contains('off'));
    modalRoot.inert = !modalOpen || !!adOpen;
    modalRoot.setAttribute('aria-hidden', String(!modalOpen || !!adOpen));
    if (adRoot) { adRoot.inert = !adOpen; adRoot.setAttribute('aria-hidden', String(!adOpen)); }
    if (next && next !== dialog) {
      const heading = next.querySelector('h1, h2');
      if (!next.hasAttribute('aria-label') && !next.hasAttribute('aria-labelledby')) {
        if (heading) { heading.id = heading.id || 'kiosco-dialog-title'; next.setAttribute('aria-labelledby', heading.id); }
        else next.setAttribute('aria-label', 'Información del kiosco');
      }
      next.setAttribute('tabindex', '-1');
      dialog = next;
      const resultTitle = next.querySelector('#rRow, .stock-grid, #masteryPracticeHub') && heading;
      if (resultTitle) resultTitle.setAttribute('tabindex', '-1');
      if (!inDebug(document.activeElement)) focus(resultTitle || first(next) || next);
    } else if (next && !next.contains(document.activeElement) && !inDebug(document.activeElement)) {
      focus(controls(next)[0] || next);
    } else if (!next && (dialog || (activeScreen && activeScreen !== active))) {
      dialog = null;
      const item = returnFocus?.element, anchor = returnFocus?.anchor;
      const restore = returnFocus?.screen === active && item && item !== document.body && item !== document.documentElement && item.isConnected && !item.disabled && visible(item);
      if (!inDebug(document.activeElement)) {
        const boardFocus = active === screens[2] && (anchor || !restore) && typeof A11Y !== 'undefined' &&
          (A11Y?.restoreFocus?.(anchor) || (!restore && A11Y?.restoreFocus?.()));
        if (!boardFocus) focus(restore ? item : active && first(active));
      }
      returnFocus = null;
    }
    activeScreen = active;
  }
  document.addEventListener('keydown', e => {
    // El panel de prueba queda utilizable junto al juego, incluso si hay una tarjeta abierta.
    if (inDebug(document.activeElement)) {
      if (e.key === 'Escape') { const close = $('#d_x'); if (close) { e.preventDefault(); close.click(); } }
      return;
    }
    if (!dialog) return;
    if (e.key === 'Tab') {
      const items = controls(dialog), first = items[0], last = items[items.length - 1];
      if (!first) { e.preventDefault(); focus(dialog); }
      else if (e.shiftKey && (document.activeElement === first || !items.includes(document.activeElement))) { e.preventDefault(); focus(last); }
      else if (!e.shiftKey && (document.activeElement === last || !items.includes(document.activeElement))) { e.preventDefault(); focus(first); }
    } else if (e.key === 'Escape' && dialog !== adRoot) {
      const close = dialog.querySelector('[data-a="close"], #tutHelpClose');
      if (close) { e.preventDefault(); close.click(); }
    }
  }, true);
  document.addEventListener('focusin', e => { if (dialog && !dialog.contains(e.target) && !inDebug(e.target)) focus(controls(dialog)[0] || dialog); });
  const observer = new MutationObserver(changes => {
    sync();
    // Incluye los cierres de tarjetas que no pasan por show().
    if (changes.some(c => c.target === modalRoot || c.target === adRoot || screens.includes(c.target))) { BELT?.sync(); CLOCK.sync(G); }
  });
  screens.forEach(e => observer.observe(e, { attributes: true, attributeFilter: ['class', 'hidden'] }));
  observer.observe(modalRoot, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  if (adRoot) observer.observe(adRoot, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  sync();
  return { sync };
})();
function show(id) {
  if (id !== '#game' && G && (G.hintPending || G.hintShown)) clearHint();
  if (id !== '#game' && typeof SND !== 'undefined' && SND.scene) SND.scene();
  if (id !== '#game' && G && G.presentation) G.presentation.cancel();
  // La cámara se acerca durante el cambio de pantalla, sin demorar la cuenta ni el toque.
  const desdePlaza = !$('#home').classList.contains('off');
  const desdeMapa = !$('#map').classList.contains('off');
  if (desdePlaza && id !== '#home') window.__ciudad?.acercar?.();
  if (id === '#game' && desdeMapa && !ARTE.rm() && G?.mode === 'av') {
    const mapa = $('#map'), nivel = mapa.querySelector('.lvl[data-n="' + G.n + '"]');
    if (nivel && mapa.animate) {
      const a = mapa.getBoundingClientRect(), b = nivel.getBoundingClientRect();
      const x = (b.left + b.width/2 - a.left) / a.width, y = (b.top + b.height/2 - a.top) / a.height;
      if (x>0 && x<1 && y>0 && y<1) {
        mapa.style.transformOrigin = x*100 + '% ' + y*100 + '%';
        mapa.animate([{transform:'scale(1)',opacity:1},{transform:'scale(1.19)',opacity:0}],
          {duration:320,easing:'cubic-bezier(.4,0,.55,1)',id:'hacia-local'});
      }
    }
  }
  if (id === '#map') {
    const mapa = $('#map');
    mapa.getAnimations?.().filter(a=>a.id==='hacia-local').forEach(a=>a.cancel());
    mapa.style.transformOrigin = '';
  }
  ['#home', '#map', '#game'].forEach(s => $(s).classList.toggle('off', s !== id));
  $('#map').classList.toggle('en-partida', id === '#game');   // el mapa no se calcula durante la partida
  UI_FOCUS.sync();
  if (VIDAS) requestAnimationFrame(VIDAS.pintar);
}

/* ---------- juego ---------- */
let G = null;
let A11Y = null, BELT = null;
const els = new Map();
const cnt = r => r.reduce((a, x) => a + (x != null), 0);

// Lobj: nivel armado (Aventura, Partida del día o Cómo jugar); sin Lobj sale de LEVELS (modo prueba).
// mode: 'av' (Aventura), 'dia' (Partida del día), 'tut' (Cómo jugar)
function startLevel(n, quiet, Lobj, mode, restoring = false) {
  if (typeof SND !== 'undefined' && SND.scene) SND.scene();
  if (G && G.presentation) G.presentation.dispose();
  if (G) { clearTimeout(G.endT); clearHint(); clearSel(); }
  FX.resetCombo();
  drag = null;
  if (TEST && !Lobj) { TEST.att = TEST.att || {}; TEST.att[n] = (TEST.att[n] || 0) + 1; }
  const L = Lobj || LEVELS[n - 1];
  mode = mode || (Lobj ? 'av' : 'test');
  $('#game').classList.toggle('practice', mode === 'tut');
  let id = 0;
  const wk = new Set((L.wrap || []).map(a => a.join(':')));
  const mk = (t, w) => t == null ? null : { id: id++, t, w };
  G = { n, L, sh: L.shelves.map((x, i) => ({ f: x.f.map((t, s) => mk(t, wk.has(`${i}:0:${s}`))),
          b: x.b.map((r, l) => r.map((t, s) => mk(t, wk.has(`${i}:${l + 1}:${s}`)))), k: x.k, belt: !!x.belt })),
        m: 0, g: 0, elapsedMs: 0, used: 0, score: 0, pen: 0, off: 0, hints: 3, lock: new Set(), endT: 0, hist: [], sel: null, over: false, total: 0, boardRevision: 0,
        mode, proc: mode === 'av', debugSandbox: typeof DEBUG_SCOPE !== 'undefined' && DEBUG_SCOPE.active, tip: L.tip || (Lobj ? null : TIPS[n] || null) };
  // Partida del día (11/12/2026, feedback: apareció un obstáculo sin explicación): la ayuda de su mecánica queda siempre abajo de la góndola
  G.tip = GAME_GUIDE(L, mode, G.tip, n);
  if (mode === 'av' && !P12.asociado) G.hints = AYUDA.PISTAS;
  G.undos = AYUDA.DESHACER; G.hintAds = 0;
  $('#hLvlK').textContent = 'Nivel';
  $('#btnRetry').hidden = mode === 'dia' || mode === 'tut';
  $('#btnUndo').hidden = $('#btnHint').hidden = mode === 'tut';
  $('.bar').hidden = false;
  buildTimeBar();
  G.nReg = L.cols * L.rows; G.nb = L.belt || 0;
  G.total = G.sh.reduce((a, x) => a + cnt(x.f) + x.b.reduce((c, r) => c + cnt(r), 0), 0);
  const board = $('#board');
  board.innerHTML = ''; els.clear();
  // El fondo del mueble va detrás de los estantes; sus costados, delante de la rotativa.
  G.mueble = document.createElement('div'); G.mueble.className = 'mueble'; board.appendChild(G.mueble);
  G.marco = document.createElement('div'); G.marco.className = 'mueble-marco'; board.appendChild(G.marco);
  if (G.nb) { board.insertAdjacentHTML('beforeend', '<div class="beltbar" id="beltbar"></div><div class="tag beltlabel" id="beltlabel">Rotativa</div>'); }
  G.shelfEls = G.sh.map((x, i) => {
    const d = document.createElement('div'); d.className = 'shelf' + (x.belt ? ' cart' : ''); d.dataset.i = i;
    d.innerHTML = '<div class="plank"></div><div class="chip" hidden></div>' + (x.k ? `<div class="shutter"><span class="tag"></span></div>` : '');
    board.appendChild(d); return d;
  });
  $('#modal').classList.add('off');
  show('#game');
  CIERRE.tapar(restoring);   // La cuenta empieza después de la explicación y no se repite al retomar.
  hideTip(); G.tipH = 0;
  if (G.tip) { showTip(); placeTips(); }
  // Reservar las filas de vidas, ayuda y avance antes de medir la góndola.
  hud();
  if (BELT) BELT.sync();
  const g0 = G;
  requestAnimationFrame(() => { if (G !== g0) return; layout(); render(true); CAJA.reset();
    if (G.mode === 'tut') TUT.start();
    else if (G.n === 1 && G.mode !== 'dia' && !ARTE.on()) setTimeout(() => G === g0 && !G.used && !G.hintPending && !G.hintShown && showMove(findHint()), 600); });
  if (G.proc || G.mode === 'dia') { PROC.begin(); PERFIL.jugo(); }
  if (typeof DIAG !== 'undefined') DIAG.begin(G);
  if (TEST && G.mode === 'test') { G.att = TEST.att[n]; LOG('nivel', { n, segundos: L.seconds, estado: compact() }); }
  if (!quiet) return showTapa();
  // Una partida recuperada también conserva las explicaciones pendientes.
  if ((mode === 'dia' || mode === 'av') && TUT.explainMechanics(L, () => { $('#modal').classList.add('off'); CIERRE.cuenta(); })) return;
  CIERRE.cuenta();
}
// Los iconos indican el premio disponible. Las marcas de plata y oro
// permanecen alineadas con los umbrales aun si el intento tiene tiempo extra.
function buildTimeBar() {
  const { L, mode } = G, bar = $('.bar');
  const timed = mode !== 'tut';
  bar.classList.toggle('est', timed);
  bar.querySelectorAll('.mk').forEach(e => e.remove());
  G.barSeconds = L.seconds;
  G.lastLeft = null;
  $('#hTimeBox .k').textContent = timed ? 'Tiempo' : 'Práctica';
  if (!timed) return;
  const { s2, s3 } = starLims(L.baseSeconds || L.seconds, L);
  const anchors = [0, L.seconds - s2, L.seconds - s3];
  // Mantener legibles las tres marcas incluso en la barra más angosta.
  G.barK = [[0, 0], [anchors[1], 28], [anchors[2], 52], [L.seconds, 100]];
  [1, 2, 3].forEach(k => {
    const p = [6, 28, 52][k - 1], medal = mode === 'dia';
    const icon = medal ? insignia(['bronze', 'silver', 'gold'][k-1]) : STAR_ORO();
    const label = medal ? '' : '<b>' + k + '</b>';
    bar.insertAdjacentHTML('beforeend', '<span class="mk ' + (medal ? 'med' : 'num') +
      '" data-s="' + k + '" style="left:' + p + '%;--p:' + p + '%" aria-hidden="true">' + icon + label + '</span>');
  });
}
function clockHud() {
  if (G.barSeconds !== G.L.seconds) buildTimeBar();
  const practice = G.mode === 'tut', left = CLOCK.left(G);
  const box = $('#hTimeBox'), value = $('#hTime');
  box.classList.toggle('low', !practice && !G.over && left > 0 && left <= 10);
  box.classList.toggle('zero', !practice && !left);
  const text = practice ? 'Sin reloj' : CLOCK.format(left);
  // Se cambia la letra, no el nodo: agregar y sacar un nodo por segundo hacía recalcular el estilo de toda la página
  if (value.textContent !== text) { if (value.firstChild?.nodeType === 3 && value.childNodes.length === 1) value.firstChild.data = text; else value.textContent = text; }
  if (practice) return;
  if (left === 10 && G.lastLeft > 10 && !G.over) {
    SND.play('ultimo-movimiento');
    A11Y?.say(A11Y_COPY.quedanSegundos(10));
  }
  G.lastLeft = left;
  const available = starsFor(), daily = G.mode === 'dia';
  const label = daily ? ['bronce', 'bronce', 'plata', 'oro'][available] : available + (available === 1 ? ' estrella' : ' estrellas');
  const K = G.barK, rest = CLOCK.remaining(G) / 1000;
  const j = rest <= K[1][0] ? 1 : rest <= K[2][0] ? 2 : 3;
  const [a, pa] = K[j - 1], [b, pb] = K[j];
  // Cada cambio de ancho rearma la página: se escribe cuando avanzó una décima o cuando se cruza la meta de una estrella
  const width = Math.min(100, pa + (pb - pa) * (rest - a) / Math.max(1, b - a)), fill = $('#hBar');
  if (!(Math.abs(parseFloat(fill.style.width) - width) < .1) || fill.meta !== available || !rest) { fill.meta = available; fill.style.width = width + '%'; }
  const bar = $('.bar');
  bar.querySelectorAll('.mk').forEach(e => e.classList.toggle('off', available < +e.dataset.s));
  const description = 'Podés conseguir ' + label + '.';
  const aria = 'Tiempo restante ' + text + '. ' + description;
  if (bar.getAttribute('aria-label') !== aria) bar.setAttribute('aria-label', aria);
}
function showTapa() {
  const lv = G.mode !== 'test', juego = G.mode === 'dia' || G.mode === 'av';
  if (juego && TUT.explainMechanics(G.L, showTapa)) return;
  if (G.mode !== 'test') {
    $('#modal').classList.add('off');
    if (G.mode === 'dia' && DIA.begin() === false) return;
    LOG('jugar'); CIERRE.cuenta(); return;
  }
  const tipTapa = G.tip && !juego;   // en los modos de juego la explicación ya estuvo en la tarjeta; queda abajo de la góndola
  const [h] = lv ? [G.L.title || ''] : (TITLES[G.n] || ['']);
  const vol = lv ? (G.L.volanta || '') : (NEW[G.n] || '');
  const label = G.mode === 'dia' ? `Partida ${G.n}` : G.mode === 'av' ? `Nivel ${G.n} · ${PROC.barrioOf(G.n).name}` : `Nivel ${G.n} de ${LEVELS.length}`;
  const m = $('#modal');
  m.innerHTML = `<div class="tapa" role="dialog" aria-modal="true" aria-label="${label}">
    <div class="mast"><b>Página/12</b><span>${label}</span></div><div class="redline"></div>
    ${vol ? `<div class="volanta">${vol}</div>` : ''}<h2>${h}</h2>
    ${tipTapa ? `<p>${G.tip}</p>` : ''}
    <div class="btns"><button class="tag small" data-t="map">${G.mode === 'dia' ? 'Inicio' : 'Niveles'}</button><button class="tag red" data-t="play">Jugar</button></div></div>`;
  m.classList.remove('off');
  m.querySelector('[data-t="play"]').onclick = () => { m.classList.add('off'); LOG('jugar'); FX.enter(); if (G.mode === 'dia') DIA.begin(); };
  m.querySelector('[data-t="map"]').onclick = () => { m.classList.add('off'); goMap(); };
}
// vuelve a la pantalla del modo que se está jugando: el mapa de Aventura o el inicio (Partida del día)
// la lista fija de 40 queda solo para el modo prueba (?prueba)
function cancelPendingGeneration() {
  if (typeof RESUME !== 'undefined') RESUME.cancelPending?.();
  DIA.cancelPending();
  if (PROC) PROC.cancelGeneration();
}
function goMap() {
  cancelPendingGeneration();
  if (G && G.mode === 'dia') return HOME.show();
  if (G && G.mode === 'tut') return TUT.close();
  if (TEST && !(G && G.proc)) { buildMap(); show('#map'); } else PROC.map();
}

/* La góndola llena la pantalla sin deformar el arte (24/12/2026). El cubículo mide 868 × 624:
   el estante puede ser más bajo que el dibujo (se recorta por arriba), nunca más alto. */
// La boca del kiosco crece con la cantidad de filas: primero sale de pantalla el cartel y después el toldo.
// Así los estantes conservan un tamaño cómodo para tocar en los niveles de siete filas y rotativa.
function medirBoca(rows, wide) {
  const game = $('#game'), board = $('#board'), gw = game?.clientWidth, gh = game?.clientHeight;
  if (!gw || !gh || !board.style?.setProperty) return;
  const lim = (a, x, b) => Math.max(a, Math.min(b, x));
  let w, h, pie;
  if (wide) {
    const bajo = gh < 500;
    pie = gh * (bajo ? .035 : .054);
    const tope = gh - pie - gh * (bajo ? .05 : .08);
    h = Math.min(tope, Math.max(lim(gh * .5562, gw * .46, gh * .632), rows * gh * .111));
    w = lim(gw * .3, 3 * h / rows / .46 + 24, Math.min(gw * .44, gh * .72));
    h = Math.max(h, Math.min(tope, w * .8));
  } else {
    let fin = 0;
    // Los carteles de obstáculos arrancan justo debajo del tablero de Puntos y Tiempo, mida lo que mida.
    const hud = $('#game>.hud');
    if (hud?.offsetHeight) game.style?.setProperty?.('--bajo-hud', hud.offsetTop + hud.offsetHeight + 3 + 'px');
    document.querySelectorAll('#game>.hud,#game>.tips').forEach(p => { if (p.offsetHeight) fin = Math.max(fin, p.offsetTop + p.offsetHeight); });
    pie = gw * (G.mode === 'tut' ? .21 : rows > 5 ? .265 : .3147);
    const libre = gh - pie - fin - 16;
    w = lim(gw * .7, 3 * libre / rows / .42, gw * .955);
    h = Math.min(libre, Math.max(w * .91, rows * w * .19));
  }
  const px = { ancho: w, alto: h, izq: (gw - w) / 2, arriba: gh - pie - h };
  for (const k in px) { const v = Math.round(px[k]) + 'px'; if (board.style.getPropertyValue?.('--boca-' + k) !== v) board.style.setProperty('--boca-' + k, v); }
}
function layout() {
  const ESTANTE = { alto: .58, bajo: .53, muyBajo: .46, base: .08, fondo: .05, max: 340, min: 90 };   // proporciones sobre el ancho del estante
  const { cols } = G.L, rows = G.L.rows + (G.nb ? 1 : 0);
  const board = $('#board'), wide = typeof matchMedia === 'function' && !!matchMedia('(orientation: landscape) and (min-width:480px)')?.matches;
  medirBoca(rows, wide);
  const H = board.clientHeight, vol = !!document.documentElement?.classList?.contains('g3d');
  board.classList?.toggle('dense', rows >= 4);
  // En 3D la rotativa se apoya en una prensa con rodillos, debajo de los pliegos.
  const prensa = vol && G.nb ? Math.round(Math.min(26, Math.max(11, H * .034))) : 0;
  // La cinta sobresale 6 px por debajo del estante incluso si el rótulo se oculta.
  const label = G.nb && $('#beltlabel'), labelGap = 12;
  const HH = H - (G.tipH || 0) - prensa - (label ? (label.offsetHeight === 0 ? 6 : (label.offsetHeight || 18) + labelGap) : 0);
  // Los costados fileteados van sólo en horizontal, en su proporción. En vertical ese ancho es para los productos.
  const fx = vol ? 4 : wide ? Math.round(HH * .0604) : 3, fy = wide ? 6 : 4, gx = HH / rows < 60 ? 2 : wide ? 4 : 3, gy = gx;
  const rowH = (HH - 2 * fy - (rows - 1) * gy) / rows;
  const wanted = Math.min(ESTANTE.max, Math.max(ESTANTE.min, rowH / (vol ? .42 : rowH < 60 ? ESTANTE.muyBajo : ESTANTE.bajo)));
  const total = w => cols * w + (cols - 1) * gx + 2 * fx;
  $('#game')?.style?.setProperty?.('--mueble', Math.ceil(total(wanted)) + 'px');
  const W = board.clientWidth;
  const shelfW = Math.max(1, Math.min(wanted, (W - total(0)) / cols));
  const shelfH = Math.max(1, Math.min(rowH, shelfW * (vol ? .8 : ESTANTE.alto)));
  const iw = shelfW * .985 / 3, vw = iw * .96, plank = shelfW * ESTANTE.base;
  const ih = Math.max(1, Math.min(iw * 1.55, shelfH - plank - Math.max(1, shelfW * .012)));
  const ox = (W - total(shelfW)) / 2 + fx, mh = rows * shelfH + (rows - 1) * gy, oy = Math.max(fy, (HH - mh) / 2);
  G.geo = { dense: rows >= 4, iw, ih, vw, shelfW, shelfH, plank, fondo: Math.min(shelfW * ESTANTE.fondo, ih * .2), ox, oy, gx, gy, clip: wide ? fx : 0, pad: (shelfW - 3 * iw) / 2, W };
  // Alto del dibujo de la persiana: el cartel (465 de sus 640 px) entra completo aunque el estante sea bajo.
  board.style.setProperty?.('--persiana', Math.min(shelfW * 640 / 872, shelfH * 640 / 465) + 'px');
  [G.mueble, G.marco].forEach(e => e && Object.assign(e.style, { left: ox - fx + 'px', top: oy - fy + 'px', width: total(shelfW) + 'px', height: mh + 2 * fy + 'px' }));
  if (G.nb) {
    // Los pliegos van a la misma distancia que los estantes fijos. El recorrido sólo se estira si no alcanzan
    // para cubrir lo que se ve entre los costados y salir de pantalla antes de volver a entrar.
    const { clip } = G.geo;
    G.geo.sp = shelfW + gx; G.geo.lead = Math.min(ox, clip + gx);
    G.geo.loop = Math.max(G.nb * G.geo.sp, W - clip - G.geo.lead + G.geo.sp);
    G.geo.beltSpeed = G.geo.loop / 9; // Misma espera máxima en celular y escritorio.
    G.geo.beltY = oy + G.L.rows * (shelfH + gy);
    Object.assign($('#beltbar').style, { top: (G.geo.beltY + shelfH - 12) + 'px' });
    Object.assign(label.style, { top: (G.geo.beltY + shelfH + labelGap) + 'px' });
    G.geo.altoPrensa = prensa;
  }
  G.shelfEls.forEach((d, i) => {
    if (d.corrida) { d.corrida = 0; d.style.transform = ''; }
    const r = shelfRect(i);
    Object.assign(d.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
  });
  els.forEach(el => { el.style.width = vw + 'px'; el.style.height = ih + 'px'; });
}
function shelfRect(i, off = G.off) {
  if (G.sh[i].belt) {
    const g = G.geo, j = i - G.nReg, gap = (g.loop - G.nb * g.sp) / G.nb, sp = g.sp + gap;
    return { x: ((j * sp + off) % g.loop) - g.sp + (g.lead || 0), y: g.beltY, w: g.shelfW, h: g.shelfH };
  }
  const g = G.geo, c = i % G.L.cols, r = Math.floor(i / G.L.cols);
  return { x: g.ox + c * (g.shelfW + g.gx), y: g.oy + r * (g.shelfH + g.gy), w: g.shelfW, h: g.shelfH };
}
// La fila de atrás se apoya en el fondo del estante: detrás del frente, un poco más chica y
// corrida para que asome, y nunca más alta. Las que siguen esperan escondidas en ese lugar.
function slotXY(i, s, layer = 0) {
  const g = G.geo, r = shelfRect(i);
  const x = r.x + g.pad + s * g.iw - (g.vw - g.iw) / 2, base = r.y + r.h - g.plank + 1;
  return layer ? { x: x + g.iw * .06, y: base - g.fondo - g.ih, sc: 1 - g.fondo / g.ih - .02 } : { x, y: base - g.ih, sc: 1 };
}
function elFor(it) {
  let el = els.get(it.id);
  if (!el) {
    el = document.createElement('div'); el.className = 'it';
    el.style.setProperty('--a', ANIM[it.t] || 'bob');
    el.style.setProperty('--d', (2.2 + Math.random() * 1.6).toFixed(2) + 's');
    el.style.setProperty('--l', (-Math.random() * 3).toFixed(2) + 's');
    el.style.width = G.geo.vw + 'px'; el.style.height = G.geo.ih + 'px';
    el.innerHTML = `<div class="bob"><img src="${it.w ? 'sprites/envuelto.webp' : SPR(it.t)}" alt="${it.w ? 'Paquete envuelto' : nameOf(it.t)}" draggable="false"></div>`;
    if (it.w) el.classList.add('wrapped'); else el.dataset.t = it.t;
    el.it = it;
    $('#board').appendChild(el); els.set(it.id, el);
  }
  return el;
}
function place(it, i, s, layer, instant) {
  const el = elFor(it), p = slotXY(i, s, layer);
  el.shelf = i; el.slot = s; el.layer = layer;
  if (G.sh[i].belt) {
    // en la cinta la posición la mueve el bucle de animación
    if (!el.onbelt && !instant) el.fly = { x: el.lx, y: el.ly, t: performance.now() };
    el.onbelt = true; el.lado = 0; el.classList.add('onbelt');
    if (instant) setXY(el, p.x, p.y, p.sc);
  } else {
    if (el.onbelt) { el.onbelt = false; el.classList.remove('onbelt'); el.fly = null; }
    if (!el.classList.contains('drag')) setXY(el, p.x, p.y, p.sc);
  }
  el.classList.toggle('back', layer > 0);
  el.classList.toggle('deep', layer > 1);
  el.setAttribute('aria-hidden', 'true');   // Las casillas accesibles describen sólo el frente; los sprites no duplican ni revelan capas.
  const locked = G.sh[i].k > G.m;
  // Un vuelto oculto conserva la silueta original hasta que sea un producto del frente.
  if (!layer && !locked && !it.w && el.dataset.t !== it.t) showProduct(el, it);
  el.classList.toggle('locked', locked);
  el.classList.toggle('grounded', layer === 0 && !locked && movable(it));
}
function setXY(el, x, y, sc) {
  el.lx = x; el.ly = y;
  el.style.transform = `translate(${x}px,${y}px) scale(${sc})`; el.style.setProperty('--t', `translate(${x}px,${y}px)`);
}
// Las animaciones de vender y de abrir la caja parten de --t. En la cinta se fija recién ahí: escribirla en cada cuadro
// obligaba a recalcular el estilo de cada producto y de todo lo que tiene adentro.
function fijarSalida(el) { cintaAlDia(); if (el.onbelt) el.style.setProperty('--t', `translate(${el.lx}px,${el.ly}px)`); }
// Con el 3D activo los productos y los pliegos en HTML no se ven: sólo sirven para tocar, medir y anunciar. Moverlos en cada
// cuadro obligaba al navegador a rehacer estilos y capas sin que cambiara nada en la pantalla. Se corren las cuentas
// (lx, ly, corrida), que es lo que lee el 3D, y el HTML se pone al día cuando alguien lo va a usar.
let cintaAtrasada = false;
const escribirPieza = el => { el.style.transform = `translate(${el.lx}px,${el.ly}px)${el.lsc && el.lsc !== 1 ? ` scale(${el.lsc})` : ''}`; };
const enCinta = el => el && el.onbelt && !el.classList.contains('drag') && !el.classList.contains('pop');
function cintaAlDia() {
  if (!cintaAtrasada || !G?.nb || !G.shelfEls) return;
  cintaAtrasada = false;
  for (let i = G.nReg; i < G.sh.length; i++) {
    const d = G.shelfEls[i];
    if (d?.corrida != null) d.style.transform = `translateX(${d.corrida}px)`;
    for (const row of [G.sh[i].f, ...G.sh[i].b]) for (const it of row) { const el = it && els.get(it.id); if (enCinta(el) && el.lx != null) escribirPieza(el); }
  }
}
// bucle de la rotativa
let lastT = 0, beltFrame = 0;
function canRoll() {
  return !document.hidden && G?.nb && G.geo && !G.over && !$('#game').classList.contains('off') &&
    BELT && !BELT.paused();
}
function syncBeltFrame() {
  if (!canRoll()) {
    if (beltFrame) cancelAnimationFrame(beltFrame);
    beltFrame = 0;
    if (G) G.jump = null;
  } else if (!beltFrame) {
    lastT = performance.now();
    beltFrame = requestAnimationFrame(tick);
  }
}
function tick(t) {
  beltFrame = 0;
  if (!canRoll()) { if (G) G.jump = null; return; }
  beltFrame = requestAnimationFrame(tick);
  // El primer cuadro puede empezar antes de activar la cinta. Un desplazamiento
  // negativo invalida el guardado y hace perder la partida en curso.
  t = Math.max(t, lastT);
  const dt = Math.min(.05, (t - lastT) / 1000); lastT = t;
  const g = G.geo;
  // si todos los pliegos que se ven están vacíos y hay productos en otro, la cinta se corre de una vez
  // hasta que el próximo pliego con productos entra entero por la izquierda (no mientras el jugador tiene un producto agarrado)
  if (G.jump) {
    const k = Math.min(1, (t - G.jump.t0) / 450), e = 1 - Math.pow(1 - k, 3);
    G.off = G.jump.from + (G.jump.to - G.jump.from) * e;
    if (k >= 1) { G.off %= g.loop; G.jump = null; }
  } else {
    const lleno = i => G.sh[i].f.some(Boolean) || G.sh[i].b.some(r => r.some(Boolean));
    let vistos = false, d = Infinity;
    for (let i = G.nReg; i < G.sh.length; i++) {
      if (!lleno(i)) continue;
      if (cartVisible(i)) { vistos = true; break; }
      d = Math.min(d, ((g.clip - shelfRect(i).x) % g.loop + g.loop) % g.loop);
    }
    if (!vistos && d < Infinity && !drag && !G.sel) G.jump = { from: G.off, to: G.off + d, t0: t };
    else G.off = (G.off + g.beltSpeed * dt) % g.loop;
  }
  const en3d = !!document.documentElement?.classList?.contains('g3d'), foco = en3d ? document.activeElement : null;
  if (!en3d) $('#beltbar').style.backgroundPositionX = G.off + 'px';
  for (let i = G.nReg; i < G.sh.length; i++) {
    const r = shelfRect(i), d = G.shelfEls[i];
    // con transform y no con left: así el navegador no rearma la página en cada cuadro
    d.corrida = r.x - (parseFloat(d.style.left) || 0);
    if (!en3d || d.dataset.hueco != null || d.classList.contains('hintdest') || d.contains(foco)) d.style.transform = `translateX(${d.corrida}px)`;
    else cintaAtrasada = true;
    d.classList.toggle('away', !cartVisible(i));
    // Lejos del borde el tablero lo recorta: alcanza con dejarlo una vez de ese lado hasta que vuelva a entrar
    const lado = r.x + r.w * 1.5 < 0 ? -1 : r.x - r.w * .5 > g.W ? 1 : 0;
    [G.sh[i].f, ...G.sh[i].b].forEach((row, l) => row.forEach((it, s) => {
      if (!it) return;
      const el = els.get(it.id);
      if (!el || !el.onbelt || el.classList.contains('drag') || el.classList.contains('pop')) return;
      const p = slotXY(i, s, Math.min(l, 2));
      let x = p.x, y = p.y;
      if (el.fly) {
        const k = Math.min(1, (t - el.fly.t) / 320), e = 1 - Math.pow(1 - k, 3);
        if (k >= 1 || el.fly.x == null) el.fly = null; else { x = el.fly.x + (x - el.fly.x) * e; y = el.fly.y + (y - el.fly.y) * e; }
      }
      el.lx = x; el.ly = y; el.lsc = p.sc;
      if (lado && el.lado === lado && !el.fly) return;
      el.lado = lado;
      if (!en3d || el.classList.contains('hint') || el.classList.contains('match')) escribirPieza(el); else cintaAtrasada = true;
    }));
  }
  // En dos toques la pieza viaja con el pliego. Al arrastrar queda en la mano
  // y se actualiza el hueco bajo el dedo incluso si éste no se mueve.
  if (G.sel?.onbelt && !drag?.moved && !liveFrontItem(G.sel)) clearSel();
  if (drag?.point && drag.owner === G) previewAt(drag.point);
}
function backgroundWork() {
  document.documentElement.dataset.background = document.hidden ? 'paused' : 'active';
  if (G?.nb || beltFrame) syncBeltFrame();
  if(!document.hidden&&G&&!G.over&&G.mode!=='av')scheduleEnd();
}
document.addEventListener('visibilitychange', backgroundWork);
backgroundWork();
// El pliego debe verse lo suficiente para elegir un producto o un lugar con claridad.
function cartVisible(i, r = shelfRect(i)) { return Math.min(G.geo.W - G.geo.clip, r.x + r.w) - Math.max(G.geo.clip, r.x) >= Math.min(r.w, Math.max(48, r.w * .65)); }
function render(instant) {
  const board = instant && $('#board');
  if (board) board.classList.add('reflow');
  G.sh.forEach((x, i) => {
    x.f.forEach((it, s) => it && place(it, i, s, 0, instant));
    x.b.forEach((row, li) => row.forEach((it, s) => it && place(it, i, s, li + 1, instant)));
    const d = G.shelfEls[i], chip = d.querySelector('.chip');
    if (!instant && x.belt) { /* la cinta se posiciona sola */ }
    chip.hidden = true; // sin "+N": no se entendía y tapaba productos
    const sh = d.querySelector('.shutter');
    if (sh) {
      const left = x.k - G.m;
      if (left <= 0 && !sh.classList.contains('open')) { sh.classList.add('open'); }
      else if (left > 0) {
        sh.classList.remove('open');
        const tag = sh.querySelector('.tag'), full = A11Y_COPY.faltanVentas(left);
        const copy = (G.geo.dense && G.geo.shelfW < 86 ? full.replace(/^Faltan? /, '') : full).replace(/ (ventas?)$/, '\u00a0$1');
        if (tag.textContent !== copy) tag.textContent = copy;
      }
    }
  });
  // Una única lectura de geometría para todas las piezas del tablero.
  if (board) { board.offsetWidth; board.classList.remove('reflow'); }
  hud();
}
const popNum = el => { if (!MOTION.reduced()) el.animate([{ scale: 1 }, { scale: 1.3 }, { scale: 1 }], { duration: 220, easing: 'ease-out' }); };
function hud() {
  $('#hLvl').textContent = G.mode === 'tut' ? '–' : G.n;
  clockHud();
  const pts = G.score - (G.over ? 0 : G.pen || 0);
  if ($('#hScore').textContent !== String(pts)) popNum($('#hScore'));
  $('#hScore').textContent = pts;
  $('#hScoreBox').hidden = G.mode === 'av'; $('#hScoreBox').parentNode.classList.toggle('sinpts', G.mode === 'av');
  $('#gameVidas').hidden = G.mode !== 'av'; VIDAS.pintar();   // vidas: solo en Aventura, fuera del HUD del nivel (son de la cuenta, no del nivel)
  ayudasHud();
  if (G.mode === 'tut') {
    const leftItems = G.sh.reduce((a, x) => a + cnt(x.f) + x.b.reduce((c, r) => c + cnt(r), 0), 0);
    $('#hBar').style.width = (100 * (1 - leftItems / G.total)) + '%';
    $('.bar').setAttribute('aria-label', (G.total - leftItems) + ' de ' + G.total + ' productos vendidos.');
  }
  const sinLvl = G.mode === 'dia' || G.mode === 'tut';   // Cómo jugar tampoco: no es un nivel (feedback 11/12)
  $('#hLvlBox').hidden = sinLvl; $('#hLvlBox').parentNode.classList.toggle('sinlvl', sinLvl);   // la Partida del día es siempre la misma góndola: no lleva número
}
// Deshacer y Pista: cuando se acaban, el mismo botón pasa a ofrecer el anuncio (ícono de pantalla) con su premio
const UNDO_ICO = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>';
const HINT_ICO = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/></svg>';
function ayudasHud() {
  const lim = limitado(), u = $('#btnUndo'), h = $('#btnHint');
  const uAd = ADS && lim && G.undos <= 0, hAd = ADS && lim && G.hints <= 0 && G.hintAds < AYUDA.PISTAS_AD_MAX;
  const uHtml = uAd ? `${AD_ICO}<span class="lbl">+${AYUDA.DESHACER_AD} Deshacer</span>` : lim ? `${UNDO_ICO}<span class="lbl">Deshacer: <b>${G.undos}</b></span>` : `${UNDO_ICO}<span class="lbl">Deshacer</span>`;
  const hHtml = hAd ? `${AD_ICO}<span class="lbl">+${AYUDA.PISTAS_AD} Pista</span>` : `${HINT_ICO}<span class="lbl">Pistas: <b id="hHints">${G.hints}</b></span>`;
  if (u.dataset.k !== uHtml) { u.innerHTML = uHtml; u.dataset.k = uHtml; }
  if (h.dataset.k !== hHtml) { h.innerHTML = hHtml; h.dataset.k = hHtml; }
  u.classList.toggle('conad', uAd); h.classList.toggle('conad', hAd);
  u.setAttribute('aria-label', uAd ? `Ver un anuncio: +${AYUDA.DESHACER_AD} Deshacer` : 'Deshacer');
  h.setAttribute('aria-label', hAd ? `Ver un anuncio: +${AYUDA.PISTAS_AD} Pista` : 'Pista');
  const retry = $('#btnRetry');
  // Un bloqueo de animación impide el clic sin apagar los controles disponibles.
  const busy = !!(G.finishing || G.resumeReplay || G.cuenta || G.over || G.lock.size);
  const noUndo = !G.hist.length || (lim && G.undos <= 0 && !uAd);
  const noHint = (G.hints <= 0 && !hAd);
  if (retry) retry.disabled = busy;
  u.classList.toggle('blocked', noUndo);
  h.classList.toggle('blocked', noHint);
  u.disabled = busy || noUndo;
  h.disabled = busy || !!G.hintPending || noHint;
}
const isOpen = i => unlocked(i) && (!G.sh[i].belt || cartVisible(i));
function unlocked(i) { return G.sh[i].k <= G.m && !G.lock.has(i); }
const movable = it => it && it.t !== KE.BOX && it.t !== KE.WILD; // la caja y el caramelo no se mueven
// HTMLElement.slot es una cadena, aunque se le haya asignado un número.
function moveCoordinate(value) {
  if (typeof value === 'string') { if (!/^(?:0|[1-9]\d*)$/.test(value)) return null; value = Number(value); }
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}
function liveFrontItem(el, expected = el && el.it) {
  if (!G || !el || !expected || el.layer !== 0) return false;
  const i = moveCoordinate(el.shelf), s = moveCoordinate(el.slot);
  if (i === null || s === null || s >= 3 || G.sh[i]?.f[s] !== expected || !movable(expected)) return false;
  if (el === G.sel && el.classList.contains('drag')) return unlocked(i);
  return isOpen(i) && frontSlotOnBoard(i, s);
}
function frontSlotOnBoard(i, s) {
  if (!G.sh[i].belt) return true;
  const r = shelfRect(i), left = r.x + G.geo.pad + s * G.geo.iw;
  return left >= G.geo.clip && left + G.geo.iw <= G.geo.W - G.geo.clip;
}
function freeSlot(i, px) {
  const x = G.sh[i]; let best = -1, bd = 1e9;
  if (x.belt && !cartVisible(i)) return -1;
  x.f.forEach((v, s) => {
    if (v || !frontSlotOnBoard(i, s)) return;
    const p = slotXY(i, s, 0), d = px == null ? s : Math.abs(p.x + G.geo.vw / 2 - px);
    if (d < bd) { bd = d; best = s; }
  });
  return best;
}
function shelfAt(px, py) {
  const matches = [];
  for (let i = 0; i < G.sh.length; i++) {
    const r = shelfRect(i);
    if (px < r.x - G.geo.gx / 2 || px > r.x + r.w + G.geo.gx / 2 ||
        py < r.y - G.geo.gy / 2 - 10 || py > r.y + r.h + G.geo.gy / 2) continue;
    const inside = px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
    matches.push({ i, inside, distance: Math.hypot(px - r.x - r.w / 2, py - r.y - r.h / 2) });
  }
  matches.sort((a, b) => Number(b.inside) - Number(a.inside) || a.distance - b.distance);
  const [first, second] = matches;
  if (second && first.inside === second.inside && second.distance - first.distance <= 2 / Z) return -2;
  return first?.i ?? -1;
}

function destinationWhy(index, originIndex, slot = -1) {
  if (index === -2) return 'ambiguo';
  const shelf = G?.sh[index];
  if (!shelf) return 'fuera';
  if (index === moveCoordinate(originIndex)) return 'mismo';
  if (shelf.k > G.m) return 'persiana';
  if (G.lock.has(index)) return 'animando';
  if (shelf.belt && (!cartVisible(index) || (slot >= 0 ? !frontSlotOnBoard(index, slot) : shelf.f.includes(null) && freeSlot(index) < 0))) return 'pliego_fuera';
  return (slot < 0 ? shelf.f.includes(null) : shelf.f[slot] === null) ? null : 'lleno';
}

function reportDestination(index, reason, selected = null) {
  if (reason === 'persiana') SND.play('persiana-toque');
  if (selected && !['mismo', 'ambiguo'].includes(reason)) FX.nope(selected.it.id);
  return true;
}
function reportProduct(i, layer, it) {
  if (!G.sh[i]) return false;
  const shutter = G.sh[i].k > G.m;
  if (!shutter && layer === 0 && (!it || movable(it))) return false;
  LOG(shutter ? 'toque_persiana' : layer > 0 ? 'toque_atras' : 'toque_caja', { i });
  if (shutter) SND.play('persiana-toque');
  return true;
}

let dropPreview = null;
function clearDestination() {
  if (!dropPreview) return;
  dropPreview.shelf.classList.remove('target');
  delete dropPreview.shelf.dataset.hueco;
  dropPreview.shelf.style.removeProperty?.('--centro-hueco');
  dropPreview = null;
}
function previewDestination(i, s) {
  const shelf = s >= 0 ? G?.shelfEls[i] : null;
  if (shelf === dropPreview?.shelf && s === dropPreview?.slot) return;
  clearDestination();
  if (!shelf) return;
  G.dismissTouch?.();
  shelf.classList.add('target');
  shelf.dataset.hueco=String(s);
  shelf.style.setProperty?.('--centro-hueco', ((G.geo.pad + (s+.5+(1-s)*.047)*G.geo.iw)/G.geo.shelfW*100)+'%');
  dropPreview = { shelf, slot:s };
}

function selectProduct(el, how) {
  if (!liveFrontItem(el)) return false;
  G.dismissTouch?.();
  if (G.sel !== el) {
    clearSel(); hintSelection(el);
    G.sel = el; el.classList.add('sel');
  }
  SND.play(el.it.w ? 'envuelto-mover' : 'agarrar');
  LOG('agarrar', { modo: how, i: el.shelf, s: el.slot, tipo: el.it.w ? 'envuelto' : el.it.t });
  return true;
}

function destinationAt(p, origin) {
  const i = shelfAt(p.x, p.y), slot = i < 0 ? -1 : freeSlot(i, p.x);
  return { i, slot, reason: destinationWhy(i, origin, slot) };
}
function previewAt(p) {
  if (!G.sel) return;
  const target = destinationAt(p, G.sel.shelf);
  if (target.reason) clearDestination(); else previewDestination(target.i, target.slot);
}
function placeProduct(el, p, dragged) {
  const { i, slot, reason } = destinationAt(p, el.shelf);
  if (reason) {
    LOG('soltar_mal', { modo: dragged ? 'arrastre' : 'toque', de: el.shelf, a: i, motivo: reason });
    reportDestination(i, reason, el);
    return false;
  }
  if (doMove(el.shelf, el.slot, i, slot, dragged ? 'drag' : 'tap', el.it) === false) return false;
  clearSel();
  return true;
}

/* ---------- entrada: arrastrar o tocar ---------- */
let drag = null;
function bxy(e) { const r = $('#board').getBoundingClientRect(); return { x: (e.clientX - r.left) / Z, y: (e.clientY - r.top) / Z }; }
// En cinco columnas un producto puede medir menos de 20 px. Extender el toque
// hacia la madera y el fondo libre sin cruzar de estante, de lugar o de capa.
function denseFrontAt(i, p) {
  const shelf = G.sh[i], g = G.geo;
  if (!shelf) return null;
  const r = shelfRect(i), bottom = r.y + r.h;
  if (p.y < r.y ||
      p.y > bottom + Math.min(4, g.gy / 2) || p.x < r.x - 3 || p.x > r.x + r.w + 3) return null;
  const s = Math.max(0, Math.min(2, Math.floor((p.x - r.x - g.pad) / g.iw)));
  const item = shelf.f[s], el = item && els.get(item.id);
  return liveFrontItem(el, item) && !el.classList.contains('pop') ? item : null;
}
// bxy devuelve coordenadas anteriores al zoom: el umbral se mide en píxeles CSS visibles.
function dragThreshold(pointerType, p) {
  if (pointerType !== 'touch') return 7 / Z;
  const normal = 26 / Z;
  // Dos casillas contiguas a ambos lados de la división pueden estar a menos
  // de 26 px. Reducir el umbral sólo si el dedo ya entró en otro estante.
  if (G.geo.dense && G.geo.iw < normal) {
    const i = shelfAt(p.x, p.y);
    if (i >= 0 && i !== moveCoordinate(els.get(drag.it.id)?.shelf)) return Math.max(14 / Z, G.geo.iw * .85);
  }
  return normal;
}
$('#board').addEventListener('pointerdown', e => {
  if (G?.resumeReplay) return;
  if (!G || G.over || G.cuenta || G.finishing || CLOCK.expired(G) || AD.on || !$('#modal').classList.contains('off')) return;
  if (e.button !== 0 || drag) return; // solo el botón principal; un segundo botón no arranca otro arrastre
  if (G.hintPending) clearHint();
  if (G.sel && !liveFrontItem(G.sel)) clearSel();
  const p = bxy(e);
  // Si la rotativa se movió desde la última vez, el navegador eligió el blanco con las posiciones viejas.
  let blanco = e.target;
  if (cintaAtrasada) { cintaAlDia(); blanco = document.elementFromPoint(e.clientX, e.clientY) || blanco; }
  const el = blanco.closest('.it');
  const touchedShelf = el ? moveCoordinate(el.shelf) : shelfAt(p.x, p.y);
  const placing = G.sel && touchedShelf !== moveCoordinate(G.sel.shelf);
  if (!placing && reportProduct(touchedShelf, el?.layer || 0, el?.it)) return;
  let it = null;
  if (liveFrontItem(el)) it = el.it;
  else if (!el && G.geo.dense) {
    if (!placing) it = denseFrontAt(touchedShelf, p);
  } else if (!el && touchedShelf !== -2) {
    // tocar cerca de un producto de adelante también lo agarra
    let best = null, bd = G.geo.iw * .6;
    els.forEach(o => { if (!liveFrontItem(o) || o.classList.contains('pop')) return;
      const q = slotXY(o.shelf, o.slot, 0), d = Math.hypot(q.x + G.geo.vw / 2 - p.x, q.y + G.geo.ih / 2 - p.y);
      if (d < bd) { bd = d; best = o; } });
    if (best && !(G.sel && best.shelf !== G.sel.shelf && G.sh[best.shelf].f.includes(null))) it = best.it;
  }
  if (!it && !G.sel) LOG('toque_vacio', { x: Math.round(p.x), y: Math.round(p.y), i: touchedShelf });
  G.jump = null;
  drag = { it, x0: p.x, y0: p.y, point: placing ? p : null, moved: false, id: e.pointerId, pointerType: e.pointerType, owner: G };
  if (placing) previewAt(p);
  $('#board').setPointerCapture(e.pointerId);
});
$('#board').addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id || drag.owner !== G) return;
  const p = bxy(e);
  drag.point = p;
  if (!drag.it || (!drag.moved && Math.hypot(p.x - drag.x0, p.y - drag.y0) < dragThreshold(drag.pointerType || e.pointerType, p))) {
    previewAt(p); return;
  }
  const el = els.get(drag.it.id);
  if (!liveFrontItem(el, drag.it)) { cancelDrag(); return; }
  if (!drag.moved) { drag.moved = true; selectProduct(el, 'arrastre'); el.dataset.puntero=drag.pointerType; el.classList.add('drag'); }
  el.style.transform = `translate(${p.x - G.geo.vw / 2}px,${p.y - G.geo.ih * .75}px) scale(1.15)`;
  el.lx = p.x - G.geo.vw / 2; el.ly = p.y - G.geo.ih * .75;
  previewAt(p);
});
function endDrag(e) {
  if (!drag) return;
  if (e.pointerId !== drag.id) return false;
  const d = drag; drag = null;
  if (!G || (d.owner && d.owner !== G)) return false;
  clearDestination();
  const p = bxy(e);
  const grabbed = d.it && els.get(d.it.id);
  if (G.sel && !liveFrontItem(G.sel)) { grabbed?.classList.remove('drag'); clearSel(); render(); return false; }
  if (d.it && !liveFrontItem(grabbed, d.it)) { grabbed?.classList.remove('drag'); render(); return false; }
  if (d.moved) {
    grabbed.classList.remove('drag');
    if (placeProduct(grabbed, p, true)) return true;
    render(); return false;
  }
  // toque
  if (grabbed && (!G.sel || moveCoordinate(G.sel.shelf) === moveCoordinate(grabbed.shelf))) {
    if (G.sel === grabbed) { clearSel(); LOG('soltar_mal', { modo: 'toque', de: grabbed.shelf, a: grabbed.shelf, motivo: 'mismo' }); return; }
    selectProduct(grabbed, 'toque');
    return;
  }
  if (G.sel) return placeProduct(G.sel, p, false);
}
$('#board').addEventListener('pointerup', endDrag);
// Si el arrastre se corta (clic derecho, menú contextual, cambio de ventana), el producto vuelve a su lugar.
function cancelDrag() {
  if (!drag) return;
  const d = drag; drag = null;
  if (d.owner && d.owner !== G) return;
  clearDestination();
  if (d.moved && d.it) { const el = els.get(d.it.id); if (el) el.classList.remove('drag'); LOG('soltar_mal', { modo: 'arrastre', motivo: 'cortado' }); }
  render();
}
$('#board').addEventListener('pointercancel', cancelDrag);
$('#board').addEventListener('lostpointercapture', cancelDrag);
$('#app').addEventListener('contextmenu', e => { e.preventDefault(); cancelDrag(); });
addEventListener('blur', cancelDrag);
function clearSel() {
  clearDestination();
  if (!G || !G.sel) return;
  if (G.hintShown) clearHint();
  G.sel.classList.remove('sel'); G.sel = null; 
}
// Al tomar la ficha señalada, dejá el hueco marcado para el segundo toque.
function hintSelection(el) {
  if (!G.hintShown || !el.classList.contains('paid-hint-origin')) return clearHint();
  document.querySelectorAll('#board .hand').forEach(e => e.remove());
}

/* ---------- movidas y resolución ---------- */
// Solo se bloquean los estantes que se están resolviendo (trío o capa que pasa adelante).
// El resto de la góndola se puede seguir usando durante la animación.
// una venta: 3 iguales, o 2 iguales y un caramelo (regla en KE.sale)
const isTrio = x => cnt(x.f) === 3 && !!KE.sale(x.f.map(it => it.t));
const needsResolve = x => isTrio(x) || (cnt(x.f) === 0 && x.b.length > 0);
function doMove(a, sa, b, sb, how, expectedIt) {
  if (G?.resumeReplay && how!=='resume') return false;
  if (!G || G.over || G.cuenta || (how !== 'resume' && (G.finishing || CLOCK.expired(G))) || (typeof document !== 'undefined' && document.hidden)) return false;
  [a, sa, b, sb] = [a, sa, b, sb].map(moveCoordinate);
  if ([a, sa, b, sb].some(value => value === null) || a === b || sa > 2 || sb > 2) return false;
  const source = G.sh[a], target = G.sh[b], item = source?.f[sa];
  if (!source || !target || !movable(item) || target.f[sb] !== null || (expectedIt && item !== expectedIt) ||
    source.k > G.m || target.k > G.m || G.lock.has(a) || G.lock.has(b)) return false;
  const held = how === 'drag' && expectedIt === item && G.sel?.it === item;
  if (how !== 'resume' && ((source.belt && !held && !cartVisible(a)) || (target.belt && !cartVisible(b)))) return false;
  if (typeof RESUME !== 'undefined' && (!RESUME.guard(G) || !RESUME.beforeMove(G,[a,sa,b,sb]))) return false;
  if (G.mode === 'tut' && !TUT.allow(a, sa, b)) { clearSel(); render(); return false; }
  if (G.dailyAttempt && !DIA.beforeMove(G,[a,sa,b,sb])) return false;
  G.dismissTouch?.();
  clearHint();
  // La última jugada se evalúa al soltar el producto. No se descuenta
  // el vuelo de las piezas ni el cierre de caja si el objetivo está cumplido.
  G.lastPlayMs = G.elapsedMs;
  if (G.mode !== 'tut' && !G.lock.size) {
    const projected = compact();
    KE.move(projected, a, sa, b, sb);
    G.finishing = KE.solved(projected);
  }
  G.paidHint = null;
  const g0 = G;
  const cause = null;
  if(cause!=null&&G.geo)layout();
  G.hist.push(snap());
  LOG('mover', { a, sa, b, sb, tipo: G.sh[a].f[sa].t, estado: compact(), usados: G.used });
  const it = G.sh[a].f[sa]; G.sh[a].f[sa] = null; G.sh[b].f[sb] = it; G.used++; G.boardRevision = (G.boardRevision || 0) + 1;
  const mel = els.get(it.id); if (mel && mel.lx == null) { mel.lx = slotXY(a, sa, 0).x; mel.ly = slotXY(a, sa, 0).y; }
  CLOCK.sync(G);
  render(); FX.land(it.id); SND.play('soltar', { delay: .12 });
  const todo = [b, a].filter(i => needsResolve(G.sh[i]));
  todo.forEach(i => G.lock.add(i));
  if (todo.length) render();
  // Como en KE.move, primero se resuelve el destino. Con caramelos importa: si el origen
  // adelantara antes su fila de atrás, el vuelto podría convertir otra pieza.
  const inOrder = isTrio(target) && G.sh.some(x => [x.f, ...x.b].some(r => r.some(p => p?.t === KE.WILD)));
  let first = null;
  const settle = async i => {
    if (i === b) await wait(230);
    else if (inOrder) await first;
    if (G !== g0) return;
    await resolveShelf(i, g0, cause, i === a && isTrio(target) && !inOrder ? 500 : 0);
    if (G === g0) G.lock.delete(i);
  };
  Promise.all(todo.map(i => i === b ? first = settle(i) : settle(i))).then(() => {
    if (G !== g0) return;
    render();
    if (G.mode === 'tut') TUT.after(how);
    scheduleEnd();
  });
  return true;
}
function scheduleEnd() {
  if (!G || G.over || G.resumeReplay) return;
  if (!G.lock.size && G.mode !== 'tut') {
    G.finishing = KE.solved(compact());
    if (G.finishing) {
      G.tickAt = null;
      G.elapsedMs = G.lastPlayMs ?? G.elapsedMs;
    }
  }
  if (G?.mode === 'dia' && !G.lock.size) DIA.guardar();
  if(document.hidden)return;
  if (G && !G.lock.size) {
    if (typeof RESUME !== 'undefined') RESUME.capture(G);
  }
  const g0 = G;
  clearTimeout(G.endT);
  G.endT = setTimeout(() => { if (G === g0 && !G.over && !G.lock.size) checkEnd(); }, 240);
}
async function resolveShelf(i, g0, cause, layerDelay = 0) {
  if (G !== g0) return;
  const x = G.sh[i];
  for (;;) {
    if (G !== g0) return;
    const n = cnt(x.f);
    if (isTrio(x)) {
      const trio = x.f.slice();
      for (const it of trio) if (it.w) unwrap(it);
      if (trio.some(it => it.wasW)) await wait(260);
      if (G !== g0) return;
      const sold = KE.sale(trio.map(it => it.t));
      const usoCaramelo = sold !== KE.WILD && trio.some(it => it.t === KE.WILD);
      trio.forEach(it => els.get(it.id).classList.add('match'));
      await wait(190);
      if (G !== g0) return;
      const box = neighbors(i).some(j => G.sh[j].f.some(it => it && it.t === KE.BOX));
      SND.sale({ box });
      const venta = burst(i);
      ARTE.venta(trio, sold, i, venta);
      trio.forEach(it => { const el = els.get(it.id); el.classList.remove('match'); fijarSalida(el); el.classList.add('pop'); });
      const pts = G.L.pts || 100;   // en la Partida del día vale más si el nivel tiene mecánicas
      LOG('trio', { i, tipo: sold }); G.score += pts; G.m++; x.f = [null, null, null];
      if (G.sh.some(y => y.k && y.k === G.m)) SND.play('persiana-sube', { delay: .35 }); else if (G.sh.some(y => y.k > G.m)) SND.play('persiana-contador', { delay: .3 });
      if (G.mode !== 'av') { floatText(i, '+' + pts); SND.play('puntos', { delay: .25 }); }
      await wait(300);
      if (G !== g0) return;
      trio.forEach(it => { const el = els.get(it.id); if (el) el.remove(); els.delete(it.id); });
      // Como en KE.resolve, calcular el vuelto antes de abrir cajas o revelar capas.
      const changed = usoCaramelo ? vuelto(sold, i, g0, cause) : [];
      neighbors(i).forEach(j => G.sh[j].f.forEach(it => it && it.w && unwrap(it)));
      openBoxes(i, g0, cause);
      changed.forEach(j => resolveChanged(j, i, g0, cause));
      layerDelay = box || G.sh.some(y => y.k === G.m) ? 145 : 0;
      render();
      continue;
    }
    // pasa adelante y se puede agarrar enseguida (la animación sigue sola); solo se espera si forma una venta
    if (n === 0 && x.b.length) {
      x.f = x.b.shift();
      render();
      FX.layer(i, isTrio(x) ? Math.min(layerDelay, 145) : layerDelay);
      if (isTrio(x)) await wait(300);
      continue;
    }
    break;
  }
}
// Una venta abre las cajas de su estante y de los estantes pegados. Si un estante pegado queda con el frente vacío,
// pasa adelante lo de atrás (ese estante se bloquea mientras se resuelve, como en doMove).
function openBoxes(i, g0, cause) {
  if (G !== g0) return;
  neighbors(i).forEach(j => {
    const y = G.sh[j];
    if (!y.f.some(it => it && it.t === KE.BOX)) return;
    y.f = y.f.map(it => {
      if (!it || it.t !== KE.BOX) return it;
      const el = els.get(it.id);
      if (el) {
        fijarSalida(el); el.classList.add('boxgone'); FX.box(el);
        setTimeout(() => { if (G !== g0 || els.get(it.id) !== el) return; el.remove(); els.delete(it.id); }, 360);
      }
      return null;
    });
   
    if (j !== i && needsResolve(y) && !G.lock.has(j)) {
      G.lock.add(j);
      resolveShelf(j, g0, cause, 145).then(() => { if (G === g0) { G.lock.delete(j); render(); scheduleEnd(); } });
    }
  });
}
// Vuelto (misma regla que KE.vuelto): si un caramelo completó la venta de t y a t le quedan piezas que no alcanzan
// para un trío, esas piezas se convierten en caramelos (primero las del frente). Así el nivel nunca queda sin solución.
function vuelto(t, i, g0, cause) {
  const lug = [];
  G.sh.forEach((x, j) => x.f.forEach(it => it && it.t === t && lug.push([it, j])));
  G.sh.forEach(x => x.b.forEach(r => r.forEach(it => it && it.t === t && lug.push([it, -1]))));
  const tocados = new Set();
  const converted = lug.slice(0, lug.length % 3);
  // El aviso tampoco debe delatar un paquete cerrado, un fondo o un pliego fuera de vista.
  const visible = ([it, j]) => j >= 0 && !it.w && !(G.sh[j].k > G.m) &&
    (!G.sh[j].belt || cartVisible(j)) && !els.get(it.id)?.classList.contains('locked');
  converted.forEach(pair => {
    const [it, j] = pair;
    it.t = KE.WILD; if (j >= 0) tocados.add(j);
    LOG('vuelto', { tipo: t });
    const el = els.get(it.id);
    if (!el || !visible(pair)) return;
    showProduct(el, it);
  });
  return tocados;
}
function resolveChanged(j, i, g0, cause) {
  if (j === i || G.lock.has(j) || !needsResolve(G.sh[j])) return;
  G.lock.add(j);
  resolveShelf(j, g0, cause).then(() => { if (G === g0) { G.lock.delete(j); render(); scheduleEnd(); } });
}
function showProduct(el, it) {
  const img = el.querySelector('img');
  img.src = SPR(it.t); img.alt = nameOf(it.t); el.dataset.t = it.t;
  el.style.setProperty('--a', ANIM[it.t] || 'bob');
}
function neighbors(i) {
  if (G.sh[i].belt) return [i];
  const c = G.L.cols, out = [i], col = i % c, row = Math.floor(i / c);
  if (col > 0) out.push(i - 1); if (col < c - 1) out.push(i + 1);
  if (row > 0) out.push(i - c); if (row < G.L.rows - 1) out.push(i + c);
  return out;
}
function unwrap(it) {
  it.w = false; it.wasW = true; SND.play('envuelto-desata');
  const el = els.get(it.id); if (!el) return;
  cintaAlDia();
  const img = el.querySelector('img');
  el.classList.remove('wrapped');
  img.src = SPR(it.t); img.alt = nameOf(it.t); el.dataset.t = it.t;
  if (MOTION.reduced()) return;
  img.animate([{ transform: 'scaleX(.15) rotate(8deg)' }, { transform: 'scaleX(1.15)' }, { transform: 'scaleX(1)' }], { duration: 280, easing: 'ease-out' });
  const r = el.getBoundingClientRect(), b = $('#board').getBoundingClientRect();
  for (let k = 0; k < fxCount(6); k++) {
    const p = document.createElement('div'); p.className = 'pt'; p.style.background = '#ece4cf'; p.style.width = '10px'; p.style.height = '7px';
    p.style.left = (r.left - b.left + r.width / 2) / Z + 'px'; p.style.top = (r.top - b.top + r.height / 2) / Z + 'px'; $('#board').appendChild(p);
    const a = Math.random() * 6.28, v = 18 + Math.random() * 26;
    p.animate([{ transform: 'translate(-50%,-50%)', opacity: 1 }, { transform: `translate(${Math.cos(a) * v}px,${Math.sin(a) * v + 20}px) rotate(${Math.random() * 300}deg)`, opacity: 0 }], { duration: 650 }).onfinish = () => p.remove();
  }
}
function burst(i) { return FX.sale(i, ARTE.on()); }   // con el arte nuevo, las partículas del producto reemplazan los papelitos
function floatText(i, txt, notice = false) {
  const r = shelfRect(i), f = document.createElement('div'); f.className = 'float' + (notice ? ' notice' : ''); f.textContent = txt;
  if (notice) f.setAttribute('aria-hidden', 'true'); // El mismo mensaje se anuncia desde #gameStatus.
  f.style.left = (notice ? G.geo.W / 2 : r.x + r.w / 2) + 'px'; f.style.top = (r.y + r.h * .3) + 'px';
  if (notice) { f.style.width = Math.min(280, G.geo.W - 24) + 'px'; f.style.maxWidth = (G.geo.W - 24) + 'px'; f.style.boxSizing = 'border-box'; }
  $('#board').appendChild(f);
  if (MOTION.reduced()) { f.style.transform = 'translate(-50%,0)'; setTimeout(() => f.remove(), notice ? 2400 : 900); return; }
  f.animate([{ transform: 'translate(-50%,0) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,-14px) scale(1.1)', opacity: 1, offset: .25 },
             { transform: 'translate(-50%,-40px) scale(1)', opacity: 0 }], { duration: notice ? 2400 : 900, easing: 'ease-out' }).onfinish = () => f.remove();
}
