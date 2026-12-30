/* Aventura. Los 80 niveles ya vienen verificados. Los logros persisten
   al cambiar de edición, las posiciones y tiempos pertenecen a su tablero. */
PROC = (() => {
  const KEY = STATE.key('kiosco-proc'), FIJOS = 10, GENERATOR_VER = 3, MAX = 80, POR_BARRIO = 10;
  const RULES_VERSION = 'time-v1';
  const preview = typeof DBG !== 'undefined' && DBG.mapa === true;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ORDER = ['persiana', 'envuelto', 'rotativa', 'caja', 'caramelo'];
  const BARRIOS = [
    'Boedo', 'Almagro', 'San Telmo', 'Barracas', 'La Boca', 'Abasto', 'Once', 'Mataderos'
  ].map((name, i) => ({ name, from: i * POR_BARRIO + 1 }));
  // Nivel en que se estrena cada mecánica: una cada cinco niveles (desde la edición 8).
  const ESTRENOS = { 6: 'persiana', 11: 'envuelto', 16: 'rotativa', 21: 'caja', 26: 'caramelo' };
  const barrioOf = n => BARRIOS[Math.min(BARRIOS.length - 1, Math.floor((n - 1) / POR_BARRIO))];
  const fresh = () => ({ n: 1, D: .45, effP: 1.25, done: {}, levelVersions: {}, levelRecords: {}, bestAttempts: {}, debugGranted: {},
    cal: [], recent: [], cur: null, fails: 0, seen: {}, lv: {}, sync: {}, resetAt: 0, extra: 0, diaN: 0 });
  const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
  const count = (n, max = Number.MAX_SAFE_INTEGER - 1) => Number.isSafeInteger(n) && n >= 0 && n <= max;
  const timestamp = n => count(n, 1e15);
  const levelNumber = (n, max) => count(n, max) && n > 0;
  const levelKey = (key, max = MAX) => key === String(+key) && levelNumber(+key, max);
  const star = value => [0, 1, 2, 3].includes(value);
  const entries = value => object(value) ? Object.entries(value) : [];
  const keep = (value, valid) => Object.fromEntries(entries(value).filter(([key, item]) => valid(key, item)));
  const pins = input => keep(input, (key, value) => levelKey(key) && value === CAMPAIGN.version);
  const records = input => keep(input, (key, value) => /^(?:[1-9]|[1-7]\d|80)@\d+$/.test(key) && star(value));
  const debugFlags = input => keep(input, (key, value) => levelKey(key) && typeof value === 'boolean');
  const wins = input => keep(input, (key, value) => levelKey(key) && star(value));
  const versionOf = L => count(L?.campaignVersion) ? L.campaignVersion : 0;
  const text = value => typeof value === 'string' && value.length <= 2000 && !/[<>]/.test(value);
  const product = type => typeof type === 'string' && (Object.hasOwn(NAMES, type) || type === 'caja' || type === 'caramelo');
  const row = value => Array.isArray(value) && value.length === 3 && value.every(type => type === null || product(type));

  function savedLevel(L, n) {
    // Al cambiar el catálogo, las partidas futuras toman los nuevos relojes.
    // Una continuación ya guardada conserva el tablero y reloj con que empezó.
    if ([5,6,7,8,9,10,11].includes(L?.campaignVersion) && L.levelId==='av:v'+L.campaignVersion+':'+n && L.rulesVersion===RULES_VERSION &&
        levelKey(String(n)) && levelNumber(L.seconds,3600) && levelNumber(L.baseSeconds || L.seconds,L.seconds)) {
      const next=CAMPAIGN.get(n);
      const extra=Math.min(90,L.seconds-(L.baseSeconds || L.seconds));
      return { ...next,baseSeconds:next.seconds,seconds:next.seconds+extra };
    }
    if (!object(L) || (L.n != null && L.n !== n) || !levelNumber(L.cols, 3) || !levelNumber(L.rows, 8) ||
        !count(L.belt ?? 0, 5) || !levelNumber(L.seconds, 3600) || L.rulesVersion !== RULES_VERSION ||
        L.campaignVersion !== CAMPAIGN.version || L.rows + (L.belt ? 1 : 0) > 8 || L.shelves?.length > 26 || !Array.isArray(L.shelves)) return null;
    const regular = L.cols * L.rows;
    if (L.shelves.length !== regular + (L.belt || 0) || !L.shelves.every((s, i) => object(s) && row(s.f) &&
        Array.isArray(s.b) && s.b.length <= 30 && s.b.every(row) && count(s.k ?? 0) &&
        (s.belt == null || typeof s.belt === 'boolean') && !!s.belt === (i >= regular))) return null;
    if (!L.shelves.some(s => s.f.some(Boolean))) return null;
    if (L.wrap != null && (!Array.isArray(L.wrap) || !L.wrap.every(p => {
      if (!Array.isArray(p) || p.length !== 3 || !p.every(i => count(i, 100)) || p[2] >= 3) return false;
      const s = L.shelves[p[0]];
      return !!(p[1] ? s?.b[p[1] - 1] : s?.f)?.[p[2]];
    }))) return null;
    if (L.goal != null) return null;   // los pedidos se sacaron en la edición 7
    if (L.baseSeconds != null && !levelNumber(L.baseSeconds, L.seconds)) return null;
    for (const key of ['campaignVersion', 'generatorVersion', 'av', 'fijo', 'pts']) if (L[key] != null && !count(L[key])) return null;
    if (L.mechs != null && (!Array.isArray(L.mechs) || L.mechs.some(item => !ORDER.includes(item)))) return null;
    const clean = { ...L, shelves: L.shelves.map(s => s.k == null ? { ...s, k: 0 } : s) };
    for (const key of ['title', 'tip', 'volanta', 'levelId', 'rulesVersion']) if (clean[key] != null && !text(clean[key])) delete clean[key];
    return clean;
  }

  function stamp(raw) {
    const result = {};
    if (timestamp(raw?.updatedAt)) result.updatedAt = raw.updatedAt;
    if (count(raw?.revision)) result.revision = raw.revision;
    if (typeof raw?.changeId === 'string' && raw.changeId.length <= 128) result.changeId = raw.changeId;
    return result;
  }
  function validResultMap(value, max) {
    return object(value) && Object.entries(value).every(([key, stars]) => levelKey(key, max) && star(stars));
  }
  function localState(raw) {
    if (!object(raw)) return fresh();
    const clean = { ...raw, ...fresh() }; // Mantiene campos de versiones anteriores ajenos a Aventura.
    clean.done = wins(raw.done); clean.levelVersions = pins(raw.levelVersions); clean.levelRecords = records(raw.levelRecords);
    clean.debugGranted = debugFlags(raw.debugGranted); clean.bestAttempts = JOURNEY.records(raw.bestAttempts);
    clean.seen = keep(raw.seen, (type, value) => Object.hasOwn(NAMES, type) && count(value));
    for (const [key, level] of entries(raw.lv)) if (levelKey(key)) {
      const saved = savedLevel(level, +key); if (saved) clean.lv[key] = saved;
    }
    if (levelNumber(raw.n, 301)) clean.n = Math.min(raw.n, MAX + 1);
    else if (levelNumber(raw.cur?.n, MAX) && savedLevel(raw.cur, raw.cur.n)) clean.n = raw.cur.n;
    else while (Object.hasOwn(clean.done, clean.n) && !clean.debugGranted[clean.n]) clean.n++;
    if (clean.n <= MAX) clean.cur = savedLevel(raw.cur, clean.n);
    clean.cal = Array.isArray(raw.cal) ? raw.cal.filter(value => Number.isFinite(value) && value >= 0 && value <= 1).slice(0, FIJOS) : [];
    clean.recent = Array.isArray(raw.recent) ? raw.recent.filter(value => count(value)).slice(-5) : [];
    if (Number.isFinite(raw.D) && raw.D >= 0 && raw.D <= 1) clean.D = raw.D;
    if (Number.isFinite(raw.effP) && raw.effP > 0) clean.effP = raw.effP;
    for (const key of ['fails', 'extra', 'diaN']) if (count(raw[key])) clean[key] = raw[key];
    if (levelNumber(raw.n, 301) && validResultMap(raw.done, 300) && timestamp(raw.resetAt)) clean.resetAt = raw.resetAt;
    clean.sync = stamp(raw.sync);
    return clean;
  }
  function cloudCapture(value) {
    if (!object(value) || value.schemaVersion !== 1 || value.partida_finalizada !== false || !object(value.adventure)) return false;
    const { n, done, resetAt } = value.adventure;
    return levelNumber(n, MAX + 1) && validResultMap(done, MAX) &&
      (!Object.hasOwn(value.adventure, 'resetAt') || timestamp(resetAt)) &&
      (!Object.hasOwn(value, 'updatedAt') || timestamp(value.updatedAt)) && (!Object.hasOwn(value, 'revision') || count(value.revision)) &&
      (!Object.hasOwn(value, 'changeId') || typeof value.changeId === 'string' && value.changeId.length <= 128);
  }
  let S = localState(STATE.json(KEY));
  const progress = () => JSON.stringify({ n: S.n, done: S.done, levelVersions: S.levelVersions, levelRecords: S.levelRecords, bestAttempts: S.bestAttempts, debugGranted: S.debugGranted, resetAt: S.resetAt || 0 });
  function mergeDone(other) {
    for (const [key,value] of Object.entries(other.done || {})) {
      if (!Number.isInteger(+key) || +key < 1 || +key > MAX || ![0,1,2,3].includes(value)) continue;
      const hasLocal = Object.hasOwn(S.done,key) && [0,1,2,3].includes(S.done[key]);
      const localSynthetic = S.debugGranted[key] === true, incomingSynthetic = other.debugGranted?.[key] === true;
      if (!incomingSynthetic) {
        // Una victoria real reemplaza lo otorgado por Debug, incluso si tiene cero estrellas.
        if (localSynthetic) {
          S.done[key] = value;
          for (const recordKey in S.levelRecords) if (recordKey.startsWith(`${key}@`)) delete S.levelRecords[recordKey];
          if (!S.lv[key] && !(+key === S.n && S.cur)) delete S.levelVersions[key];
        } else S.done[key] = hasLocal ? Math.max(S.done[key],value) : value;
        S.debugGranted[key] = false;
      } else if (hasLocal && !localSynthetic) S.debugGranted[key] = false; // Lo sintético no eleva ni oculta una victoria real.
      else { S.done[key] = hasLocal ? Math.max(S.done[key],value) : value; S.debugGranted[key] = true; }
    }
  }
  function mergeDescriptors(other) {
    other = { ...other, debugGranted: debugFlags(other.debugGranted) };
    mergeDone(other);
    S.bestAttempts = JOURNEY.mergeRecords(S.bestAttempts, other.bestAttempts);
    // Las partidas de ediciones anteriores conservan desbloqueos y estrellas.
    // No recrear tableros ni límites obsoletos al combinar datos de otra pestaña.
    const incoming = pins(other.levelVersions);
    for (const key in incoming) if (!other.debugGranted[key]) S.levelVersions[key] = incoming[key];
    const sourceRecords = records(other.levelRecords);
    for (const key in other.done || {}) {
      const value = other.done[key], recordKey = `${key}@${incoming[key] ?? 0}`;
      if (+key >= 1 && +key <= MAX && !other.debugGranted?.[key] && [0, 1, 2, 3].includes(value) && sourceRecords[recordKey] == null) sourceRecords[recordKey] = value;
    }
    for (const key in sourceRecords) if (!other.debugGranted?.[key.split('@')[0]]) S.levelRecords[key] = Math.max(S.levelRecords[key] ?? 0, sourceRecords[key]);
    for (const key in S.lv) S.levelVersions[key] = versionOf(S.lv[key]);
    if (S.cur && S.n <= MAX) S.levelVersions[S.n] = versionOf(S.cur);
  }
  mergeDescriptors(S);
  let lastProgress = progress();
  function archiveCurrent() { if (S.n <= MAX && S.cur && !S.lv[S.n]) S.lv[S.n] = S.cur; }
  function mergeLocal() {
    const raw = STATE.json(KEY);
    if (!object(raw)) return;
    const other = localState(raw), remoteReset = other.resetAt, localReset = S.resetAt;
    const descriptors = raw.levelVersions == null ? { ...other, levelVersions: null } : other;
    if (remoteReset > localReset) { S = other; mergeDescriptors(descriptors); }
    else if (remoteReset === localReset) {
      if (other.n > S.n) { archiveCurrent(); S.n = other.n; S.cur = other.cur; S.fails = other.fails; }
      S.lv = { ...other.lv, ...S.lv };
      mergeDescriptors(descriptors);
      if (STATE.compare(other.sync, S.sync) > 0) S.sync = other.sync;
    }
  }
  const store = () => {
    mergeLocal();
    const next = progress();
    if (next !== lastProgress) { S.sync = STATE.mark(S.sync || {}); lastProgress = next; }
    STATE.write(KEY, JSON.stringify(S));
  };
  /* Progreso de Aventura en la cuenta (02/12/2026, igual que Letrópolis): dentro de la App también se guarda en Página/12,
     en el mismo api/game-state de la Partida del día, con la fecha reservada 2000-01-01 (nunca es un día de juego, así
     que no aparece en Perfil ni en Historial). Es un solo registro por cuenta y se reemplaza entero.
     Viaja solo el progreso: nivel actual, estrellas de cada nivel ganado y la hora del último Borrar progreso.
     Los niveles se vuelven a armar iguales: del 1 al 10 son fijos y del 11 en adelante salen de una semilla por número.
     Cuándo: 1 GET al abrir el juego y al abrir el mapa (como mucho cada 30 s) y 1 POST al terminar un nivel, solo si
     cambió algo. Lo pendiente queda en una cola por cuenta, con reintentos al volver la conexión y al salir.
     Al juntar: de cada nivel queda la mejor marca y el nivel más avanzado. El Borrar progreso más nuevo gana entero,
     así lo borrado no vuelve desde otro dispositivo. Sin cuenta (fuera de la App) no se llama al servidor. */
  const NUBE = (() => {
    const on = APP.app && !TEST, FECHA = '2000-01-01';
    let lastGet = 0;
    const estado = () => ({ schemaVersion: 1, partida_finalizada: false, ...(S.sync || {}),
      adventure: { n: S.n, done: S.done, levelVersions: S.levelVersions, levelRecords: S.levelRecords, bestAttempts: S.bestAttempts, debugGranted: S.debugGranted, resetAt: S.resetAt || 0 } });
    const queue = STATE.queue({ storageKey: STATE.key('kiosco-proc-pendiente'), date: FECHA, enabled: on, validate: cloudCapture });
    const unsent = queue.pending, restore = unsent?.adventure;
    if (restore && (restore.resetAt ?? 0) >= S.resetAt && STATE.compare(unsent, S.sync) > 0) {
      if ((restore.resetAt ?? 0) > S.resetAt) S = fresh();
      S.resetAt = restore.resetAt ?? 0;
      if (restore.n > S.n) { archiveCurrent(); S.n = restore.n; S.cur = null; S.fails = 0; }
      mergeDescriptors(restore);
      S.sync = stamp(unsent);
      store();
    }
    function subir() { if (on) queue.save(estado()); }
    // trae lo de la cuenta y lo junta con lo del navegador; devuelve true si cambió algo acá
    async function bajar(force) {
      if (!on || (!force && Date.now() - lastGet < 30000)) return false;
      lastGet = Date.now();
      let d = null;
      try {
        const r = await fetch('api/game-state?' + new URLSearchParams({ date: FECHA, userId: APP.userId }), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
        d = await r.json().catch(() => null);
        if (!r.ok || !d || typeof d.found !== 'boolean' || (d.found && !cloudCapture(d.state))) { queue.resume(); return false; }
      } catch (e) { queue.resume(); return false; }
      mergeLocal();
      const a = d.found && d.state && d.state.adventure;
      let cambio = false;
      if (a) {
        const rr = a.resetAt ?? 0, lr = S.resetAt, n = a.n;
        if (rr > lr) { loadingId++; generationEpoch++; stopGeneration(); S = fresh(); S.resetAt = rr; pending = null; cambio = true; }   // se borró el progreso en otro dispositivo
        if (rr >= lr) {
          if (n > S.n) { archiveCurrent(); S.n = n; S.cur = null; S.fails = 0; pending = null; cambio = true; }
          const beforeDescriptors = JSON.stringify([S.done, S.levelVersions, S.levelRecords, S.bestAttempts, S.debugGranted]); mergeDescriptors(a);
          if (beforeDescriptors !== JSON.stringify([S.done, S.levelVersions, S.levelRecords, S.bestAttempts, S.debugGranted])) cambio = true;
        }
        const savedAt = Date.parse(d.savedAt || '');
        const remote = { schemaVersion: 1, partida_finalizada: false,
          updatedAt: d.state.updatedAt || (timestamp(savedAt) ? savedAt : 0),
          revision: d.state.revision || 0, changeId: d.state.changeId || '', adventure: { n, done: a.done, levelVersions: pins(a.levelVersions), levelRecords: records(a.levelRecords), bestAttempts: JOURNEY.records(a.bestAttempts), debugGranted: debugFlags(a.debugGranted), resetAt: rr } };
        const same = progress() === JSON.stringify(remote.adventure);
        const newest = STATE.compare(remote, S.sync) > 0 ? remote : S.sync;
        S.sync = { updatedAt: newest?.updatedAt || 0, revision: newest?.revision || 0, changeId: newest?.changeId || '' };
        if (!same) STATE.mark(S.sync); // el merge/reset local es distinto: aún no lo confirmó el servidor
        lastProgress = progress(); STATE.write(KEY, JSON.stringify(S));
        queue.adopt(remote);
      } else if (!d.found && (S.n > 1 || Object.keys(S.done).length || S.resetAt)) {
        S.sync = STATE.mark(S.sync || {}); STATE.write(KEY, JSON.stringify(S));
      }
      if (d.found || S.n > 1 || Object.keys(S.done).length || S.resetAt) subir();   // si acá había algo que la cuenta no tenía, lo sube
      queue.resume();
      return cambio;
    }
    return { subir, bajar,
      saveStatus: () => ({ local: STATE.storage(KEY), ...queue.status(estado()) }),
      onSaveStatus: fn => queue.subscribe(fn) };
  })();
  // Señales del dispositivo: se leen en el momento y no se guardan.
  // Pantalla táctil chica: tope de 3x3 para que los productos no queden demasiado chicos para el dedo.
  // Pocos núcleos: el generador busca la solución con menos esfuerzo.
  const dev = () => ({ smallTouch: matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 520, cores: navigator.hardwareConcurrency || 4 });

  /* El solucionador corre en Worker. Ante error o bloqueo se ofrece reintentar, sin congelar el hilo de UI. */
  let worker = null, workerUrl = null, wid = 0; const wq = new Map();
  function stopGeneration(message = 'generation-cancelled') {
    if (worker) worker.terminate(); worker = null;
    if (workerUrl) URL.revokeObjectURL(workerUrl); workerUrl = null;
    for (const item of wq.values()) { clearTimeout(item.timer); item.reject(new Error(message)); }
    wq.clear();
  }
  function gen(q) {
    return new Promise((resolve, reject) => {
      try {
        if (!worker) {
          const src = $('#engsrc').textContent + '\n' + $('#gensrc').textContent + '\nonmessage = e => postMessage({ id: e.data.id, r: procGen(KE, e.data.q) });';
          workerUrl = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
          worker = new Worker(workerUrl);
          worker.onmessage = e => {
            const item = wq.get(e.data.id); if (!item) return;
            clearTimeout(item.timer); wq.delete(e.data.id); item.resolve(e.data.r);
          };
          worker.onerror = e => { if (e.preventDefault) e.preventDefault(); stopGeneration('generation-worker'); };
        }
        const id = ++wid, timer = setTimeout(() => stopGeneration('generation-timeout'), 15000);
        wq.set(id, { resolve, reject, timer }); worker.postMessage({ id, q });
      } catch (e) { stopGeneration('generation-worker'); reject(new Error('generation-worker')); }
    });
  }
  function generationError(retry, back) {
    modal('<div class="sign"><h1>No se pudo cargar</h1></div><div class="body"><p>Tu progreso sigue guardado. Volvé a intentar.</p>' +
      '<div class="btns"><button class="tag" id="genBack">Volver</button><button class="tag red" id="genRetry">Reintentar</button></div></div>');
    $('#genBack').onclick = back; $('#genRetry').onclick = retry;
  }
  function generationLoading(back) {
    modal('<div class="body"><p>Preparando la góndola…</p><div class="stars"><span class="dots"><i></i><i></i><i></i></span></div>' +
      '<div class="btns"><button class="tag" id="genCancel">Volver</button></div></div>');
    $('#genCancel').onclick = back;
  }

  /* métricas del nivel en curso */
  let M = null;
  const sessionT0 = Date.now(); let breakShown = false;
  function begin() {
    M = { n: G.n, resetAt: S.resetAt || 0, undo: 0, hint: 0 };
  }
  function ev(e) {
    if (!M || M.n !== G.n) return;
    if (e === 'deshacer') M.undo++;
    if (e === 'pista') M.hint++;
  }
  const effort = () => (G.elapsedMs || 0) / (1000 * (G.L.baseSeconds || G.L.seconds));
  function skillOf(won, stars) {
    if (!won || !M) return 0;
    return .6 * clamp(1 - effort()) + .25 * (stars / 3) + .15 * (1 - clamp((M.undo + M.hint) / 4));
  }
  const activeCampaignVersion = () => CAMPAIGN.version;
  const catalogFor = version => CAMPAIGN.forVersion(version);
  const campaignVersion = activeCampaignVersion;
  async function make(n, version = campaignVersion()) {
    const catalog = catalogFor(version), L = catalog?.get(n);
    if (!L || catalog.rulesVersion !== RULES_VERSION || !savedLevel(L,n)) throw new Error('campaign-level-unavailable');
    return { ...L, levelId: 'av:v' + version + ':' + n, baseSeconds: L.seconds };
  }
  // Cantidad de cada mecánica según la dificultad d
  function mechQ(q, mechs, d, intro) {
    const has = m => mechs.includes(m);
    q.locks = has('persiana') ? [intro ? 1 : d > .7 ? 3 : 2] : [];
    q.wraps = has('envuelto') ? (intro ? 2 : 2 + Math.round(2 * d)) : 0;
    q.belt = has('rotativa') ? 5 : 0;                            // 5 pliegos: con menos, la cinta queda con huecos largos
    q.beltBack = has('rotativa') && !intro;                      // pliegos con productos oscuros atrás (11/12/2026)
    q.boxes = has('caja') ? (intro ? 1 : d > .45 ? 2 : 1) : 0;
    q.wild = has('caramelo') ? (intro ? 1 : d > .6 ? 2 : 1) : 0;
    return q;
  }
  // Partida del día adaptativa (solo debug): usa el modelo del jugador
  function params(n, mechs) {
    let d = S.D;
    if (n % 5 === 0) d -= .15;                                   // nivel de respiro cada 5
    const r = S.recent.slice(-3);
    if (r.length === 3 && r.reduce((a, x) => a + x, 0) / 3 > 150) d -= .1; // los últimos 3 tardaron más de 2,5 min
    d -= .06 * mechs.length;                                     // cada mecánica suma dificultad: la góndola es un poco más chica
    d = clamp(d);
    const bands = [[3, 3, 0, .15], [3, 4, .15, .35], [3, 5, .35, .65], [3, 6, .65, 1.001]];
    const dv = dev();
    let gi = bands.findIndex(x => d < x[3]); if (dv.smallTouch) gi = Math.min(gi, 2);
    if (mechs.includes('rotativa') && gi === 3) gi = 2;          // con rotativa, una fila menos (la cinta ocupa una)
    const [cols, rows, lo, hi] = bands[gi], f = clamp((d - lo) / (hi - lo)), Sx = cols * rows;
    const names = STATE.shuffle(Object.keys(NAMES), Math.random).sort((a, b) => (S.seen[a] || 0) - (S.seen[b] || 0));
    return mechQ({ d, seed: (Math.random() * 1e9) | 0, cols, rows, types: Math.min(21, Math.round(Sx * (1 + .25 * f))), layers: d > .35 ? 3 : 2,
      free: clamp(Math.round(Sx * (.75 - .1 * f)), 6, 13), W: Sx <= 6 ? 120 : dv.cores <= 2 ? 50 : 80, minRatio: d < .1 ? 0 : 1.6, pool: names }, mechs, d, false);
  }
  const timeFor = (q, g) => {
    if (Number.isInteger(g.seconds) && g.seconds > 0) return g.seconds;
    throw new Error('generation-missing-clock');
  };
  // Partida del día: mismo modelo del jugador (D, effP, productos vistos) y 1 o 2 mecánicas cualquiera.
  // Si una mecánica nunca se vio, la tarjeta de showTapa la explica antes de jugar.
  // La primera Partida del día de una persona es entre fácil y media (góndola de 3x3 con 2 capas y 1 mecánica),
  // sin importar el modelo: para muchos es la única partida del día y tiene que salir bien.
  async function makeDia(k) {
    const r = Math.random, first = !S.diaN, mechs = STATE.shuffle(DIA_MECH, r).slice(0, first || r() < .5 ? 1 : 2);
    const keep = S.D; if (first) S.D = .41;
    let q = params(1, mechs); S.D = keep;
    let g = await gen(q);
    if (!g) { q = params(1, mechs); q.seed++; q.minRatio = 0; g = await gen(q); }
    if (!g) { q = params(1, []); q.minRatio = 0; g = await gen(q); }
    if (!g) throw new Error('generation-no-solution');
    q.pool.slice(0, q.types).forEach(t => S.seen[t] = (S.seen[t] || 0) + 1); store();
    const front = [...new Set(g.sh.flatMap(x => x.f).filter(t => t && HEADS[t]))], t = front[(r() * front.length) | 0] || 'diario';
    const used = g.sh.length > q.cols * q.rows || q.locks.length || q.wraps || q.boxes || q.wild ? mechs : [];
    // Puntos para el ranking: cada venta vale 100 y +30 por cada mecánica del nivel (las mecánicas achican la góndola,
    // así que sin esto un nivel con mecánicas daría menos puntos aunque cueste más).
    return { n: k, seed: g.seed, ver: DIA_VER, generatorVersion: GENERATOR_VER, rulesVersion: 'daily-time-v1',
      cols: q.cols, rows: q.rows, seconds: timeFor(q,g), par: g.par, timingVersion:2, rewardClock:g.rewardClock,
      pts: 100 + 30 * used.length,
      shelves: g.sh, wrap: g.wrap, belt: g.belt, goal: null, D: +q.d.toFixed(2), mechs: used, title: HEADS[t][(r() * 2) | 0], volanta: 'Partida del día',
      tip: used.filter(m => !P.vistas[m]).map(m => MECH[m].tip).join(' ') || null };   // abajo de la góndola, solo la primera vez
  }
  // Partida del día fija (la de Página/12): la misma góndola para todos ese día, armada solo con la fecha.
  // Dificultad igual todos los días. Desde el 25/12/2026 (v5): góndola de 3x7 más la rotativa, 28 tríos y los cinco obstáculos de Aventura.
  // No mira el dispositivo ni el modelo del jugador. Si se cambia algo de acá, cambiar DIA_VER (los días ya jugados cambiarían).
  // v4 (24/12/2026): góndola más alta, para llenar la pantalla del celular. Los días anteriores conservan la suya.
  // v5 (25/12/2026): pedido de Lutte. Es el modo más difícil: el tamaño y los obstáculos de Aventura desde el nivel 26.
  const DIA_VER = 'v5', diaVer = fecha => fecha < '2026-12-24' ? 'v3' : fecha < '2026-12-25' ? 'v4' : DIA_VER;
  const DIA_MECH = ORDER;
  // extra (1 a 50): las partidas que siguen para Asociados; dependen solo del número, así son las mismas para todos y todos los días
  async function makeFija(fecha) {
    const ver = diaVer(fecha), size = ver === 'v3' ? { rows: 3, types: 9, free: 6 } : ver === 'v4' ? { rows: 5, types: 15, free: 10, brisk: 1.9 }
      : { rows: 7, types: 21, groups: 28, free: 14, brisk: 1.9 };
    let h = 2166136261; const key = `kiosco-dia-${ver}|${fecha}`;
    for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
    let s = h >>> 0;
    const r = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const names = Object.keys(NAMES); for (let i = names.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [names[i], names[j]] = [names[j], names[i]]; }
    const mech = DIA_MECH[(r() * DIA_MECH.length) | 0], d = .39, seed = (r() * 1e9) | 0;
    const todo = ver === 'v5', dayMechs = todo ? DIA_MECH.slice() : [mech];
    const base = (mechs, sd, minRatio) => {
      const q = mechQ({ d, seed: sd, cols: 3, ...size, layers: 3, W: 80, minRatio, pool: names }, mechs, d, false);
      return todo && mechs.length ? { ...q, locks: [2, 4], wraps: 3, boxes: 2, wild: 2 } : q;
    };
    let q = base(dayMechs, seed, 1.6), g = await gen(q);
    if (!g) { q = base(dayMechs, seed + 1, 0); g = await gen(q); }
    if (!g) { q = base([], seed + 2, 0); g = await gen(q); }
    if (!g) throw new Error('generation-no-solution');
    const front = [...new Set(g.sh.flatMap(x => x.f).filter(t => t && HEADS[t]))].sort(), t = front[(r() * front.length) | 0] || 'diario';
    const used = q.locks.length || q.wraps || q.belt || q.boxes || q.wild ? dayMechs : [];
    // Sin cartel (tip): cinco renglones achican la góndola y las tarjetas de antes de jugar ya explican cada obstáculo.
    // Con 28 ventas, 100 puntos cada una: la partida tiene que quedar debajo de 5000 (ver daily.js).
    return { n: 1, fecha, ver, generatorVersion: GENERATOR_VER, seed: g.seed, rulesVersion: 'daily-time-v1',
      cols: q.cols, rows: q.rows, seconds: timeFor(q,g), par: g.par, timingVersion:2, rewardClock:g.rewardClock,
      pts: todo ? 100 : 100 + 30 * used.length, shelves: g.sh, wrap: g.wrap, belt: g.belt, goal: null, D: d, mechs: used, title: HEADS[t][(r() * 2) | 0], volanta: 'Partida del día',
      tip: todo ? null : used.filter(m => !P.vistas[m]).map(m => MECH[m].tip).join(' ') || null };
  }
  // fin de una Partida del día: el modelo aprende igual que en Aventura, sin mover el número de nivel.
  // Si la persona salió a la mitad no se aprende nada: no dice cómo juega.
  function learnDia(won, stars, quit) {
    if (M && M.resetAt !== (S.resetAt || 0)) return;
    S.diaN = (S.diaN || 0) + 1; store();
    if (quit) return;
    const skill = skillOf(won, stars);
    if (won) {
      S.effP = S.effP * .65 + (effort()) * .35;
      S.recent = S.recent.concat(Math.round((G.elapsedMs || 0) / 1000)).slice(-5);
      S.D = clamp(S.D + clamp(.12 * (skill - .55), -.15, .15) - (stars === 2 ? .05 : stars === 1 ? .08 : 0));
    } else {
      S.effP = Math.min(2, S.effP * .65 + (1.15) * .35);
      S.D = clamp(S.D + .12 * (0 - .55) - .08);
    }
    // Aventura tiene curva fija: el diario no invalida su tablero ni su tiempo adicional.
    store();
  }
  let pending = null, loadingId = 0, generationEpoch = 0;
  async function makePinned(n, current, install) {
    while (current()) {
      const saved = levelFor(n);
      if (saved) return install(saved);
      const previous = STATE.read(KEY);
      const version = campaignVersion(n), level = await make(n, version);
      if (STATE.read(KEY) !== previous) mergeLocal();
      if (!current()) break;
      const available = levelFor(n);
      if (available) return install(available);
      if (version === campaignVersion(n)) return install(level);
      // Si llegó un pin mientras se generaba, armar la edición que quedó fijada.
    }
    return null;
  }
  // El premio queda en el tablero siguiente. No se acumula al repetir, recargar
  // o retomar una partida, ni cambia la base con que se calculan las estrellas.
  function milestoneBonus(n) {
    return n > 1 && n <= MAX && (n - 1) % 5 === 0 && JOURNEY.won(S, n - 1) ? 10 : 0;
  }
  function prepare() {
    if (S.cur || pending || S.n > MAX) return pending;
    const n = S.n, epoch = generationEpoch, resetAt = S.resetAt || 0;
    const current = () => S.n === n && epoch === generationEpoch && (S.resetAt || 0) === resetAt;
    const request = makePinned(n, current, L => {
      if (!S.cur) {
        const bonus = milestoneBonus(n);
        S.cur = bonus && L.seconds === L.baseSeconds ? { ...L, seconds: L.baseSeconds + bonus } : L;
        S.levelVersions[n] = versionOf(L); store();
      }
      return S.cur;
    })
      .catch(() => null).finally(() => { if (pending === request) pending = null; });
    pending = request; return request;
  }
  function cancelLoading(back) { loadingId++; generationEpoch++; stopGeneration(); pending = null; back(); }
  // Un salto siempre usa el catálogo actual. También al reintentar o avanzar
  // desde el resultado, sin premios por hitos ni ayudas de intentos anteriores.
  async function previewLevel(n, position) {
    if (!preview || !levelNumber(n, MAX)) return;
    const id = ++loadingId;
    let level;
    try { level = await make(n); }
    catch (error) { if (id === loadingId) generationError(() => previewLevel(n, position), map); return; }
    if (id !== loadingId) return;
    S.n = n; S.cur = level; S.fails = 0;
    mapReturn = position ? { n, position } : null;
    startLevel(n, true, level, 'av');
  }
  // Rejugar un nivel ganado. Si se ganó antes de que se guardaran los niveles (antes del 24/11/2026),
  // se arma uno nuevo para ese número la primera vez y queda fijo desde entonces.
  async function replay(n, position = null) {
    if (preview) return previewLevel(n, position);
    if (typeof RESUME !== 'undefined' && RESUME.offer(()=>replay(n, position), n)) return;
    const id = ++loadingId, resetAt = S.resetAt || 0;
    const current = () => id === loadingId && (S.resetAt || 0) === resetAt;
    if (!avLibre(n)) return exclusivo(AV_ASO);
    if (!VIDAS.hay()) return VIDAS.sinVidas();
    if (n === S.n && S.cur) return startLevel(n, false, S.cur, 'av');
    if (!S.lv[n]) {
      generationLoading(() => cancelLoading(map));
      try {
        const L = await makePinned(n, current, level => {
          if (!S.lv[n]) { S.lv[n] = level; S.levelVersions[n] = versionOf(level); store(); }
          return S.lv[n];
        });
        if (!L || !current()) return;
      } catch (e) { if (current()) generationError(() => replay(n), map); return; }
    }
    mapReturn = position ? { n, position } : null;
    startLevel(n, false, S.lv[n], 'av');
  }
  async function play(quiet) {
    if (preview) return previewLevel(S.n);
    if (typeof RESUME !== 'undefined' && RESUME.offer(()=>play(quiet), S.n)) return;
    const id = ++loadingId, resetAt = S.resetAt || 0;
    if (!avLibre(S.n)) return exclusivo(AV_ASO);
    if (!VIDAS.hay()) return VIDAS.sinVidas();
    if (S.n > MAX) return map();
    if (!S.cur) {
      generationLoading(() => cancelLoading(map));
      await prepare();
      if (id !== loadingId || (S.resetAt || 0) !== resetAt) return;
      if (!S.cur) { generationError(() => play(quiet), map); return; }
    }
    startLevel(S.n, quiet, S.cur, 'av');
  }
  const totalStars = () => Object.values(S.done).reduce((a, x) => a + x, 0);
  const levelFor = n => (n === S.n && S.cur) || S.lv[n] || null;
  function replayGoal(n, level = levelFor(n)) { return JOURNEY.goal(S, n, level, starLims); }
  function journey() {
    return JOURNEY.summary(S, BARRIOS, { allowed: avLibre, levelFor, limitsFor: starLims,
      objective: n => {
        const L = levelFor(n), meta = catalogFor(L ? versionOf(L) : campaignVersion(n))?.meta(n);
        return L?.tip || meta?.objective || MECH[ESTRENOS[n]]?.tip || 'Ordená los frentes y descubrí la mercadería de atrás.';
      } });
  }
  let lastJourney = null;
  function resultJourney(n) {
    const view = journey(), previous = lastJourney?.n === n && lastJourney.resetAt === (S.resetAt || 0) ? lastJourney : null;
    const completed = JOURNEY.won(S,n);
    const bonus = completed && S.n === n + 1 && avLibre(S.n) ? milestoneBonus(S.n) : 0;
    return { html: completed ? JOURNEY.resultHTML(view, { n, milestone: previous?.milestone }) : '',
      ...(bonus && previous?.firstWin ? { reward: `<p>Ganaste ${bonus} segundos extra para el nivel ${S.n}.</p>` } : {}),
      completedBarrio: !!previous?.milestone, completedCampaign: view.complete };
  }
  function improve(n) {
    const target = Number.isInteger(+n) && +n >= 1 && +n <= MAX ? +n : journey().improve?.n;
    if (!target || !JOURNEY.won(S, target) || !avLibre(target)) return map();
    return replay(target);
  }
  // fin de un nivel: actualiza el modelo y deja armado el siguiente
  function done(won, stars) {
    if (preview) return 0;
    mergeLocal();
    if (M && M.resetAt !== (S.resetAt || 0)) return;
    let retryBonus = 0;
    const before = won ? journey() : null, beforeGoal = won ? replayGoal(G.n, G.L) : null;
    lastJourney = null;
    if (won) {
      const version = versionOf(G.L), key = `${G.n}@${version}`;
      if (S.debugGranted[G.n]) { delete S.done[G.n]; for (const k in S.levelRecords) if (k.startsWith(`${G.n}@`)) delete S.levelRecords[k]; }
      S.debugGranted[G.n] = false;
      S.bestAttempts = JOURNEY.recordAttempt(S.bestAttempts, { ...G.L, n: G.n }, G.elapsedMs || 0);
      S.levelRecords[key] = Math.max(S.levelRecords[key] ?? 0, stars);
      // El premio por anuncio dura sólo este intento, incluso si se retoma.
      S.levelVersions[G.n] = version;
      S.lv[G.n] = G.cont && G.L.baseSeconds
        ? { ...G.L, seconds: Math.max(G.L.baseSeconds, G.L.seconds - AYUDA.EXTRA_SECONDS) }
        : G.L;
    }
    const finishedJourney = () => {
      if (!won) return;
      const after = journey(), index = Math.floor((G.n - 1) / POR_BARRIO), barrio = after.barrios[index];
      lastJourney = { n: G.n, resetAt: S.resetAt || 0, beforeGoal, elapsedMs: G.elapsedMs, firstWin: !before.levels[G.n-1].won,
        milestone: barrio?.complete && !before.barrios[index].complete ? barrio : null };
    };
    if (G.n !== S.n) {                                              // repetición de un nivel ganado: solo guarda el récord de estrellas
      if (won) { S.done[G.n] = Math.max(S.done[G.n] ?? 0, stars); store(); NUBE.subir(); finishedJourney(); }
      return;
    }
    const skill = skillOf(won, stars), cal = !!G.L.cal;
    if (won) {
      S.effP = S.effP * .65 + (effort()) * .35;
      S.recent = S.recent.concat(Math.round((G.elapsedMs || 0) / 1000)).slice(-5);
      S.done[S.n] = Math.max(S.done[S.n] ?? 0, stars);
      if (cal) S.cal.push(skill);
      // sin 3 estrellas, el próximo nivel baja más (2 estrellas: −0,05 extra; 1 estrella: −0,08)
      else S.D = clamp(S.D + clamp(.12 * (skill - .55), -.15, .15) - (stars === 2 ? .05 : stars === 1 ? .08 : 0));
      S.n++; S.cur = null; S.fails = 0;
      if (S.n === FIJOS + 1) S.D = clamp(.2 + .5 * S.cal.reduce((a, x) => a + x, 0) / Math.max(1, S.cal.length));
      P12.enviar('aventura_nivel', { nivel: G.n, estrellas: stars, nivelActual: S.n, barrio: barrioOf(Math.min(S.n, MAX)).name, estrellasTotales: totalStars() });
    } else {
      if (G.resultHandled === 'time') S.fails++;
      S.effP = Math.min(2, S.effP * .65 + 1.15 * .35);
      // Dos ayudas como máximo. No se ganan abandonando ni cambian las metas.
      if (G.resultHandled === 'time' && S.cur && (cal || S.fails % 2 === 0)) {
        const base = S.cur.baseSeconds || S.cur.seconds;
        const step = Math.max(5, Math.ceil(base / 50) * 5);
        const limit = base + milestoneBonus(S.n) + step * 2;
        retryBonus = Math.max(0, Math.min(step, limit - S.cur.seconds));
        S.cur = { ...S.cur, seconds: S.cur.seconds + retryBonus, baseSeconds: base };
      }
    }
    store(); prepare(); NUBE.subir(); finishedJourney();
    return retryBonus;
  }
  function breakNote() {
    if (breakShown || Date.now() - sessionT0 < 25 * 60000) return '';
    breakShown = true; return '<p>Llevás 25 minutos jugando.</p>';
  }
  let mapN = 0, mapReturn = null, mapHTML = '';
  function map() {
    NUBE.bajar().then(c => { if (c && !$('#map').classList.contains('off')) map(); });
    const box = $('#mapScroll');
    const visibleMap = !$('#map').classList.contains('off');
    const previous = visibleMap ? MAP_SCROLL.capture(box) : G?.mode === 'av' && mapReturn?.n === G.n ? mapReturn.position : null;
    if (!visibleMap) mapReturn = null;
    if (preview && !visibleMap && G?.mode === 'av') {
      const field = $('#debugLevel');
      field.value = G.n;
      field.oninput();
    }
    const cambio = armarMapa(previous);
    if (!preview && mapN && S.n > mapN) SND.play('nivel-desbloquea', { delay: .3 }); mapN = S.n;
    show('#map'); VIDAS.pintar();
    // el no Asociado que ya ganó los niveles para todos llega a rejugar: el mapa abre en esos niveles, no en los candados
    const abiertos = S.n <= MAX && !avLibre(S.n) ? box.querySelector('.journey-barrio:has(.lvl.done)') : null;
    MAP_SCROLL.place(box, abiertos || box.querySelector('.journey-barrio[data-current]'), previous);
    if (!preview) prepare();
    return cambio;
  }
  // Arma los barrios sólo si algo cambió desde la última vez. También se llama con el inicio a la vista, para abrir el mapa sin espera.
  function armarMapa(previous = null, oculto = false) {
    const box = $('#mapScroll'), view = journey(), esc = JOURNEY.escape;
    const lockIco = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
    const doneIco = '<svg class="icon ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    const stars = k => `<span class="st">${[1, 2, 3].map(i => STAR(k >= i)).join('')}</span>`;
    function tile(level) {
      const { n, state, won, allowed } = level, current = n === view.current;
      if (preview) {
        const seconds = CAMPAIGN.meta(n).seconds;
        const label = esc(`Jugar nivel ${n} de prueba. Tiempo base de ${seconds} segundos.`);
        return `<button class="tag lvl dbgopen" data-n="${n}" data-state="available" aria-label="${label}"><b>${n}</b><span class="play-label">${CLOCK.format(seconds)}</span></button>`;
      }
      const debugOpen = DBG.todos && state === 'closed';
      const closed = state === 'closed' && !debugOpen, membership = !closed && !allowed;
      const cls = closed ? 'lock' : membership ? 'lock aso' : current ? 'cur' : won ? 'done' : debugOpen ? 'dbgopen' : 'available';
      const earned = won ? `Ganado con ${level.stars} ${level.stars === 1 ? 'estrella' : 'estrellas'}. ` : '';
      const action = closed ? 'Cerrado.' : membership ? 'Para Asociados de Página/12.' :
        current ? 'Jugar.' : won ? 'Volver a jugar.' : 'Desbloqueado, sin registro de victoria.';
      const label = esc(`Nivel ${n}. ${current ? 'Actual. ' : ''}${earned}${action}`);
      // Cada ficha comunica un solo estado. El número siempre es el destino del toque.
      const sign = closed || membership ? lockIco : current ? '<span class="play-label">Jugar</span>' :
        won ? (level.stars ? stars(level.stars) : doneIco) : '';
      return `<button class="tag lvl ${cls}" data-n="${n}" data-state="${state}" ${closed ? 'disabled aria-disabled="true"' : ''} ${current ? 'aria-current="step"' : ''} aria-label="${label}"><span class="fachada" aria-hidden="true"><i class="balcon"></i><i class="entrada"></i><i class="marquesina"></i></span><span class="chapa" aria-hidden="true"><b>${n}</b>${sign}</span></button>`;
    }
    const html = view.barrios.map(barrio => {
      const id = 'barrio-' + barrio.index;
      const status = barrio.current && !view.current ? (view.complete ? '¡Completaste los 80 niveles!' : 'Llegaste al último nivel.') :
        barrio.current && !avLibre(view.current) ? 'Para Asociados' : '';
      return `<section class="journey-barrio" data-barrio="${barrio.index}" ${barrio.current ? 'data-current' : ''} aria-labelledby="${id}">` +
        `<div class="calle"><span role="img" aria-label="${barrio.won} de 10 niveles ganados">${doneIco}${barrio.won}/10</span>` +
        `<h2 class="journey-summary" id="${id}">${esc(barrio.name)}</h2>` +
        `<span role="img" aria-label="${barrio.stars} de 30 estrellas">${STAR(true)}${barrio.stars}/30</span></div>` +
        (status ? `<p class="journey-status">${status}</p>` : '') +
        `<div class="journey-levels"><div class="row">${barrio.levels.slice(0, 5).map(tile).join('')}</div>` +
        `<div class="row">${barrio.levels.slice(5).map(tile).join('')}</div></div></section>`;
    }).join('');
    const cambio = html !== mapHTML || !box.firstElementChild;
    if (cambio) { box.innerHTML = html; mapHTML = html; }
    else if (oculto) return false;
    const cur = box.querySelector('.lvl.cur');
    if (cur) cur.onclick = () => { SND.play('nivel-abierto'); play(); };
    box.querySelectorAll('.lvl.aso').forEach(b => b.onclick = () => { SND.play('nivel-bloqueado'); exclusivo(AV_ASO); });
    box.querySelectorAll('.lvl.done, .lvl.available, .lvl.dbgopen').forEach(b => b.onclick = () => { SND.play('nivel-abierto'); replay(+b.dataset.n, MAP_SCROLL.capture(box, b)); });
    $('#map').dispatchEvent(new CustomEvent('armar-cuadras', { detail: previous }));
    return cambio;
  }
  $('#map')?.addEventListener?.('preparar', () => { if ($('#map').classList.contains('off')) armarMapa(null, true); });
  function reset() { loadingId++; generationEpoch++; stopGeneration(); S = fresh(); S.resetAt = Date.now(); pending = null; lastJourney = null; mapReturn = null; if(typeof RESUME!=='undefined')RESUME.clear(); store(); NUBE.subir(); }
  // debug: el nivel actual pasa a ser n; los anteriores sin registro se habilitan con 3 estrellas sintéticas.
  function ir(n) {
    n = clamp(Math.round(+n) || 1, 1, MAX);
    for (let i = 1; i < n; i++) if (!Object.hasOwn(S.done,i)) { S.done[i] = 3; S.debugGranted[i] = true; }
    S.n = n; S.cur = null; S.fails = 0; store(); NUBE.subir(); prepare();
  }
  // debug: todos los niveles anteriores al actual quedan con k estrellas
  function estrellas(k) { for (let i = 1; i < S.n; i++) S.done[i] = k; store(); NUBE.subir(); }
  NUBE.bajar(true);   // al abrir el juego
  return { ir, estrellas, replay, ev, begin, done, play, map, reset, breakNote, barrioOf, ESTRENOS, makeDia, makeFija, learnDia,
    journey, replayGoal, resultJourney, improve,
    saveStatus: NUBE.saveStatus, onSaveStatus: NUBE.onSaveStatus,
    generationError, generationLoading, cancelGeneration: () => { loadingId++; generationEpoch++; stopGeneration(); pending = null; },
    versionInfo: () => ({ campaignVersion: activeCampaignVersion(), rulesVersion: catalogFor(activeCampaignVersion())?.rulesVersion || RULES_VERSION, generatorVersion: GENERATOR_VER, dailyVersion: DIA_VER }),
    descriptor: n => {
      const L = (n === S.n && S.cur) || S.lv[n], version = L ? versionOf(L) : campaignVersion(n);
      return { n, campaignVersion: version, levelId: L?.levelId || `av:v${version}:${n}`,
        seed: L?.seed ?? null, rulesVersion: L?.rulesVersion || catalogFor(version)?.rulesVersion || RULES_VERSION };
    },
    MAX, BARRIOS, get S() { return S; } };
})();

