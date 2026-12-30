/* ---------- Inicio: Partida del día y Aventura ---------- */
const HOME = (() => {
  const lockIco = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  // la primera vez que se entra a cualquiera de los dos modos, primero se ve Cómo jugar
  const enter = fn => P.tut ? fn() : TUT.run(fn, false);
  $('#btnDia').onclick = () => {
    const status = DIA.homeStatus();
    refreshDay(status);
    if (status === 'archive') return exclusivo('Los desafíos de días anteriores son exclusivos para Asociados de Página/12.');
    if (status === 'future' || status === 'loading') return;
    if (status === 'result') return DIA.verResultado();
    if (status === 'busy') return DIA.play();
    enter(() => DIA.play());
  };
  // Aventura: la primera vez, bienvenida (AVINTRO); si todavía no practicó, Cómo jugar; después arranca el nivel 1
  $('#btnAv').onclick = () => {
    // el aviso a la App sale recién cuando Aventura se abre, después de la bienvenida y de Cómo jugar
    const abrir = fn => { P12.aventura(); fn(); };
    // sin niveles gratis por jugar: cartel de Asociate, sin entrar ni avisar a la App (regla de Santi, 23/12/2026)
    if (PROC.S.n <= PROC.MAX && !avLibre(PROC.S.n)) return exclusivo(AV_ASO);
    if (RESUME.data()) return abrir(() => PROC.map());
    if (P.avIntro) return enter(() => abrir(() => PROC.map()));
    AVINTRO(() => enter(() => abrir(() => PROC.S.n === 1 ? PROC.play() : PROC.map())));
  };
  $('#btnHome').onclick = () => show_();
  // vidriera (solo adorno, no reacciona al toque): un estante arriba y otro abajo de los botones, 4 productos al azar cada uno; cambian cada vez que se vuelve al inicio
  function vitrina() {
    const ts = Object.keys(NAMES).sort(() => Math.random() - .5).slice(0, 8);
    const it = t => `<div class="vi" data-t="${t}" style="--a:${ANIM[t] || 'bob'};--d:${(2.2 + Math.random() * 1.6).toFixed(2)}s;--l:${(-Math.random() * 3).toFixed(2)}s"><div class="bob"><img src="${SPR(t)}" alt=""></div></div>`;
    $('#vitA').innerHTML = `<div class="vrow">${ts.slice(0, 4).map(it).join('')}</div>`;
    $('#vitB').innerHTML = `<div class="vrow">${ts.slice(4).map(it).join('')}</div>`;
  }
  function refreshDay(status = DIA.homeStatus()) {
    const button = $('#btnDia');
    button.disabled = status === 'loading' || status === 'future';
    button.innerHTML = (status === 'archive' ? lockIco : '<img src="sprites/diario.webp" alt="">') + '<span>Partida del día</span>';
    $('#diaNote').textContent = status === 'future' ? 'Este desafío todavía no está disponible.' :
      status === 'archive' ? 'Solo Asociados' : '';
  }
  function refreshAdventure() {
    const n = PROC.S.n, level = Math.min(n, PROC.MAX);
    $('#avNote').textContent = n <= 1 ? '' : !avLibre(n) ? 'Desde el nivel 11: solo Asociados' :
      `Nivel ${level} · ${PROC.barrioOf(level).name}`;
  }
  function show_() {
    cancelPendingGeneration();
    vitrina();
    refreshDay();
    refreshAdventure();
    $('#modal').classList.add('off');
    show('#home');
  }
  return { show: show_, refreshDay };
})();

/* ---------- Configuración: sonido, música y Cómo jugar ---------- */
const CFG = (() => {
  function open() {
    SND.play('pausa');
    const g0 = G;
    const row = (k, v, label) => `<div class="sndrow">
      <label class="sw"><input type="checkbox" role="switch" aria-label="${label}" id="${k}On"${SND.C[k] && SND.C[v] !== 0 ? ' checked' : ''}><i aria-hidden="true"></i><span>${label}</span></label>
      <input type="range" id="${k}Vol" min="0" max="100" step="5" value="${Math.round(SND.C[v] * 100)}" aria-label="Volumen de ${label}"></div>`;
    modal(`<div class="sign"><h1>Configuración</h1></div><div class="body cfg-simple">
      <div class="snd">${row('sfx', 'vs', 'Sonidos')}${row('mus', 'vm', 'Música')}</div>
      <div class="cfg-actions">
        <button class="tag cfgbtn" id="cfgTut">Cómo jugar</button>
        <button class="tag cfgbtn" id="cfgTutAv">Cómo jugar Aventura</button>
        ${P12.prueba && DIAG.active ? '<button class="tag cfgbtn" id="cfgReset">Borrar progreso</button>' : ''}
        ${P12.prueba ? '<button class="tag cfgbtn" id="cfgDbg">Debug</button>' : ''}
        <button class="tag red cfgbtn" data-a="close">Cerrar</button>
      </div></div>`);
    $('#cfgTut').onclick = () => {
      if (G !== g0) return;
      const inGame = !!G && !$('#game').classList.contains('off');
      return TUT.help(inGame && typeof levelRuleTopic === 'function' ? levelRuleTopic() : 0);
    };
    $('#cfgTutAv').onclick = () => { if (G === g0) AVINTRO(null); };
    // Un cambio de volumen se aplica en el momento y activa el canal si estaba apagado.
    [['sfx', 'vs', .8], ['mus', 'vm', .5]].forEach(([k, volume, fallback]) => {
      const on = $('#' + k + 'On'), slider = $('#' + k + 'Vol');
      on.onchange = () => {
        if (on.checked && SND.C[volume] === 0) {
          SND.set(volume, fallback);
          slider.value = Math.round(fallback * 100);
        }
        SND.set(k, on.checked);
        if (k === 'sfx' && on.checked) SND.play('boton');
      };
      slider.oninput = () => {
        const value = Number(slider.value) / 100;
        SND.set(volume, value);
        on.checked = value > 0;
        if (SND.C[k] !== on.checked) SND.set(k, on.checked);
      };
      slider.onchange = () => { if (k === 'sfx') SND.play('soltar'); };
    });
    if (P12.prueba) {
      $('#cfgDbg').onclick = () => { $('#modal').classList.add('off'); DBGUI.abrir(); };
      if (DIAG.active) $('#cfgReset').onclick = () => DBGUI.borrar();
    }
  }
  return { open };
})();

