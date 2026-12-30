/* Datos del Diario. Se valida con la composición guardada, nunca con el catálogo
   vigente. Una acción pendiente se liquida con el motor, sin repetir sonido,
   tutorial, eventos, premios ni cobros de pistas. */
const DAILY_SAVE = (() => {
  const count = (n, max = 1000000) => Number.isSafeInteger(n) && n >= 0 && n <= max;
  const obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const text = s => typeof s === 'string' && s.length <= 2000 && !/[<>]/.test(s);
  const product = t => typeof t === 'string' && (t === 'caja' || t === 'caramelo' ||
    (typeof NAMES !== 'undefined' ? Object.hasOwn(NAMES,t) : /^[a-z]{1,32}$/.test(t)));
  const row = (r, valid) => Array.isArray(r) && r.length === 3 && r.every(it => it === null || valid(it));
  const shelf = (x, valid) => obj(x) && count(x.k ?? 0) && row(x.f,valid) &&
    Array.isArray(x.b) && x.b.length <= 30 && x.b.every(r => row(r,valid));
  function level(L, date) {
    if (!obj(L) || (L.fecha != null && L.fecha !== date) || (L.ver != null && !['v3','v4','v5'].includes(L.ver)) ||
        L.rulesVersion !== 'daily-time-v1' || (L.generatorVersion != null && L.generatorVersion !== 3) ||
        (L.calendarVersion != null && L.calendarVersion !== L.ver) || (L.sourceCampaignVersion != null && !count(L.sourceCampaignVersion))) return false;
    if (!L.cols || !L.rows || !count(L.cols,5) || !count(L.rows,8) || !count(L.belt ?? 0,20) ||
        !L.seconds || !count(L.seconds,3600) || (L.baseSeconds!=null && (!L.baseSeconds || !count(L.baseSeconds,3600))) ||
        !count(L.par,1000) || !Array.isArray(L.shelves) || L.shelves.length > 26 ||
        L.shelves.length !== L.cols * L.rows + (L.belt || 0) ||
        !L.shelves.every((x,i) => shelf(x,product) && !!x.belt === (i >= L.cols * L.rows))) return false;
    for (const key of ['pts','s2','s3']) if (L[key] != null && !count(L[key],10000)) return false;
    for (const key of ['title','volanta','tip','levelId']) if (L[key] != null && !text(L[key])) return false;
    for (const field of [L.mechs,L.mech]) if (field != null && (!Array.isArray(field) ||
      field.some(m => !['persiana','caja','envuelto','rotativa','caramelo'].includes(m)))) return false;
    if (L.goal != null) return false;
    if (L.wrap != null && (!Array.isArray(L.wrap) || !L.wrap.every(p => {
      if (!Array.isArray(p) || p.length !== 3 || !p.every(i => count(i,100))) return false;
      const x = L.shelves[p[0]];
      return !!(p[1] ? x?.b[p[1]-1] : x?.f)?.[p[2]];
    }))) return false;
    return L.shelves.some(x => x.f.some(Boolean));
  }
  const coords = (mv,L) => Array.isArray(mv) && mv.length === 4 && mv[0] !== mv[2] &&
    mv.every((n,i) => count(n,i%2 ? 2 : L.shelves.length-1));
  function validSnap(s,L) {
    const types = L.shelves.flatMap(x => [x.f,...x.b].flat().filter(Boolean));
    const boxes = types.filter(t => t === 'caja').length;
    function board(c) {
      if (!obj(c) || !count(c.used,Number.MAX_SAFE_INTEGER) || !count(c.score) || !count(c.m,types.length/3) ||
          !count(c.g ?? 0,0) || !Array.isArray(c.sh) || c.sh.length !== L.shelves.length) return false;
      const ids = new Set();
      let remaining = 0;
      const item = it => {
        if (!obj(it) || !count(it.id,types.length-1) || ids.has(it.id) || typeof it.w !== 'boolean' ||
            (types[it.id] !== it.t && !(it.t === 'caramelo' && types[it.id] !== 'caja'))) return false;
        ids.add(it.id);
        if (it.t === 'caja') remaining++;
        return true;
      };
      return c.sh.every((x,i) => shelf(x,item) && (x.k ?? 0) === (L.shelves[i].k ?? 0) &&
        !!x.belt === !!L.shelves[i].belt) && types.length - ids.size === 3*c.m + boxes - remaining;
    }
    if (!board(s) || !count(s.elapsedMs,L.seconds*1000) || !count(s.pen ?? 0) || !count(s.undos ?? 0,100) || !count(s.boardRevision ?? 0) ||
        (s.box != null && (!Array.isArray(s.box) || s.box.length > types.length || !s.box.every(product)))) return false;
    const h = s.paidHint;
    if (h != null && (!coords(h.mv,L) || !count(h.revision) || typeof h.key !== 'string' || h.key.length > 100000)) return false;
    return s.hist == null || (Array.isArray(s.hist) && s.hist.length <= s.used &&
      s.hist.every((p,i) => board(p) && p.used < s.used && (!i || s.hist[i-1].used < p.used) && count(p.box ?? 0,types.length)));
  }
  // La operación es pura para el guardado de entrada. Los IDs, envoltorios y
  // productos de la caja son necesarios para dibujar y para Deshacer.
  function project(L,s,mv) {
    if (!coords(mv,L) || !s) return null;
    const [a,sa,b,sb] = mv, from = s.sh[a], to = s.sh[b], it = from.f[sa];
    if (!it || ['caja','caramelo'].includes(it.t) || to.f[sb] !== null || from.k > s.m || to.k > s.m) return null;
    const {used,score,m,g=0} = s, sh = JSON.parse(JSON.stringify(s.sh)), box = [...(s.box || [])];
    const hist = [...(s.hist || []), {sh:s.sh,used,score,m,g,box:box.length}];
    const types = r => r.map(item => item?.t ?? null);
    const state = { m,g,cols:L.cols,rows:L.rows,goal:L.goal,sh:sh.map(x => ({f:types(x.f),b:x.b.map(types),k:x.k})),
      onSale(i,t) {
        box.push(t);
        for (const j of KE.near(state,i)) for (const item of sh[j].f) if (item) item.w = false;
      },
      onLayer(i) { sh[i].f = sh[i].b.shift(); } };
    sh[b].f[sb] = sh[a].f[sa]; sh[a].f[sa] = null;
    KE.move(state,...mv);
    const sync = (r,values) => values.map((t,i) => t === null ? null : {...r[i],t});
    sh.forEach((x,i) => {
      x.f = sync(x.f,state.sh[i].f);
      x.b = x.b.map((r,j) => sync(r,state.sh[i].b[j]));
    });
    return {...s,sh,box,hist,used:used+1,score:score+(state.m-m)*(L.pts || 100),m:state.m,g:state.g,
      paidHint:null,boardRevision:(s.boardRevision || 0)+1};
  }
  function attempt(e,date) {
    if (!obj(e) || !level(e.L,date) || !count(e.k) || !count(e.hints ?? 0,100) ||
        (e.id != null && (!text(e.id) || !e.id)) || (e.snap != null && !validSnap(e.snap,e.L))) return false;
    return e.pending == null || !!(e.id && e.snap && project(e.L,e.snap,e.pending));
  }
  const result = j => obj(j) && ['ganó','perdió'].includes(j.estado) && ['gold','silver','bronze'].includes(j.medal) &&
    count(j.puntos) && count(j.movimientos,Number.MAX_SAFE_INTEGER) && (j.estrellas == null || count(j.estrellas,3)) &&
    (j.elapsedMs == null || count(j.elapsedMs,3600000)) &&
    (j.estado !== 'perdió' || j.medal === 'bronze') &&
    (j.breakdown == null || (count(j.breakdown.salesPoints) && count(j.breakdown.penalty) &&
      count(j.breakdown.timeBonus ?? j.breakdown.movesBonus)));
  // Las ediciones anteriores no tenían reloj. Mantener los resultados cerrados y
  // soltar sólo la reserva inconclusa para que el nuevo tablero sea gratuito.
  const previous = L => obj(L) && L.seconds == null && count(L.moves,1000) && L.moves > 0 &&
    (L.rulesVersion == null || L.rulesVersion === 'daily-score-v1');
  function day(input,date,strict = true) {
    if (!obj(input) || input.fecha !== date || !Array.isArray(input.jugadas) ||
        !count(input.updatedAt ?? 0,Number.MAX_SAFE_INTEGER-1) || !count(input.revision ?? 0,Number.MAX_SAFE_INTEGER-1) ||
        (input.changeId != null && !text(input.changeId)) || !count(input.extra ?? 0,1)) return null;
    const s = {...input,jugadas:[]};
    let e = input.enCurso;
    if (s.L != null && !level(s.L,date)) { if (strict && !previous(s.L)) return null; delete s.L; }
    const previousAttempt = previous(e?.L) && e.k === input.jugadas.length-1 && input.jugadas[e.k]?.estado === 'jugando';
    if (previousAttempt) e = null;
    if (!strict && obj(e?.snap) && !attempt(e,date)) {
      // Un historial incompleto no invalida por sí solo la posición actual.
      e = {...e,snap:{...e.snap,hist:[],paidHint:null}};
      if (!attempt(e,date)) delete e.pending;
    }
    const active = e && attempt(e,date) && e.k === input.jugadas.length-1 && input.jugadas[e.k]?.estado === 'jugando' &&
      (!input.jugadas[e.k].id || input.jugadas[e.k].id === e.id);
    if (e != null && !active && strict) return null;
    delete s.enCurso;
    for (const [k,j] of input.jugadas.entries()) {
      if (previousAttempt && k === input.enCurso.k) continue;
      if (active && e.k === k) {
        s.enCurso = {...e,k:s.jugadas.length}; s.jugadas.push(j);
      } else if (result(j)) s.jugadas.push(j);
      else if (strict) return null;
    }
    return s;
  }
  return {day,project,count};
})();
