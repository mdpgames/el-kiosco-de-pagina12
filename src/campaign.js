/* Catálogo de Aventura 12. La fuente de los tableros y las rutas verificadas se
   regenera en Node desde scripts/timed-campaign.cjs y se inserta antes del runtime. */
const CAMPAIGN = (() => {
  const { levels, solutions } = typeof module !== 'undefined' && module.exports
    ? require('./levels.js') : { levels: LEVELS, solutions: TIMED_SOLUTIONS };
  const version = 12, rulesVersion = 'time-v1';
  const copy = value => value == null ? null : JSON.parse(JSON.stringify(value));
  function freeze(value) {
    if (value && typeof value === 'object') {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  }
  freeze(levels); freeze(solutions);
  const numbers = Object.freeze(levels.map(level => level.n));
  const at = n => Number.isInteger(n) && n >= 1 && n <= numbers.length ? n - 1 : -1;
  const get = n => copy(levels[at(n)]);
  const solution = n => copy(solutions[at(n)]);
  function meta(n) {
    const level = levels[at(n)];
    if (!level) return null;
    const { seed, role, mechs, seconds, tip: objective } = level;
    return { n, version, seed, role, objective, mechs: mechs.slice(), seconds,
      curated: true, witnessKind: 'visible-path', witnessLength: level.par, minimumProven: false };
  }
  const catalog = Object.freeze({ version, rulesVersion, numbers, fallbackGeneratorVersion: 3,
    get, solution, starSolution: solution, meta });
  return Object.freeze({ ...catalog, versions: Object.freeze([version]),
    forVersion: requested => requested === version ? catalog : null });
})();
if (typeof module !== 'undefined' && module.exports) module.exports = CAMPAIGN;