/* ---------- Cómo jugar ----------
   Contenido restaurado desde version sin mejoras/index.html.
   Las guardas de sesión evitan que acciones anteriores afecten otra partida. */
// Sin then es una consulta desde Configuración: muestra las mismas pantallas, no guarda nada y no arranca ningún nivel.
function AVINTRO(then, k = 0) {
  const img = t => `<img src="${SPR(t)}" alt="${nameOf(t)}">`;
  const tiles = `<div class="avtiles"><span class="tag lvl done"><b>01</b></span><span class="tag lvl cur"><b>02</b></span><span class="tag lvl lock"><b>03</b></span></div>`;
  const C = [
    ['Tu kiosco', img('mate') + img('alfajor') + img('sifon'), 'Este kiosco es tuyo. Vendé todos los productos de la góndola.'],
    ['Aventura', tiles, 'Ganá un nivel y se abre el siguiente. Cada uno es un poco más difícil.'],
    ['Vidas', `<div class="vidas" style="padding:6px 0"><span class="hs">${(P12.asociado ? [0] : [0, 1, 2]).map(() => `<img src="${VIDA_IMG}" alt="" style="width:44px;height:44px">`).join('')}</span>${P12.asociado ? '<span class="num">10</span>' : ''}</div>`,
      `Tenés ${P12.asociado ? 10 : 3} vidas. Perdés 1 si se termina el tiempo, si te quedás sin lugar libre, o si salís de un nivel después de mover un producto.`],
    ['Recuperar vidas', `<div class="vidabox encarta"><div class="vh"><img src="${VIDA_IMG}" alt=""><b>${P12.asociado ? 10 : 2}</b></div><div class="vk">Vidas</div></div>`,
      'Con el comienzo de cada día, recuperás todas tus vidas.'],
    ['Obstáculos', '<div class="mini"><div class="shutter"><span class="tag">FALTAN<b>2</b>VENTAS</span></div></div>', 'Van a aparecer obstáculos, como esta persiana. Cada vez que llegue uno nuevo, te contamos cómo se pasa.']
  ];
  const [title, pic, txt] = C[k], lastOne = k === C.length - 1;
  modal(`<div class="sign"><h1>${title}</h1></div><div class="body">
    <div class="tutpic">${pic}</div><p>${txt}</p><div class="tutstep">${k + 1} / ${C.length}</div>
    <div class="btns">${then ? '' : `${k ? '<button class="tag" id="avPrev">Anterior</button>' : ''}<button class="tag" data-a="close">Volver</button>`}
    ${then || !lastOne ? `<button class="tag red" id="avNext">${lastOne ? 'Empezar' : 'Siguiente'}</button>` : ''}</div></div>`);
  const g0 = G; let advanced = false;
  if (!then && k) $('#avPrev').onclick = () => { if (G === g0) AVINTRO(then, k - 1); };
  if (!then && lastOne) return;
  $('#avNext').onclick = () => {
    if (advanced || G !== g0) return;
    advanced = true;
    if (!lastOne) return AVINTRO(then, k + 1);
    P.avIntro = true; save(); $('#modal').classList.add('off'); then();
  };
}
const TUT = (() => {
  // Atrás hay 2 sifones y el tercero está adelante en otro estante: lo de atrás no se vende solo al pasar al frente.
  const LEVEL = { n: 0, cols: 3, rows: 3, seconds: 0, title: '', tip: null, shelves: [
    { f: ['mate', 'alfajor', null], b: [['sifon', 'sifon', null]], k: 0 },
    { f: ['alfajor', null, null], b: [], k: 0 },
    { f: ['mate', null, null], b: [], k: 0 },
    { f: ['alfajor', 'mate', 'sifon'], b: [], k: 0 },
    { f: ['radio', 'radio', null], b: [], k: 0 },
    { f: [null, 'diario', null], b: [], k: 0 },
    { f: ['diario', null, null], b: [], k: 0 },
    { f: [null, null, 'radio'], b: [], k: 0 },
    { f: [null, 'diario', null], b: [], k: 0 }] };
  // Cada paso se cumple haciendo lo que pide, con cualquier producto: no hay un movimiento obligado.
  // [texto, cuándo se cumple, cómo la muestra la mano, movimiento sugerido mientras se pueda: origen, producto, destino]
  const STEPS = [
    ['Arrastrá un producto a otro estante.', e => e.how === 'drag' || e.how === 'tap', 'drag', [0, 'alfajor', 1]],
    ['También podés tocar un producto y después tocar otro estante.', e => !!e.how, 'tap', [3, 'mate', 2]],
    ['Juntá 3 productos iguales en un estante para venderlos. Cada venta suma 100 puntos.', e => e.sold, 'drag', null],
    ['Los productos oscuros están atrás. Vaciá el frente del estante para que pasen adelante.', e => e.revealed, 'drag', null],
    ['Vendé todos los productos de la góndola para ganar el nivel.', () => false, 'drag', null]
  ];
  const img = t => `<img src="${SPR(t)}" alt="${nameOf(t)}">`;
  const ICON = {
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
    hint: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/></svg>'
  };
  // [título, dibujo, texto]
  const CARDS = [
    ['Tiempo restante', '<div class="stat timer"><span class="k">Tiempo</span><span class="v">1:30</span></div>', 'El reloj arranca apenas ves la góndola. Completá el objetivo antes de que llegue a cero.'],
    ['Estrellas', `<div class="stars">${STAR(true) + STAR(true) + STAR(true)}</div>`, TUTORIAL_COPY.rules.stars],
    ['Deshacer', `<div class="ico">${ICON.undo}Deshacer</div>`, 'Tocá Deshacer para volver atrás la última jugada. El reloj conserva el tiempo que te queda.'],
    ['Pista', `<div class="ico">${ICON.hint}Pista</div>`, 'Tocá Pista para ver una jugada posible. En la Partida del día cuesta 100 puntos.'],
    ['Persiana', '<div class="mini"><div class="shutter"><span class="tag">FALTAN<b>2</b>VENTAS</span></div></div>', 'La persiana cierra un estante. Hacé las ventas que pide su cartel y se abre.'],
    ['Paquete envuelto', '<div class="swap"><img src="sprites/envuelto.webp" alt="Paquete envuelto"><img src="sprites/mate.webp" alt="Mate"></div>', 'El paquete envuelto es un producto tapado con diario. Se abre con una venta en su estante o en un estante pegado: arriba, abajo o al costado.'],
    ['Rotativa', `<div class="belt"><div class="beltbar"></div><div class="carts"><div class="cartp">${img('mate')}</div><div class="cartp">${img('alfajor')}</div><div class="cartp">${img('sifon')}</div></div></div>`, 'Ordená en los pliegos visibles. Mientras gira la rotativa, podés seguir vendiendo en los estantes fijos.'],
    ['Caja', img('caja'), 'La caja ocupa un lugar y no se mueve. Desaparece con una venta en un estante pegado: arriba, abajo o al costado.'],
    ['Caramelo', img('mate') + img('mate') + img('caramelo'), 'El caramelo no se mueve. Llevá 2 productos iguales a su estante y se venden con él.']
  ];
  // El código original conserva una tarjeta corta, aunque su comentario enumeraba dos.
  const SHORT = ['Tiempo restante'], LONG = ['Tiempo restante', 'Estrellas', 'Deshacer', 'Pista'];
  const largo = () => { try { return P12.prueba && localStorage.getItem('kiosco-tut-largo') === '1'; } catch (e) { return false; } };
  const deck = () => CARDS.filter(c => (largo() ? LONG : SHORT).includes(c[0]));
  function presentMechanics(game) {
    const level = game?.L || {}, mechs = new Set();
    for (const data of [level.mechs, level.mech]) {
      for (const key of Array.isArray(data) ? data : typeof data === 'string' ? [data] : []) if (MECH[key]) mechs.add(key);
    }
    const shelves = level.shelves || game?.sh || [];
    if (shelves.some(shelf => shelf.k > 0)) mechs.add('persiana');
    if (level.wrap?.length) mechs.add('envuelto');
    if (level.belt || game?.nb) mechs.add('rotativa');
    for (const shelf of shelves) {
      for (const item of [shelf.f || [], ...(shelf.b || [])].flat()) {
        const type = typeof item === 'string' ? item : item?.t;
        if (type === 'caja' || type === 'caramelo') mechs.add(type);
        if (item?.w) mechs.add('envuelto');
      }
    }
    return mechs;
  }
  let helpId = 0;
  // Consulta superpuesta: usa las reglas del modo y sus mecánicas, sin tocar G ni el progreso del tutorial.
  function help(page = 0) {
    const consultation = ++helpId;
    const g0 = G, current = G && !$('#game')?.classList?.contains('off') ? G : null;
    const game = current || { mode: null, L: {} };
    const av = game.mode === 'av';
    const keyed = (key, card) => [key, ...card];
    const pages = [
      ['mover', 'Cómo jugar', img('mate') + img('alfajor'), STEPS[0][0]],
      ['tocar', 'Cómo jugar', img('mate') + img('sifon'), STEPS[1][0]],
      ['venta', 'Cómo jugar', img('alfajor') + img('alfajor') + img('alfajor'), STEPS[2][0]],
      ['atras', 'Cómo jugar', rowsPic(''), STEPS[3][0]],
      ['objetivo', 'Cómo jugar', img('mate') + img('alfajor') + img('sifon'), STEPS[4][0]],
      keyed('tiempo', CARDS[0]),
      ...(av ? [keyed('estrellas', CARDS[1])] : game.mode === 'dia' ?
        [['puntaje', 'Tiempo y puntos', CARDS[0][1], TUTORIAL_COPY.rules.dailyTimeBonus]] : []),
      keyed('deshacer', CARDS[2]),
      keyed('pista', CARDS[3])
    ];
    // Sólo se ofrecen reglas especiales que existen en el nivel actual.
    const mechs = current ? presentMechanics(current) : new Set();
    mechs.forEach(m => { const card = MECH[m] && CARDS.find(c => c[0] === MECH[m].name); if (card) pages.push(keyed(m, card)); });
    const aliases = { frente: 'mover', atrás: 'atras', pistas: 'pista' };
    const requested = typeof page === 'string' ? aliases[page] || page : '';
    const k = typeof page === 'number' && Number.isFinite(page) ? Math.max(0, Math.min(pages.length - 1, Math.floor(page))) : Math.max(0, pages.findIndex(p => p[0] === requested));
    const [key, title, pic, txt] = pages[k], last = k === pages.length - 1;
    modal(`<div class="sign"><h1>${title}</h1></div><div class="body help-simple">
      <div class="tutpic">${pic}</div><p>${txt}</p><div class="tutstep">Cómo jugar · ${k + 1} / ${pages.length}</div>
      <div class="btns">${k ? '<button class="tag" id="tutHelpPrev">Anterior</button>' : ''}
      <button class="tag" id="tutHelpClose" data-a="close">Volver</button>
      ${last ? '' : '<button class="tag red" id="tutHelpNext">Siguiente</button>'}</div></div>`);
    const turn = n => { if (G === g0 && helpId === consultation && !$('#modal')?.classList?.contains('off')) help(n); };
    if ($('#tutHelpPrev')) $('#tutHelpPrev').onclick = () => turn(k - 1);
    if ($('#tutHelpNext')) $('#tutHelpNext').onclick = () => turn(k + 1);
  }
  let i = 0, onDone = null, fromCfg = false, box = null, skip = null, owner = null;
  function run(done, cfg) {
    cancelPendingGeneration();
    onDone = done; fromCfg = cfg; i = 0;
    startLevel(0, true, JSON.parse(JSON.stringify(LEVEL)), 'tut');
    owner = G;
  }
  // se llama cuando la góndola ya está dibujada
  function start() {
    if (!G || G !== owner || G.mode !== 'tut' || G.over) return;
    if (box) box.remove();
    box = document.createElement('div'); box.className = 'tutbox'; $('#game>.tips').appendChild(box);
    // La reserva se ajusta al ancho y a la fuente actuales incluso al girar la pantalla.
    box.innerHTML = '<div class="th">Cómo jugar<span></span></div><div class="paso"><p></p><p aria-hidden="true"></p></div>';
    box.querySelector('p[aria-hidden]').textContent = STEPS.reduce((a, s) => s[0].length > a.length ? s[0] : a, '');
    if (skip) skip.remove();
    skip = document.createElement('button'); skip.className = 'tag'; skip.textContent = fromCfg ? 'Cerrar' : 'Saltar';
    const g0 = G; skip.onclick = () => { if (G === g0) finish(); }; $('.bottom').appendChild(skip);
    seen = { sold: false, revealed: false }; prev = state();
    step();
    placeTips(); layout(); render(true);
    clearInterval(watch); watch = setInterval(guide, 400);
  }
  // lo que ya pasó en la góndola: hubo venta, algo de atrás pasó al frente
  let seen = { sold: false, revealed: false }, prev = null, watch = null;
  const state = () => ({ m: compact().m, backs: G.sh.reduce((a, x) => a + x.b.length, 0) });
  function step() { box.querySelector('p').textContent = STEPS[i][0]; box.querySelector('.th span').textContent = `${i + 1} / ${STEPS.length}`; clearHint(); }
  // la mano: se vuelve a mostrar sola mientras no estés moviendo nada
  function guide() {
    if (!G || G !== owner || G.mode !== 'tut' || G.over || !box || !$('#modal').classList.contains('off')) return;
    if (document.querySelector('.hand') || (drag && drag.moved) || G.lock.size) return;
    const s = STEPS[i];
    if (G.sel) {   // ya tocaste un producto: la mano toca el estante de destino
      const a = G.sel.shelf, h = findHint();
      let b = s[3] && s[3][0] === a ? s[3][2] : h && h[0] === a ? h[2] : -1;
      if (b < 0 || !G.sh[b].f.includes(null)) b = G.sh.findIndex((x, j) => j !== a && x.f.includes(null));
      if (b >= 0) showMove([a, G.sel.slot, b, freeSlot(b)], 'dest');
      return;
    }
    let mv = null;
    if (s[3]) {
      const [a, t, b] = s[3], sa = G.sh[a].f.findIndex(it => it && it.t === t);
      if (sa >= 0 && G.sh[b].f.includes(null)) mv = [a, sa, b, freeSlot(b)];
    }
    if (!mv) mv = findHint();
    if (mv) showMove(mv, s[2]);
  }
  const allow = () => true;
  function after(how) {
    if (!G || G !== owner || G.mode !== 'tut' || G.over || !prev) return;
    const now = state();
    if (now.m > prev.m) seen.sold = true;
    if (now.backs < prev.backs) seen.revealed = true;
    prev = now;
    const e = { how, sold: seen.sold, revealed: seen.revealed };
    // un paso por movimiento: cada texto se ve aunque lo que pide ya haya pasado antes (feedback 11/12)
    if (i < STEPS.length - 1 && STEPS[i][1](e)) { i++; SND.play('tutorial-ok'); step(); }
  }
  function cards(k = 0) {
    if (!G || G !== owner || G.mode !== 'tut' || G.over) return;
    if (box) { box.remove(); box = null; }
    const D = deck(), [title, pic, txt] = D[k], lastOne = k === D.length - 1;
    modal(`<div class="sign"><h1>${title}</h1></div><div class="body">
      <div class="tutpic">${pic}</div><p>${txt}</p>${D.length > 1 ? `<div class="tutstep">${k + 1} / ${D.length}</div>` : ''}
      <div class="btns">${lastOne ? '' : `<button class="tag" id="tutSkip">${fromCfg ? 'Cerrar' : 'Saltar'}</button>`}<button class="tag red" id="tutNext">${lastOne ? 'Listo' : 'Siguiente'}</button></div></div>`);
    const g0 = G; let advanced = false;
    const active = () => G === g0 && G === owner && !G.over && !advanced;
    $('#tutNext').onclick = () => { if (!active()) return; advanced = true; if (!lastOne) SND.play('tutorial-paso'); lastOne ? finish() : cards(k + 1); };
    if ($('#tutSkip')) $('#tutSkip').onclick = () => { if (!active()) return; advanced = true; finish(); };
  }
  function finish() {
    if (!G || G !== owner || G.mode !== 'tut' || G.over) return;
    clearInterval(watch);
    clearHint();
    if (box) { box.remove(); box = null; }
    if (skip) { skip.remove(); skip = null; }
    $('#modal').classList.add('off');
    P.tut = true; save();
    const fn = onDone; onDone = null; G.over = true; owner = null;
    if (fn) fn(); else HOME.show();
  }
  // Ejemplo fijo. Ninguna tarjeta muestra el contenido de un paquete ni de un estante cerrado.
  const rowsPic = extra => `<div class="filas${extra}" aria-hidden="true">${img('sifon') + img('mate') + img('sifon')}</div>`;
  const adventureCards = {
    atras: ['Productos de atrás', rowsPic(''), 'Los productos oscuros están atrás y no se pueden mover. Vaciá el frente del estante y pasan adelante. Puede haber más de una fila atrás.'],
    reverso: ['En la rotativa', rowsPic(' pliego'), 'Los pliegos también tienen productos atrás. Vaciá el frente del pliego y pasan adelante.'],
    vuelto: ['Caramelo', img('mate') + img('mate') + img('caramelo'), 'El caramelo no se mueve. Llevá dos productos iguales a su estante para venderlos. Si sobran uno o dos de ese producto, se convierten en caramelos de vuelto.']
  };
  const cardFor = key => adventureCards[key] || CARDS.find(c => c[0] === MECH[key]?.name);
  function explainMechanics(level, then) {
    const topics = presentMechanics({ L: level });
    if (G?.mode === 'av') {
      // Detectar la primera aparición en la composición real, incluso si es de otra edición.
      const behind = (level.shelves || []).filter(s => s.b?.some(row => row.some(Boolean)));
      if (behind.some(s => s.belt)) topics.add('reverso');
      else if (behind.length) topics.add('atras');
      // Una sola tarjeta para el caramelo y el vuelto, aun si el Diario ya presentó el caramelo.
      if (topics.has('caramelo') && !P.vistas.vuelto) {
        topics.delete('caramelo');
        topics.add('vuelto');
      }
    }
    const pending = [...topics].filter(m => !P.vistas[m] && cardFor(m));
    if (!pending.length) return false;
    mechCards(pending, then, mechanic => {
      if (P.vistas[mechanic]) return;
      P.vistas[mechanic] = true;
      if (mechanic === 'reverso') P.vistas.atras = true;
      if (mechanic === 'vuelto') P.vistas.caramelo = true;
      save();
    });
    return true;
  }
  // Se registra una explicación sólo al confirmar su tarjeta durante la entrada a jugar.
  function mechCards(list, then, onRead, k = 0) {
    const g0 = G, mechanic = list[k];
    const [title, pic, txt] = cardFor(mechanic), lastOne = k === list.length - 1;
    modal(`<div class="sign"><h1>${title}</h1></div><div class="body">
      <div class="tutpic">${pic}</div><p class="mech">${txt}</p>
      <div class="btns"><button class="tag red" id="tutNext">${lastOne ? 'Listo' : 'Siguiente'}</button></div></div>`);
    const next = $('#tutNext');
    let advanced = false;
    next.onclick = () => {
      if (G !== g0 || g0?.over || advanced || next !== $('#tutNext') || $('#modal')?.classList.contains('off') || $('#game')?.classList.contains('off')) return;
      advanced = true;
      onRead?.(mechanic);
      return lastOne ? then() : mechCards(list, then, onRead, k + 1);
    };
  }
  return { run, start, allow, after, cards, close: finish, largo, explainMechanics, mechCards, help };
})();

