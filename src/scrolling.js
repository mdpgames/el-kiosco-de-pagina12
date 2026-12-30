/* Desplazar paneles con mouse desde su fondo. Touch, rueda y tablero siguen nativos. */
(() => {
  const panels = '#mapScroll,#modal>.card,#modal>.tapa,#dbg';
  const controls = 'button,input,select,textarea,a,summary,label,[role="button"],[contenteditable],#board';
  let pan = null, clickGuard = null, guardTimer = 0;
  const element = target => target?.closest ? target : target?.parentElement;
  function scrollable(node) {
    if (!node?.isConnected || !node.matches(panels) || document.hidden ||
      node.closest('.off,[hidden],[inert],[aria-hidden="true"]') || !node.getClientRects().length) return null;
    const style = getComputedStyle(node);
    if (style.visibility === 'hidden' || style.display === 'none') return null;
    const x = /^(auto|scroll|overlay)$/.test(style.overflowX) && node.scrollWidth > node.clientWidth;
    const y = /^(auto|scroll|overlay)$/.test(style.overflowY) && node.scrollHeight > node.clientHeight;
    return x || y ? { x, y } : null;
  }
  const observer = typeof MutationObserver === 'function' ? new MutationObserver(() => {
    if (pan && !scrollable(pan.node)) cancel();
  }) : null;
  function clearClickGuard() {
    clearTimeout(guardTimer); guardTimer = 0; clickGuard = null;
  }
  function release(current) {
    if (!current?.captured) return;
    try {
      if (!current.node.hasPointerCapture || current.node.hasPointerCapture(current.id))
        current.node.releasePointerCapture(current.id);
    } catch (_) {} // El panel o el puntero pueden haber desaparecido antes de la liberación.
  }
  function cancel() {
    const current = pan; pan = null; observer?.disconnect(); release(current); clearClickGuard();
  }
  document.addEventListener('pointerdown', event => {
    clearClickGuard();
    if (pan || event.defaultPrevented || event.pointerType !== 'mouse' || event.button !== 0 || event.isPrimary === false ||
      !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
    const target = element(event.target);
    // En el mapa, un arrastre también puede empezar encima de un número.
    if (!target || (target.closest(controls) && !target.closest('#mapScroll .lvl'))) return;
    const node = target.closest(panels), axes = scrollable(node);
    if (!axes) return;
    const rect = node.getBoundingClientRect();
    pan = { node, axes, id: event.pointerId, x: event.clientX, y: event.clientY,
      left: node.scrollLeft, top: node.scrollTop, moved: false, captured: false,
      scaleX: node.offsetWidth > 0 && rect.width > 0 ? rect.width / node.offsetWidth : 1,
      scaleY: node.offsetHeight > 0 && rect.height > 0 ? rect.height / node.offsetHeight : 1 };
    observer?.observe(document.documentElement, { subtree: true, childList: true, attributes: true,
      attributeFilter: ['class', 'hidden', 'inert', 'aria-hidden', 'style'] });
  });
  document.addEventListener('pointermove', event => {
    const current = pan;
    if (!current || event.pointerId !== current.id || event.pointerType !== 'mouse') return;
    if (!(event.buttons & 1) || !scrollable(current.node)) { cancel(); return; }
    if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
    const dx = event.clientX - current.x, dy = event.clientY - current.y;
    if (!current.moved && Math.hypot(current.axes.x ? dx : 0, current.axes.y ? dy : 0) < 6) return;
    if (!current.moved) {
      current.moved = true;
      try { current.node.setPointerCapture(current.id); current.captured = true; } catch (_) {}
    }
    if (current.axes.x) current.node.scrollLeft = Math.max(0, Math.min(current.node.scrollWidth - current.node.clientWidth, current.left - dx / current.scaleX));
    if (current.axes.y) current.node.scrollTop = Math.max(0, Math.min(current.node.scrollHeight - current.node.clientHeight, current.top - dy / current.scaleY));
    event.preventDefault();
  }, { passive: false });
  document.addEventListener('pointerup', event => {
    const current = pan;
    if (!current || event.pointerId !== current.id || event.pointerType !== 'mouse') return;
    const moved = current.moved && !!scrollable(current.node);
    pan = null; observer?.disconnect(); release(current);
    if (!moved) return;
    event.preventDefault();
    // Sólo el click de fondo que sigue a este arrastre; un pointerdown nuevo cancela esta guarda.
    clickGuard = { node: current.node, id: current.id };
    guardTimer = setTimeout(clearClickGuard, 500);
  }, { passive: false });
  document.addEventListener('click', event => {
    const guard = clickGuard;
    if (!guard) return;
    clearClickGuard();
    const target = element(event.target);
    if (!event.detail || (event.pointerType && event.pointerType !== 'mouse') ||
      (event.pointerId != null && event.pointerId !== guard.id) || !target || (target.closest(controls) && !target.closest('#mapScroll .lvl')) ||
      target.closest(panels) !== guard.node || !scrollable(guard.node)) return;
    event.preventDefault(); event.stopImmediatePropagation();
  }, true);
  document.addEventListener('pointercancel', event => { if (pan?.id === event.pointerId) cancel(); });
  document.addEventListener('lostpointercapture', event => { if (pan?.id === event.pointerId) cancel(); });
  addEventListener('blur', cancel);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
})();

/* Conservar coordenadas dentro del mapa, también cuando la lista se vuelve a dibujar. */
const MAP_SCROLL = (() => {
  function measure(box, node) {
    const frame = box.getBoundingClientRect(), rect = node.getBoundingClientRect();
    const scale = frame.height > 0 && box.offsetHeight > 0 ? frame.height / box.offsetHeight : 1;
    const top = box.scrollTop + (rect.top - frame.top) / scale - box.clientTop;
    return { top, height: rect.height / scale };
  }
  function capture(box, origin) {
    const active = origin || document.activeElement;
    const focus = box.contains?.(active) && active.dataset?.n ? `.lvl[data-n="${active.dataset.n}"]` : null;
    const group = origin?.closest?.('.journey-barrio[data-barrio]');
    return { top: box.scrollTop || 0, focus, barrio: group?.dataset.barrio,
      offset: group ? measure(box, group).top - box.scrollTop : 0 };
  }
  // Al girar el dispositivo, dos estantes de cinco pueden convertirse en uno de diez.
  // Guardar la ficha visible evita que el mismo scrollTop lleve a otro barrio.
  let observer = null;
  function follow(box, preferred) {
    if (typeof ResizeObserver === 'undefined') return;
    observer?.disconnect();
    let width = box.clientWidth, height = box.clientHeight, anchor = preferred;
    const resized = () => width !== box.clientWidth || height !== box.clientHeight;
    box.onscroll = () => {
      if (resized() || box.closest('.off')) return;
      const frame = box.getBoundingClientRect();
      const visible = node => {
        const r = node?.getBoundingClientRect();
        return r && r.top >= frame.top && r.bottom <= frame.bottom;
      };
      const focused = document.activeElement;
      if (box.contains(focused) && focused.matches('.lvl') && visible(focused)) anchor = focused;
      else if (!visible(anchor)) {
        const y = (frame.top + frame.bottom) / 2;
        const group = [...box.children].find(el => el.getBoundingClientRect().bottom > y);
        anchor = group && [...group.querySelectorAll('.row')].find(row => row.getBoundingClientRect().bottom > y)?.firstElementChild;
      }
    };
    observer = new ResizeObserver(() => {
      if (!resized() || box.closest('.off') || !box.clientHeight) return;
      width = box.clientWidth; height = box.clientHeight;
      const current = anchor?.closest('.journey-barrio');
      if (current && box.contains(current)) align(box, current, anchor);
    });
    observer.observe(box);
  }
  function place(box, current, previous) {
    const level = current?.querySelector?.('.lvl[aria-current="step"]');
    if (previous) {
      const group = previous.barrio == null ? null : box.querySelector(`.journey-barrio[data-barrio="${previous.barrio}"]`);
      box.scrollTop = group ? measure(box, group).top - previous.offset : previous.top;
      const control = previous.focus && box.querySelector(previous.focus);
      if (control && !control.disabled && control.getClientRects().length) control.focus({ preventScroll: true });
      follow(box, control || level);
      return;
    }
    if (!current) { box.scrollTop = 0; return; }
    align(box, current, level);
    if (level && !level.disabled && document.activeElement?.id === 'btnHome') level.focus({ preventScroll: true });
    follow(box, level || current.querySelector?.('.lvl:last-child'));
  }
  function align(box, current, level) {
    // Si hay espacio, el barrio anterior permite reconocer el camino ya recorrido.
    // En pantallas bajas tiene prioridad la fila que se va a jugar.
    const active = measure(box, current);
    const prior = current.previousElementSibling && measure(box, current.previousElementSibling);
    const start = prior && active.top + active.height - prior.top + 24 <= box.clientHeight ? prior.top : active.top;
    const row = level?.closest('.row');
    const tile = level && measure(box, row && row.offsetHeight + 12 <= box.clientHeight ? row : level);
    box.scrollTop = Math.max(0, start - 6, tile ? tile.top + tile.height + 8 - box.clientHeight : 0);
  }
  return { capture, place };
})();
