/* Medición voluntaria de entradas reales. El juego ya registró sus handlers.
   Observamos el estado antes y después del gesto sin interceptarlo, llamar al
   reloj ni guardar coordenadas, tablero, fechas o identificadores de cuenta. */
(() => {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
  const api = window.__kiosco, q = new URLSearchParams(location.search);
  const debug = document.getElementById('dbg');
  if (!api?.P12?.prueba || !debug || api.APP.app || api.APP.enIframe ||
      /[?&]prueba/.test(location.search) || q.has('userId') || q.has('date')) return;
  const board = document.getElementById('board'), game = document.getElementById('game');
  const modal = document.getElementById('modal'), ad = document.getElementById('ad');
  const section = document.createElement('details');
  const reaction = typeof REACTION_TEST !== 'undefined';
  section.innerHTML = '<summary>Medir tiempos</summary>' +
    '<p>Prueba voluntaria. Estima cuánto tardás en elegir y colocar productos. Registra tiempos y errores de Aventura y del Diario sin datos de cuenta.</p>' +
    '<p>Solo en esta pestaña y sin envíos. Exportá antes de recargar o cerrar. Para medir el primer vistazo, iniciá antes de abrir el nivel. Volvé por Configuración → Debug.</p>' +
    '<div class="dr"><button id="studyStart">Iniciar medición</button><button id="studyStop">Detener</button>' +
    '<button id="studyExport">Exportar JSON</button><button id="studyClear">Borrar muestras</button></div>' +
    '<p id="studyStatus" role="status"></p>' +
    (reaction ? '<div class="dr"><button id="studyReaction">Probar reacción visual</button></div>' : '');
  debug.querySelector('details').after(section);
  const control = key => document.getElementById('study'+key);
  if (reaction) control('Reaction').onclick = () => REACTION_TEST.open();
  const automatic = !!navigator.webdriver || q.has('bot');
  const now = () => Math.round(performance.now());
  const samples = [];
  let active = false, frame = 0, lastFrame = null, focused = true;
  let owner = null, attempt = 0, used = 0, revision = 0, hints = 0, assisted = false;
  let start = null, first = false, look = null, lastDestination = null;
  let gesture = null, pick = null, errors = 0, cancels = 0, animation = false;

  function status() {
    control('Start').disabled = active || automatic;
    control('Stop').disabled = !active;
    control('Export').disabled = !samples.length;
    control('Clear').disabled = !samples.length && !active;
    control('Status').textContent = automatic ? 'Medición de partidas desactivada en automatización.' :
      (active ? 'Midiendo' : 'Detenida') + ' · ' + samples.length + (samples.length===1 ? ' jugada registrada' : ' jugadas registradas');
  }
  function reset() {
    if (start !== null) first = false;
    start = look = gesture = pick = null;
    lastDestination = null; animation = false;
    errors = cancels = 0;
  }
  function open(t) {
    const g = api.G;
    if (g !== owner) {
      reset();
      owner = g;
      first = !!g && !g.used && !g.resumeReplay;
      assisted = false;
      if (g) {
        if (g.mode==='av' || g.mode==='dia') attempt++;
        used = g.used; revision = g.boardRevision; hints = g.hints;
      }
    }
    if (!g || (g.mode!=='av' && g.mode!=='dia')) return false;
    // Una acción sin gesto confiable (bot, Deshacer o restauración) nunca
    // genera una medición ni se usa como inicio de un intervalo entre jugadas.
    if (used !== g.used || revision !== g.boardRevision) {
      reset(); first = assisted = false;
      used = g.used; revision = g.boardRevision;
    }
    if (g.hintPending || g.hintShown || g.hintHold || g.hints < hints ||
        (g.mode==='av' && g.n===1 && !g.used && board.querySelector('.hint,.hintdest,.hand'))) assisted = true;
    hints = g.hints;
    if (assisted || document.hidden || !focused || !debug.hidden ||
        game.classList.contains('off') || !modal.classList.contains('off') || !ad.classList.contains('off') ||
        !g.geo || g.cuenta || g.over || g.resultHandled || g.finishing || g.resumeReplay) {
      if (start !== null) reset();
      return false;
    }
    if (start===null) start=t;
    // Las ventas sólo bloquean algunos estantes. Se puede seguir jugando en
    // los demás. Señalar el solapamiento para poder filtrar esos intervalos.
    if (g.lock?.size) animation=true;
    return true;
  }
  function update() {
    if (!active) return;
    const t=now();
    if (lastFrame!==null && t-lastFrame>1000) reset();
    lastFrame=t;
    open(t);
    frame=requestAnimationFrame(update);
  }
  function interrupt() { focused=false; reset(); }
  function resume() { focused=document.hasFocus(); lastFrame=null; }
  function visibility() { if (document.hidden) interrupt(); else resume(); }
  function down(e) {
    if (!e.isTrusted || e.button!==0 || e.isPrimary===false || gesture) return;
    const t=now();
    if (!open(t)) return;
    if (first && look===null) look=t-start;
    gesture = { id:e.pointerId, down:t, type:['mouse','touch','pen'].includes(e.pointerType)?e.pointerType:'otro',
      previous:owner.sel, dragAt:null, up:null };
  }
  function move(e) {
    if (gesture && gesture.id===e.pointerId && e.isTrusted && gesture.dragAt===null &&
        owner.sel?.classList.contains('drag')) gesture.dragAt=now();
  }
  function releasing(e) {
    if (!gesture || gesture.id!==e.pointerId || !e.isTrusted) return;
    const t=now();
    if (!open(t) || !gesture) return;
    gesture.up=t;
    if (!owner.sel) return;
    // La rotativa puede haber cambiado desde la selección. Contar justo
    // antes de que endDrag coloque la pieza, con la misma regla del tablero.
    gesture.front=0;
    for (let i=0; i<owner.sh.length; i++) {
      if (api.isOpen(i)) for (const item of owner.sh[i].f) if (item) gesture.front++;
    }
    gesture.origin=Number(owner.sel.shelf);
    gesture.item=owner.sel.it;
  }
  function released(e) {
    const x=gesture;
    if (!x || x.id!==e.pointerId || !e.isTrusted || x.up===null || owner!==api.G) return;
    gesture=null;
    const g=owner, dragged=x.dragAt!==null;
    if (g.used===used) {
      if (dragged) { errors++; pick=null; }
      else if (g.sel && g.sel!==x.previous) {
        if (x.previous) cancels++;
        pick={el:g.sel, down:x.down, selected:x.up, type:x.type};
      } else if (x.previous && !g.sel) { cancels++; pick=null; }
      else errors++;
      return;
    }
    const source = dragged ? {down:x.down,selected:x.dragAt,type:x.type} :
      pick && pick.el===x.previous ? pick : null;
    if (g.used!==used+1 || !source || !x.item) { reset(); return; }
    // La venta se anima después. El producto recién depositado todavía está
    // en el frente. El JSON no guarda ubicaciones ni productos.
    const destination = g.sh.findIndex(shelf => shelf.f.includes(x.item));
    if (destination < 0) { reset(); return; }
    const sale = window.KE.sale(g.sh[destination].f.map(item=>item?.t));
    samples.push({
      intento:attempt, modo:g.mode, nivel:g.mode==='av' ? g.n : null, estantes:g.sh.length,
      piezasFrente:x.front, ventaDirecta:!!sale,
      reutilizaDestino:lastDestination===null ? null : x.origin===lastDestination || destination===lastDestination,
      entrada:source.type, gesto:dragged ? 'arrastre' : 'toques', primerVistazoMs:look,
      busquedaMs:source.down-start, seleccionMs:source.selected-source.down,
      colocacionMs:x.up-source.selected, intervaloMs:lastDestination===null ? null : x.up-start,
      errores:errors, deselecciones:cancels, conAnimacion:animation
    });
    used=g.used; revision=g.boardRevision;
    reset(); start=x.up; lastDestination=destination;
    status();
  }
  function cancel(e) { if (gesture?.id===e.pointerId) reset(); }
  const events = [
    [board,'pointerdown',down,true], [board,'pointermove',move], [board,'pointerup',releasing,true],
    [board,'pointerup',released], [board,'pointercancel',cancel], [board,'lostpointercapture',cancel],
    [window,'blur',interrupt], [window,'focus',resume], [window,'pagehide',interrupt],
    [window,'pageshow',resume], [document,'visibilitychange',visibility]
  ];
  function recording(on) {
    if (active===on || automatic) return;
    active=on;
    for (const [target,name,fn,capture=false] of events) {
      if (on) target.addEventListener(name,fn,{capture,passive:true});
      else target.removeEventListener(name,fn,capture);
    }
    reset(); owner=null; first=false;
    if (on) {
      resume(); update();
      first=false; // No se observó la aparición de un nivel ya abierto.
    } else cancelAnimationFrame(frame);
    status();
  }
  control('Start').onclick=()=>recording(true);
  control('Stop').onclick=()=>recording(false);
  control('Clear').onclick=()=>{
    recording(false); samples.length=0; attempt=0; status();
  };
  control('Export').onclick=()=>{
    if (!samples.length) return;
    const report = {
      formato:'kiosco-tiempos-v1', campana:api.CAMPAIGN.version,
      metodo:'Tiempos de interacción en milisegundos. No miden directamente la mirada ni el pensamiento.',
      piezasFrente:'Lugares ocupados al frente de estantes abiertos y visibles justo antes de entregar.',
      ventaDirecta:'La entrega completa una venta en el estante de destino.',
      reutilizaDestino:'Se retira o coloca en el destino anterior. Null sin intervalo válido.',
      primerVistazoMs:'Desde el tablero jugable hasta el primer contacto. Null si no se observó el comienzo sin interrupciones.',
      busquedaMs:'Desde la entrega anterior o la habilitación del tablero hasta tocar el origen de la jugada aceptada.',
      seleccionMs:'Desde el contacto hasta seleccionar al soltar o iniciar un arrastre.',
      colocacionMs:'Desde la selección hasta soltar en el destino.',
      intervaloMs:'Entre dos entregas válidas consecutivas. Null si se interrumpió la observación o es la primera.',
      errores:'Gestos sin selección ni colocación válidas en el tramo. Las deselecciones se cuentan aparte.',
      conAnimacion:'Se observó algún estante resolviendo una venta o un cambio de capa durante el tramo.',
      muestras:samples
    };
    const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    const link=document.createElement('a');
    link.href=url; link.download='kiosco-tiempos.json';
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  status();
  if (q.get('medir')==='1') {
    api.DBGUI.abrir(); section.open=true;
    section.scrollIntoView({block:'nearest'});
  }
})();
