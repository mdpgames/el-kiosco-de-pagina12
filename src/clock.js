/* El tiempo se mide entre marcas monotónicas. La frecuencia con que se pinta
   el reloj no altera el vencimiento ni cobra tiempo en segundo plano. */
const CLOCK = (() => {
  const format = seconds => {
    const s = Math.max(0, Math.ceil(seconds));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };
  const limit = g => (g.L.seconds || 0) * 1000;
  const remaining = g => Math.max(0, limit(g) - (g.elapsedMs || 0));
  const left = g => Math.ceil(remaining(g) / 1000);
  const timed = g => g && g.mode !== 'tut' && limit(g) > 0;
  // Un intento empieza cuando se abre la góndola. Desde ahí salir cuesta 1 vida,
  // aunque todavía no se haya movido ningún producto.
  const started = g => !!g && g.mode !== 'tut' && (g.used > 0 || g.elapsedMs > 0);
  const playing = g => timed(g) && !g.over && !g.resultHandled &&
    !g.cuenta && !g.resumeReplay && !g.hintPending && !g.finishing && !document.hidden &&
    !$('#game').classList.contains('off') && $('#modal').classList.contains('off') && !AD.on;

  function sync(g, pause = false) {
    if (!timed(g)) return;
    const now = Math.floor(performance.now());
    if (g.tickAt != null) {
      g.elapsedMs = Math.min(limit(g), (g.elapsedMs || 0) + Math.max(0, now - g.tickAt));
    }
    g.tickAt = !pause && playing(g) && remaining(g) > 0 ? now : null;
  }
  function expired(g) {
    if (!timed(g)) return false;
    sync(g);
    return remaining(g) === 0;
  }
  function pulse() {
    const g = G;
    if (!timed(g) || g.over || g.resultHandled) return;
    sync(g);
    if (!playing(g)) return;
    // Guardar el intento apenas corre el reloj. Recargar sin mover no devuelve el tiempo.
    if (!g.clockSaved && started(g) && !g.lock.size) {
      g.clockSaved = true;
      if (g.mode === 'av') { VIDAS.enCurso(); RESUME.capture(g); }
      else if (g.mode === 'dia') DIA.guardar();
    }
    clockHud();
    // Una venta aceptada a tiempo puede seguir animándose al llegar a cero.
    if (!remaining(g) && !g.lock.size) checkEnd();
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => sync(G));
    addEventListener('pagehide', () => sync(G, true));
    addEventListener('pageshow', () => sync(G));
    setInterval(pulse, 100);
  }
  return { sync, started, expired, remaining, left, format, pulse };
})();