if (TEST) { buildMap(); show('#map'); }
else if (DBG.mapa || (DEBUG_SCOPE.canPreview && location.hash === '#niveles')) PROC.map();
else if (APP.app) {
  // La respuesta sólo actualiza el Diario. No cierra Configuración ni desplaza otro juego.
  DIA.cargar().then(() => HOME.refreshDay());
  HOME.show();
}
else HOME.show();
if (TEST) {
  modal(`<div class="sign"><h1>Prueba de dificultad</h1><div class="sub">Niveles ${TEST.from} a ${TEST.to}</div></div><div class="body">
    <p>Jugá los niveles en orden, como jugarías siempre.</p>
    <p>Se registra el mouse y cada jugada para ver dónde se complica.</p>
    <p>Si un nivel te cansa, tocá Saltar.</p>
    <div class="btns"><button class="tag red" id="btnStart">Empezar</button></div></div>`);
  $('#btnStart').onclick = () => { LOG('empezar'); startLevel(TEST.from); };
}
// El acceso del mapa sólo aparece en una prueba independiente de la App.
if (P12.prueba && DEBUG_SCOPE.canPreview && !TEST) {
  if (DBG.mapa) {
    $('#map .sign h1').textContent = 'Debug';
    $('#mapVidas').hidden = true;
    $('#debugLevelForm').hidden = $('#debugNote').hidden = false;
    const input = $('#debugLevel'), note = $('#debugNote'), hint = note.textContent;
    input.max = PROC.MAX;
    input.oninput = () => {
      const level = CAMPAIGN.get(input.valueAsNumber);
      if (!level) { note.textContent = hint; return; }
      const items = level.shelves.flatMap(sh => [sh.f, ...sh.b]).flat().filter(t => t && t !== KE.BOX);
      note.textContent = `${level.shelves.length} estantes · ${items.length} productos · ${CLOCK.format(level.seconds)}`;
    };
    $('#debugLevelForm').onsubmit = event => {
      event.preventDefault();
      const n = input.valueAsNumber;
      if (Number.isInteger(n) && n >= 1 && n <= PROC.MAX) PROC.replay(n);
    };
    $('#exitMapDebug').onclick = $('#btnHome').onclick = DEBUG_SCOPE.switchMap;
    $('#btnHome').setAttribute('aria-label', 'Volver al mapa normal');
  } else {
    $('#mapDebug').hidden = false;
    $('#mapDebug').onclick = DEBUG_SCOPE.switchMap;
  }
}

