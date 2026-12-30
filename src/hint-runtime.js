/* Las pistas de pago usan el motor del HTML local. El Worker sólo propone una
   ruta. En el tablero vivo se vuelven a comprobar la ruta, los dos lugares y
   la identidad del intento antes de mostrarla y cobrar. */
const HINTS = (() => {
  let task = null;
  const fits = (view, [a, sa, b, sb]) => !!(view[a]?.[sa] && view[b]?.[sb]);

  function viewAt(off) {
    const g = G.geo, height = $('#board').clientHeight;
    return G.sh.map((shelf, i) => {
      const r = shelfRect(i, off), base = r.y + r.h - g.plank + 1;
      const visible = base - g.ih >= 0 && base <= height && (!shelf.belt || cartVisible(i, r));
      return shelf.f.map((_, s) => {
        const x = r.x + g.pad + s * g.iw;
        return visible && x >= g.clip && x + g.iw <= g.W - g.clip;
      });
    });
  }
  function views() {
    const possible = [viewAt(G.off)];
    let off = G.off;
    for (let i = 0; i < G.nb; i++) {
      off = BELT.nextOffset(off);
      if (off == null) break;
      possible.push(viewAt(off));
    }
    return possible;
  }

  // La búsqueda se hace fuera de la interfaz. Aquí sólo se reproduce una
  // ruta corta, sin buscar otras ramas ni modificar fichas o contadores.
  function verified(state, budget, path, possible) {
    if (!Array.isArray(path) || !path.length || path.length > budget) return false;
    const s = KE.clone(state);
    for (const mv of path) {
      if (!Array.isArray(mv) || mv.length !== 4 || !mv.every(Number.isSafeInteger) || KE.solved(s)) return false;
      const [a, sa, b, sb] = mv, item = s.sh[a]?.f[sa];
      if (a === b || !item || item === KE.BOX || item === KE.WILD || s.sh[b]?.f[sb] !== null ||
          !KE.isOpen(s, a) || !KE.isOpen(s, b) || !possible.some(v => fits(v, mv))) return false;
      KE.move(s, ...mv);
    }
    return KE.solved(s);
  }
  function onScreen(mv) {
    const [a, sa, b, sb] = mv;
    const it = G.sh[a]?.f[sa], el = it && els.get(it.id), dest = G.shelfEls[b];
    // HTMLElement.slot refleja un atributo de texto incluso al asignarle un número.
    if (!el?.isConnected || el.it !== it || el.layer !== 0 || el.shelf !== a || Number(el.slot) !== sa ||
        !dest?.isConnected || !isOpen(a) || !isOpen(b) || !fits(viewAt(G.off), mv)) return false;
    cintaAlDia();
    const bounds = $('#board').getBoundingClientRect(), origin = el.getBoundingClientRect();
    // Medir el hueco real, sin crear una segunda grilla de controles encima del tablero.
    const spot = (i, s) => {
      const r = shelfRect(i), g = G.geo;
      const left = bounds.left + (r.x + g.pad + s * g.iw) * Z;
      const bottom = bounds.top + (r.y + r.h - g.plank + 1) * Z;
      return {left, bottom, right:left + g.iw * Z, top:bottom - g.ih * Z, width:g.iw * Z, height:g.ih * Z};
    };
    const inside = r => r.width > 0 && r.height > 0 && r.left >= Math.max(0, bounds.left) - 1 &&
      r.right <= Math.min(innerWidth, bounds.right) + 1 && r.top >= Math.max(0, bounds.top) - 1 &&
      r.bottom <= Math.min(innerHeight, bounds.bottom) + 1;
    const slot = spot(a,sa);
    return inside(origin) && inside(spot(b,sb)) &&
      Math.abs(origin.left + origin.width / 2 - slot.left - slot.width / 2) <= 2 &&
      Math.abs(origin.bottom - slot.bottom) <= 2 * Z;
  }
  function stopWorker(t) {
    clearTimeout(t.limit);
    clearTimeout(t.searchNotice);
    if (t.worker) { t.worker.terminate(); t.worker = null; }
    if (t.url) { URL.revokeObjectURL(t.url); t.url = null; }
  }
  function cancel() {
    const t = task;
    if (!t) return;
    task = null;
    stopWorker(t);
    clearTimeout(t.next);
    clearTimeout(t.expire);
  }
  function complete(t, mv, reason) {
    if (task !== t) return;
    cancel();
    t.finish(mv, reason);
  }
  function advance(t) {
    if (task !== t || !t.mv) return;
    clearTimeout(t.next);
    if (!t.current()) return complete(t, null, 'stale');
    const possible = views(), steps = possible.findIndex(v => fits(v, t.mv));
    if (steps < 0) return complete(t, null, 'not-visible');
    if (!t.repeat && !verified(t.state, t.budget, t.path, possible)) return complete(t, null, 'invalid-route');
    if (steps === 0) {
      if (onScreen(t.mv)) return complete(t, t.mv);
      // Una jugada recién aceptada puede seguir aterrizando en el frente.
      if (++t.frames > 12) return complete(t, null, 'not-visible');
      t.next = setTimeout(() => advance(t), 40);
      return;
    }
    if (!t.expire) t.expire = setTimeout(() => complete(t, null, 'belt-timeout'), 45000);
    t.next = setTimeout(() => {
      if (task !== t) return;
      if (!t.current()) return complete(t, null, 'stale');
      if (!BELT.step(true)) complete(t, null, 'not-visible');
    }, 360);
  }
  function stepped() { if (task?.mv) advance(task); }

  function prepare(state, budget, repeat, current, finish) {
    cancel();
    if (!current()) return finish(null, 'stale');
    if (!G.geo) return finish(null, 'not-ready');
    if (budget < 1) return finish(null, 'budget');
    const t = task = { state, budget, repeat, current, finish, frames: 0 };
    G.jump = null;
    if (repeat) { t.mv = repeat; return advance(t); }
    const possible = views(), visible = possible[0];
    const wrapped = G.sh.map(x => x.f.map(it => !!it?.w));
    let solution = null;
    if (G.mode === 'av') {
      const edition = CAMPAIGN.forVersion(G.L.campaignVersion);
      solution = edition?.solution(G.n)?.map(mv => mv.slice(0,4)) || null;
    }
    const accept = (path, fallbackReason) => {
      if (task !== t || t.answered) return;
      t.answered = true;
      stopWorker(t);
      if (!current()) return complete(t, null, 'stale');
      if (!Array.isArray(path) || !path.length) return complete(t, null, fallbackReason || 'no-route');
      if (path.length > budget) return complete(t, null, 'budget');
      if (!verified(state, budget, path, possible)) return complete(t, null, 'invalid-route');
      t.path = path;
      t.mv = path[0];
      advance(t);
    };
    // En entornos que bloquean Worker, sólo se admite una solución conocida
    // verificada que empieza con información pública. Nunca hacer la búsqueda
    // larga en el hilo de la interfaz.
    const fallback = reason => accept(solution?.length && !wrapped[solution[0][0]]?.[solution[0][1]] ? solution : null, reason);
    try {
      const src = $('#engsrc').textContent + '\n' + $('#gensrc').textContent + '\n' + searchHint.toString() +
        '\nself.onmessage = e => self.postMessage(searchHint(KE, e.data));';
      t.url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      t.worker = new Worker(t.url);
      t.worker.onmessage = e => accept(e.data);
      t.worker.onerror = e => { e.preventDefault(); fallback('worker-error'); };
      t.worker.onmessageerror = () => fallback('worker-error');
      t.limit = setTimeout(() => fallback('worker-timeout'), 5000);
      t.worker.postMessage({ state, budget, visible, possible, wrapped, solution });
    } catch { fallback('worker-unavailable'); }
  }
  return { prepare, cancel, stepped };
})();
