/* Las consignas del catálogo describen la composición del nivel. Las reglas de
   juego sólo acompañan los primeros pasos y el estreno de cada mecánica. */
function GAME_GUIDE(L, mode, original, n = L.n) {
  const rule = key => key === 'caja' ? 'Vendé al lado de la caja para quitarla.' : MECH[key]?.tip;
  if (mode === 'dia') {
    const keys = L.mechs || [];
    if (keys.length < 2) return keys.length ? rule(keys[0]) : null;
    // Las tarjetas explican cada regla. Al coincidir dos en el Diario, dejar
    // un recordatorio corto para que haya espacio para mover los productos.
    const brief = {
      persiana: 'Vendé para abrir la persiana.',
      envuelto: 'Vendé junto al paquete para abrirlo.',
      rotativa: 'Usá los estantes de la rotativa.',
      caramelo: 'Llevá dos iguales al caramelo.'
    };
    return keys.map(key => brief[key] || rule(key)).filter(Boolean).join(' ') || null;
  }
  if (mode !== 'av') return original;
  if (n <= 3) return TIPS[n] || null;
  const estreno = PROC.ESTRENOS[n];
  return estreno && L.mechs?.includes(estreno) ? rule(estreno) : null;
}