/* ---------- Panel Debug ----------
   Pedido de Joaco (Slack, 09/12/2026). Solo existe en la prueba (PC, GitHub Pages, HTML único abierto como archivo).
   Se abre con la tecla `; ?debug=1 muestra la pestaña de desarrollo. */
const DBGUI = (() => {
  if (!P12.prueba) return { abrir() {} };
  const NOMBRE = { aso: 'Asociado', free: 'Free (con sesión)', out: 'Deslogueado' };
  const root = document.createElement('div'); root.id = 'dbg'; root.hidden = true;
  const b = (id, txt) => `<button id="d_${id}">${txt}</button>`;
  root.innerHTML = `<div class="dh"><b>DEBUG</b><button id="d_x">Cerrar</button></div>
    <pre id="d_info"></pre>
    <details open><summary>Entorno de pruebas</summary>
      <p>Los cambios de Debug se prueban en datos aislados. Entrar o salir recarga el juego.</p>
      <div class="dr">${b('sandbox', 'Entrar a pruebas aisladas')}${b('exitSandbox', 'Volver al progreso real')}</div></details>
    <details open><summary>Cuenta (recarga el juego)</summary><div class="dr">${b('c_aso', 'Asociado')}${b('c_free', 'Free')}${b('c_out', 'Deslogueado')}</div></details>
    <details open><summary>Niveles de Aventura</summary>
      <div class="dr">${b('todos', '')}</div>
      <div class="dr"><input id="d_n" type="number" min="1" max="${PROC.MAX}" value="1" inputmode="numeric" aria-label="Número de nivel">${b('ir', 'Ir al nivel')}${b('jugar', 'Jugar nivel')}</div>
      <div class="dr">${b('e3', '3★ a los anteriores')}${b('e0', 'Borrar estrellas')}</div></details>
    <details open><summary>Vidas y reloj</summary>
      <div class="dr"><span>Poner</span>${b('v0', '0')}${b('v1', '1')}${b('v3', '3')}${b('vmax', 'Llenar')}</div>
      <div class="dr">${b('vinf', '')}${b('vcong', '')}${b('vadel', 'Recuperar vidas ya')}</div></details>
    <details open><summary>Nivel en curso</summary>
      <div class="dr"><span>Segundos</span>${b('m-3', '−3')}${b('m+3', '+3')}${b('m+10', '+10')}</div>
      <div class="dr">${b('hint', 'Pistas +1')}${b('undo', 'Deshacer +3')}${b('pts', 'Puntos +500')}</div>
      <div class="dr"><span>Victoria sintética</span>${b('g0', '0★')}${b('g1', '1★')}${b('g2', '2★')}${b('g3', '3★')}</div>
      <div class="dr"><span>Derrota sintética</span>${b('perder', 'Sin tiempo')}${b('stuck', 'Sin lugar libre')}${b('quit', 'Abandono')}</div>
      <div class="dr">${b('retry', 'Reiniciar sin cobrar vida')}</div></details>
    <details><summary>Diagnóstico reproducible</summary>
      <p>Exporta el tablero base y las acciones, sin datos de cuenta. El replay verifica reglas y movimientos con el motor actual. Una victoria sintética no acredita una solución.</p>
      <div class="dr">${b('checkTrace', 'Verificar partida')}${b('exportTrace', 'Descargar diagnóstico JSON')}</div>
      <label for="d_diagJSON">Pegar un diagnóstico JSON para verificar</label>
      <textarea id="d_diagJSON" rows="4" maxlength="${DIAG.maxText}" spellcheck="false"></textarea>
      <div class="dr">${b('verifyTrace', 'Verificar JSON')}</div>
      <pre id="d_diagStatus" role="status" aria-live="polite"></pre></details>
    <details><summary>Partida del día</summary>
      <div class="dr">${b('dreset', 'Reiniciar partidas de hoy')}${b('dadapt', '')}${b('drec', 'Borrar récords')}</div></details>
    ${ADS ? `<details><summary>Anuncios</summary>
      <div class="dr">${b('adr', '')}${b('adreset', 'Reiniciar contador de hoy')}</div></details>` : ''}
    <details><summary>Pantallas y datos</summary>
      <div class="dr">${b('tut', 'Ver Cómo jugar')}${b('tutlen', '')}${b('olvidar', 'Olvidar tutoriales')}</div>
      <div class="dr">${b('perfil', 'Perfil del jugador')}${b('borrar', 'Borrar progreso')}</div></details>`;
  const tab = document.createElement('button'); tab.id = 'dbgTab'; tab.textContent = 'DEBUG';
  const showDebugTab = !DBG.mapa && ((typeof TEST !== 'undefined' && !!TEST) || DIAG.active || (typeof location !== 'undefined' && /[?&]debug(?:[=&]|$)/.test(location.search)));
  tab.hidden = !showDebugTab;
  tab.setAttribute('aria-label', 'Abrir el panel Debug');
  document.body.append(root, tab);

  const D = id => document.getElementById('d_' + id);
  const juego = () => !$('#game').classList.contains('off');
  const act = () => !!G && !G.over && juego() && (G.mode === 'av' || G.mode === 'dia');
  const num = () => Math.max(1, Math.min(PROC.MAX, Math.round(+$('#d_n').value) || 1));
  const visible = id => !$(id).classList.contains('off');
  const redibujar = () => { if (visible('#map')) PROC.map(); else if (visible('#home')) HOME.show(); };
  const lsGet = k => { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } };
  const lsFlip = k => { try { localStorage.setItem(k, lsGet(k) ? '0' : '1'); } catch (e) {} };
  const SN = v => v ? 'SÍ' : 'NO';

  // cambia el tipo de cuenta y recarga el juego (una pestaña recargada en pleno nivel de Aventura cobraría 1 vida: acá no)
  function cuenta(c) {
    VIDAS.sinCobro();
    try { localStorage.setItem('kiosco-cuenta-prueba', c); localStorage.removeItem('kiosco-asociado-prueba'); sessionStorage.setItem('kiosco-dbg-abierto', '1'); } catch (e) {}
    const u = new URL(location.href); ['asociado', 'cuenta'].forEach(k => u.searchParams.delete(k));
    location.replace(u.href);
  }
  const beginForcedDaily = () => { if (G.mode === 'dia' && !DIA.started()) DIA.begin(); };
  const ganar = k => { if (!act() || !DIAG.active) return; beginForcedDaily(); DIAG.record('force-win', { stars: k }); DBG.forceStars = k; try { win(); } finally { DBG.forceStars = null; } };
  const perder = reason => { if (act() && DIAG.active) { beginForcedDaily(); DIAG.record('force-loss', { reason }); G.cont = true; perderNivel(reason); } };
  const changeTime = k => {
    if (!act()) return;
    CLOCK.sync(G);
    const seconds = Math.min(3600, Math.max(Math.ceil(G.elapsedMs/1000) + 1, G.L.seconds + k));
    DIAG.record('adjust', { field: 'seconds', value: seconds });
    G.L = { ...G.L, seconds, baseSeconds: Math.min(seconds, G.L.baseSeconds || G.L.seconds) }; hud();
  };
  const adjust = (field, extra) => { if (act()) { DIAG.record('adjust', { field, value: G[field] + extra }); G[field] += extra; hud(); } };
  function diagnosticStatus(v) {
    $('#d_diagStatus').textContent = (v.ok ? `Replay lógico verificado · ${v.steps} acciones · ${v.remaining} s restantes` : 'No verificado: ' + (v.errors || []).join('; ')) +
      (v.solution ? '\nSolución desde la base exportada, dentro del presupuesto.' : '') + (v.notes?.length ? '\n' + v.notes.join('\n') : '');
  }
  const ACC = {
    sandbox: () => DIAG.ensureSandbox(), exitSandbox: () => DIAG.exitSandbox(),
    checkTrace: () => diagnosticStatus(DIAG.verify(DIAG.data())),
    exportTrace: () => diagnosticStatus(DIAG.download()),
    verifyTrace: () => { try { diagnosticStatus(DIAG.importJSON($('#d_diagJSON').value).verification); } catch (error) { diagnosticStatus({ ok: false, errors: [error.message] }); } },
    c_aso: () => cuenta('aso'), c_free: () => cuenta('free'), c_out: () => cuenta('out'),
    todos: () => { DBG.toggle('todos'); if (visible('#map')) PROC.map(); },
    ir: () => { PROC.ir(num()); redibujar(); },
    jugar: () => { VIDAS.sinCobro(); DBG.libre = true; try { PROC.replay(num()); } finally { DBG.libre = false; } },
    e3: () => { PROC.estrellas(3); redibujar(); }, e0: () => { PROC.estrellas(0); redibujar(); },
    v0: () => VIDAS.poner(0), v1: () => VIDAS.poner(1), v3: () => VIDAS.poner(3), vmax: () => VIDAS.poner(99),
    vinf: () => DBG.toggle('vidasInf'), vcong: () => DBG.toggle('congelar'), vadel: () => VIDAS.adelantar(),
    'm-3': () => changeTime(-3), 'm+3': () => changeTime(3), 'm+10': () => changeTime(10),
    hint: () => adjust('hints', 1), undo: () => adjust('undos', 3), pts: () => adjust('score', 500),
    g0: () => ganar(0), g1: () => ganar(1), g2: () => ganar(2), g3: () => ganar(3),
    perder: () => perder('time'), stuck: () => perder('stuck'), quit: () => perder('quit'),
    retry: () => { if (G && juego() && G.mode === 'av') { VIDAS.sinCobro(); startLevel(G.n, true, G.L, 'av'); } },
    dreset: () => { DIA.reset(); redibujar(); },
    dadapt: () => { lsFlip('kiosco-dia-adapt'); DIA.reset(); redibujar(); },
    drec: () => DIA.resetRecords(),
    adr: () => DBG.toggle('adRapido'),
    adreset: () => { try { localStorage.removeItem('kiosco-anuncios'); } catch (e) {} },
    tut: () => { CFG.open(); $('#cfgTut').click(); },
    tutlen: () => lsFlip('kiosco-tut-largo'),
    olvidar: () => { P.tut = false; P.avIntro = false; P.vistas = {}; save(); },
    perfil: () => {
      const F = PERFIL.F, d = F.dias[APP.hoy()] || { s: 0, g: 0, p: 0, e: 0, sv: 0 };
      const h = F.horas.indexOf(Math.max(...F.horas));
      const fila = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
      modal(`<div class="sign"><h1>Perfil del jugador</h1><div class="sub">Debug</div></div><div class="body"><div class="semana">
        ${fila('Riesgo de abandono', Math.round(PERFIL.riesgo() * 100) + ' %')}
        ${fila('Vidas', VIDAS.n)}
        ${fila('Sesiones', F.sesiones)}
        ${fila('Hora en que más juega', F.sesiones ? h + ' h' : '-')}
        ${fila('Hoy: minutos jugando', Math.round(d.s / 60))}
        ${fila('Hoy: ganados / perdidos', d.g + ' / ' + d.p)}
        ${fila('Hoy: veces sin vidas', d.sv)}
        ${fila('Minutos para volver sin vidas', F.esperas.length ? F.esperas.join(', ') : '-')}
        ${fila('Derrotas seguidas (nivel actual)', PROC.S.fails)}
        ${fila('Habilidad (D) / esfuerzo (effP)', PROC.S.D.toFixed(2) + ' / ' + PROC.S.effP.toFixed(2))}
        ${fila('Racha', PERFIL.racha() + ' días')}
        ${fila('Invitaciones vistas / cerradas', F.ofertas + ' / ' + F.ofertasCerradas)}
        ${fila('Toques en Asociate', F.asociate)}
        </div><div class="btns"><button class="tag red" data-a="close">Cerrar</button></div></div>`);
    },
    borrar: () => {
      modal(`<div class="sign"><h1>¿Borrar progreso de prueba?</h1></div><div class="body">
        <p>Se borran los niveles y estrellas de Aventura, las partidas de hoy y los mejores puntajes del entorno de pruebas. Cómo jugar vuelve a aparecer. No se puede deshacer.</p>
        <div class="btns"><button class="tag" data-a="close">Cancelar</button><button class="tag red" id="dbgResetOk">Borrar</button></div></div>`);
      const confirm = $('#dbgResetOk');
      confirm.onclick = () => {
        if (!P12.prueba || !DIAG.active || confirm.disabled || confirm.isConnected === false || $('#modal').classList.contains('off')) return;
        confirm.disabled = true;
        PROC.reset(); P.best = {}; P.open = 1; P.tut = false; P.avIntro = false; P.vistas = {}; save();
        if (P12.prueba) { DIA.reset(); DIA.resetRecords(); VIDAS.reset(); PERFIL.reset(); try { localStorage.removeItem('kiosco-anuncios'); } catch (e) {} }
        $('#modal').classList.add('off'); HOME.show();
      };
    }
  };
  const beltLabels = { none: 'sin rotativa', manual: 'manual', automatic: 'automática' };
  const hintLabels = { shown: 'mostrada', budget: 'margen insuficiente', 'no-route': 'sin ruta hallada para este tablero',
    'invalid-route': 'ruta sin validar', 'not-ready': 'tablero aún sin geometría', 'not-visible': 'extremos fuera de vista',
    'belt-timeout': 'se agotó la espera de la rotativa', 'worker-unavailable': 'Worker no disponible', 'worker-error': 'falló el Worker',
    'worker-timeout': 'se agotó el tiempo de búsqueda', stale: 'cambió el estado de la partida', cancelled: 'cancelada', presentation: 'no se pudieron marcar los extremos' };
  function refrescar() {
    if (root.hidden) return;
    const aso = P12.asociado, n = VIDAS.n, S = PROC.S, ad = AD.hoy();
    const estr = Object.values(S.done).reduce((a, x) => a + x, 0);
    const hint = DIAG.lastHint?.();
    $('#d_info').textContent = [
      DIAG.active ? 'PRUEBAS AISLADAS · no cambia el progreso ni los récords reales; sin envíos a la App.' : 'PROGRESO REAL · entrá al entorno aislado para usar las acciones de prueba.',
      `Cuenta: ${NOMBRE[P12.cuenta]}`,
      `Vidas: ${n}/${aso ? VIDAS.MAXA : VIDAS.MAXN}${DBG.vidasInf ? ' (infinitas)' : ''}${n < (aso ? VIDAS.MAXA : VIDAS.MAXN) ? ' · Se recargan en ' + VIDAS.reloj() : ''}${DBG.congelar ? ' · reloj congelado' : ''}`,
      `Aventura: nivel ${S.n} · ${estr} estrellas${DBG.todos ? ' · todos abiertos' : ''}`,
      act() ? `En juego: ${G.mode === 'av' ? 'Aventura' : 'Partida del día'}${G.mode === 'av' ? ' ' + G.n : ''} · tiempo ${CLOCK.format(CLOCK.left(G))} · pistas ${G.hints} · deshacer ${G.undos} · puntos ${G.score}` : 'En juego: nada',
      ...(G ? [`Nivel: ${G.L.levelId || G.n} · semilla ${G.L.seed ?? 'no disponible'} · catálogo ${G.L.campaignVersion ?? 'legacy'} · generador ${G.L.generatorVersion ?? 'legacy'} · reglas ${G.L.rulesVersion || PROC.versionInfo().rulesVersion} · diario ${G.L.ver || PROC.versionInfo().dailyVersion}`] : []),
      ...(G && DIAG.beltMode ? [`Rotativa: ${beltLabels[DIAG.beltMode(G)]}`] : []),
      ...(hint ? [`${hint.repeat ? 'Repetición de pista' : 'Pista'}: ${hintLabels[hint.reason]} · ${beltLabels[hint.belt]}`] : []),
      ...(ADS ? [`Anuncios vistos hoy: ${ad.vistos}`] : [])].join('\n');
    ['aso', 'free', 'out'].forEach(c => $('#d_c_' + c).classList.toggle('on', P12.cuenta === c));
    const t = (id, txt, on) => { const e = D(id); e.textContent = txt; e.classList.toggle('on', on); };
    t('todos', 'Todos los niveles abiertos: ' + SN(DBG.todos), DBG.todos);
    t('vinf', 'Vidas infinitas: ' + SN(DBG.vidasInf), DBG.vidasInf);
    t('vcong', 'Reloj de vidas congelado: ' + SN(DBG.congelar), DBG.congelar);
    if (ADS) t('adr', 'Anuncios de 1 s: ' + SN(DBG.adRapido), DBG.adRapido);
    t('dadapt', 'Partida del día: ' + (DIA.adapt() ? 'adaptativa' : 'fija'), DIA.adapt());
    t('tutlen', 'Cómo jugar: ' + (TUT.largo() ? 'largo' : 'corto'), TUT.largo());
    ['m-3', 'm+3', 'm+10', 'hint', 'undo', 'pts', 'g0', 'g1', 'g2', 'g3', 'perder', 'stuck', 'quit'].forEach(k => D(k).disabled = !act());
    $('#d_retry').disabled = !(G && juego() && G.mode === 'av');
    D('sandbox').hidden = DIAG.active; D('exitSandbox').hidden = !DIAG.active;
    D('checkTrace').disabled = D('exportTrace').disabled = !G;
  }
  root.addEventListener('click', ev => {
    const e = ev.target.closest('button'); if (!e) return;
    if (e.id === 'd_x') return cerrar();
    const key = e.id.slice(2), f = ACC[key];
    const readOnly = ['perfil', 'checkTrace', 'exportTrace', 'verifyTrace', 'sandbox', 'exitSandbox'];
    if (f) { if (!readOnly.includes(key) && !DIAG.ensureSandbox()) return; f(); refrescar(); }
  });
  function abrir() { root.hidden = false; tab.hidden = true; try { sessionStorage.setItem('kiosco-dbg-abierto', '1'); } catch (e) {} refrescar(); $('#d_n').focus({ preventScroll: true }); }
  function cerrar() {
    root.hidden = true; tab.hidden = !showDebugTab;
    try { sessionStorage.removeItem('kiosco-dbg-abierto'); } catch (e) {}
    UI_FOCUS.sync();
    if ($('#modal').classList.contains('off') && $('#ad').classList.contains('off')) {
      const target = showDebugTab ? tab : document.querySelector('.screen:not(.off) .cfg');
      target?.focus({ preventScroll: true });
    }
  }
  tab.onclick = abrir;
  document.addEventListener('keydown', ev => {
    if (ev.key !== '`' || /^(INPUT|TEXTAREA)$/.test((ev.target || {}).tagName || '')) return;
    root.hidden ? abrir() : cerrar();
  });
  setInterval(refrescar, 500);
  try { if (sessionStorage.getItem('kiosco-dbg-abierto')) abrir(); } catch (e) {}
  return { abrir, cerrar, borrar() { if (DIAG.active) ACC.borrar(); } };
})();

window.__kiosco = { CLOCK, starsFor, DBG, DBGUI, VIDAS, ACCESS, MOTION, CAMPAIGN, DIAG, SND, JOURNEY, RESUME,
  BELT: typeof BELT === 'undefined' ? null : BELT,
  get G() { return G; }, get proc() { return PROC.S; }, PROC, DIA, TUT, HOME, P12, APP, get P() { return P; }, relayout() { layout(); render(true); }, doMove, undo, startLevel, compact, shelfAt, isOpen, freeSlot, shelfRect };
})();
