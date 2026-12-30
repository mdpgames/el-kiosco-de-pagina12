/* La cinta se mueve sola. El buscador puede recorrerla hasta ver los dos lugares. */
BELT = (() => {
  const paused = () => !G || G.over || G.cuenta || G.resumeReplay || AD.on || !$('#modal').classList.contains('off') || !!G.hintPending || !!G.hintHold;
  function sync() { if (typeof syncBeltFrame === 'function') syncBeltFrame(); }
  // Consultar los pliegos alcanzables no debe mover la rotativa del jugador.
  function nextOffset(off) {
    const g = G.geo;
    let distance = Infinity;
    for (let i = G.nReg; i < G.sh.length; i++) {
      const d = ((g.clip - shelfRect(i, off).x) % g.loop + g.loop) % g.loop;
      if (d >= Math.min(40, g.sp * .4)) distance = Math.min(distance, d);
    }
    return Number.isFinite(distance) ? (off + distance) % g.loop : null;
  }
  function step() {
    if (!G || !G.nb || !G.geo || G.over || G.cuenta || G.resumeReplay || AD.on || !$('#modal').classList.contains('off') || (drag && drag.moved)) return false;
    if (G.sel) return false;
    const off = nextOffset(G.off);
    if (off === null) return false;
    if (G.hintHold) clearHint();
    G.jump = null; G.off = off;
    layout(); render(true);
    if (G.hintPending) HINTS.stepped();
    return true;
  }
  return { paused, step, sync, nextOffset };
})();
