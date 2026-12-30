/* Preferencias del dispositivo. No forman parte del progreso ni viajan a la API de Página/12. */
const ACCESS = (() => {
  const KEY = 'kiosco-accesibilidad';
  const defaults = { motion: 'system', textLarge: false, vibration: true, beltSteps: false, lightEffects: false, sameProducts: false };
  const valid = (key, value) => key === 'motion' ? ['system', 'reduced', 'normal'].includes(value)
    : (key === 'textLarge' || key === 'vibration' || key === 'beltSteps' || key === 'lightEffects' || key === 'sameProducts') && typeof value === 'boolean';
  // No activar opciones retiradas por una preferencia guardada en una beta.
  const preferences = { ...defaults }, listeners = new Set();
  let media = null;
  try { if (typeof matchMedia === 'function') media = matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) {}
  const reduced = () => preferences.motion === 'reduced' || (preferences.motion === 'system' && !!media?.matches);
  const snapshot = () => Object.freeze({ ...preferences, reduced: reduced() });
  let previous = snapshot();
  function apply() {
    const root = typeof document !== 'undefined' && document.documentElement;
    if (root?.setAttribute) {
      root.setAttribute('data-motion', reduced() ? 'reduced' : 'normal');
      root.setAttribute('data-text-size', preferences.textLarge ? 'large' : 'normal');
      root.setAttribute('data-effects', preferences.lightEffects ? 'light' : 'normal');
    }
    const next = snapshot(), changed = Object.keys(next).some(key => next[key] !== previous[key]);
    const before = previous; previous = next;
    if (changed) for (const listener of [...listeners]) listener(next, before);
  }
  function set(key, value) {
    if (!valid(key, value)) return false;
    if (preferences[key] === value) return true;
    preferences[key] = value;
    STATE.write(KEY, JSON.stringify({ schemaVersion: 1, ...preferences }));
    apply(); return true;
  }
  if (media?.addEventListener) media.addEventListener('change', apply);
  else if (media?.addListener) media.addListener(apply); // Safari anterior a MediaQueryList.addEventListener
  apply();
  return {
    get: key => Object.hasOwn(defaults, key) ? preferences[key] : undefined,
    set, subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    get preferences() { return Object.freeze({ ...preferences }); },
    get motion() { return preferences.motion; }, get textLarge() { return preferences.textLarge; },
    get vibration() { return preferences.vibration; }, get beltSteps() { return preferences.beltSteps; }, get reduced() { return reduced(); }
  };
})();
const MOTION = {
  reduced: () => ACCESS.reduced,
  subscribe: listener => ACCESS.subscribe((next, previous) => { if (next.reduced !== previous.reduced) listener(next.reduced, previous.reduced); })
};

const A11Y_COPY = {
  faltanVentas(n, past = false) {
    if (n === 1) return `${past ? 'Faltó' : 'Falta'} 1 venta`;
    return `${past ? 'Faltaron' : 'Faltan'} ${n} ventas`;
  },
  quedanSegundos(n) {
    if (n <= 0) return 'Se terminó el tiempo';
    return n === 1 ? 'Queda 1 segundo' : `Quedan ${n} segundos`;
  }
};
