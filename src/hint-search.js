/* Esta función se copia completa al Worker. Todas sus dependencias se pasan por argumento. */
function searchHint(KE, request) {
  const { state, budget, visible, possible, wrapped, solution } = request || {};
  if (!Number.isSafeInteger(budget) || budget < 1 || !Array.isArray(state?.sh) ||
      !state.sh.length || KE.solved(state)) return null;

  const cells = state.sh.length * 3;
  const shelf = index => Math.floor(index / 3);
  const slot = index => index % 3;
  const shown = (matrix, index) => matrix?.[shelf(index)]?.[slot(index)] === true;
  function pairs(positions) {
    const grid = Array.from({ length: cells }, () => new Uint8Array(cells));
    for (const position of positions) {
      const onScreen = [];
      for (let index = 0; index < cells; index++) if (shown(position, index)) onScreen.push(index);
      for (const from of onScreen) {
        for (const to of onScreen) if (shelf(from) !== shelf(to)) grid[from][to] = 1;
      }
    }
    return grid;
  }
  const here = pairs([visible]);
  const canReach = pairs([visible, ...(Array.isArray(possible) ? possible : [])]);
  const targets = canReach.map(row => Array.from(row.keys()).filter(index => row[index]));
  // En una casilla con distinta visibilidad importa el orden de los productos, incluso en las capas de atrás.
  const signatures = targets.map(row => row.join(','));
  const groups = signatures.map((signature, index) => {
    const first = shelf(index) * 3;
    for (let other = first; other < index; other++) if (signatures[other] === signature) return other;
    return index;
  });
  const positionsMatter = groups.some((group, index) => group !== shelf(index) * 3);
  const keyFor = positionsMatter ? s => JSON.stringify(s) : s => KE.key(s);

  function legal(s, [a, sa, b, sb]) {
    if (![a, sa, b, sb].every(Number.isSafeInteger) || a === b || sa < 0 || sa > 2 || sb < 0 || sb > 2) return false;
    const from = s.sh[a], to = s.sh[b];
    if (!from || !to || !KE.isOpen(s, a) || !KE.isOpen(s, b) || to.f[sb] !== null) return false;
    const product = from.f[sa];
    return product != null && product !== KE.BOX && product !== KE.WILD;
  }
  function firstRank(from, to) {
    if (shown(wrapped, from)) return 3;
    const a = shelf(from), b = shelf(to), row = state.sh[b].f.slice();
    row[slot(to)] = state.sh[a].f[slot(from)];
    if (!KE.sale(row)) return 1;
    if (wrapped?.[b]?.some(Boolean)) return 2;
    return KE.near(state, b).some(index => wrapped?.[index]?.some(Boolean)) ? 0 : 1;
  }

  // La primera pasada conserva los movimientos que arman una venta, liberan un frente o preparan un par.
  function useful(s, a, sa, b) {
    const origin = s.sh[a].f, target = s.sh[b], product = origin[sa];
    if (KE.cnt(origin) === 1 || origin.includes(KE.BOX) || target.f.includes(product) || target.f.includes(KE.WILD) ||
        (!KE.cnt(target.f) && !target.b.length)) return true;
    const rest = origin.filter(item => item != null && item !== product);
    return rest.length === 2 && rest[0] === rest[1];
  }

  function checkReference() {
    if (!Array.isArray(solution)) return null;
    const s = KE.clone(state), path = [];
    for (const entry of solution) {
      if (!Array.isArray(entry) || path.length >= budget) return null;
      const move = entry.slice(0, 4);
      if (!legal(s, move)) return null;
      const [a, sa, b, sb] = move;
      if (!canReach[a * 3 + sa][b * 3 + sb]) return null;
      KE.move(s, a, sa, b, sb); path.push(move);
      if (KE.solved(s)) return path;
    }
    return null;
  }

  const reference = checkReference();
  if (reference && fitsInitial(reference[0])) return reference;
  function fitsInitial([a,sa,b,sb]) {
    return visible?.[a]?.[sa] && visible?.[b]?.[sb] && !wrapped?.[a]?.[sa];
  }
  // También funciona fuera de la ruta del catálogo y en góndolas de 25 estantes.
  if (typeof visibleRoute === 'function') {
    for (let seed = 0; seed < 12; seed++) {
      const route = visibleRoute(KE, state, wrapped, seed, seed < 8 ? {visible} : {});
      if (route?.path.length && route.path.length <= budget &&
          route.path.every(([a,sa,b,sb]) => canReach[a*3+sa][b*3+sb]))
        return route.path.map(mv => mv.slice(0,4));
    }
  }
  const first = [];
  for (let from = 0; from < cells; from++) {
    for (const to of targets[from]) {
      const move = [shelf(from), slot(from), shelf(to), slot(to)];
      if (legal(state, move)) first.push({ move, visible: Boolean(here[from][to]), rank: firstRank(from, to) });
    }
  }
  first.sort((a, b) => a.rank - b.rank);

  function resumePath(node) {
    const path = [];
    for (let n = node; n.move; n = n.parent) path.push(n.move);
    return path.reverse();
  }
  function scan(starts, limit, width, fast = false) {
    if (!starts.length) return null;
    const seed = { state, rank: 0, parent: null, move: null }, seen = new Set([keyFor(state)]);
    let frontier = [seed], work = 0;
    for (let depth = 0; depth < Math.min(budget, 64) && frontier.length; depth++) {
      const next = new Map();
      function tryMove(parent, move, rank) {
        if (work >= limit) return null;
        work++;
        const s = KE.move(KE.clone(parent.state), ...move);
        if (KE.solved(s)) return resumePath({ parent, move });
        const key = keyFor(s);
        if (seen.has(key) || (next.has(key) && next.get(key).rank <= rank)) return null;
        const score = KE.h(s) - s.m * .01;
        next.set(key, { key, score, state: s, parent, move, rank });
        return null;
      }
      if (!depth) {
        for (const entry of starts) {
          if (fast && !useful(state, ...entry.move)) continue;
          const answer = tryMove(seed, entry.move, entry.rank);
          if (answer) return answer;
        }
      } else {
        for (const parent of frontier) {
          const s = parent.state;
          if (fast) {
            for (const [a, sa, b, sb] of KE.moves(s)) {
              if (!canReach[a * 3 + sa][b * 3 + sb] || !useful(s, a, sa, b)) continue;
              const answer = tryMove(parent, [a, sa, b, sb], parent.rank);
              if (answer) return answer;
              if (work >= limit) break;
            }
            if (work >= limit) break;
            continue;
          }
          const open = s.sh.map((_, index) => KE.isOpen(s, index));
          const origins = new Set();
          for (let from = 0; from < cells && work < limit; from++) {
            const a = shelf(from), sa = slot(from), product = s.sh[a].f[sa];
            if (!open[a] || product == null || product === KE.BOX || product === KE.WILD) continue;
            const origin = groups[from] + ':' + product;
            if (origins.has(origin)) continue;
            origins.add(origin);
            const destinations = new Set();
            for (const to of targets[from]) {
              const b = shelf(to), sb = slot(to);
              if (!open[b] || s.sh[b].f[sb] !== null || destinations.has(groups[to])) continue;
              destinations.add(groups[to]);
              const answer = tryMove(parent, [a, sa, b, sb], parent.rank);
              if (answer) return answer;
              if (work >= limit) break;
            }
          }
          if (work >= limit) break;
        }
      }
      if (work >= limit) break;
      frontier = [...next.values()].sort((a, b) => a.score - b.score || a.rank - b.rank).slice(0, width);
      for (const node of frontier) seen.add(node.key);
    }
    return null;
  }

  function fromPosition(current) {
    const roots = first.filter(entry => entry.visible === current);
    if (!roots.length) return null;
    const known = roots.filter(entry => entry.rank < 2);
    const sameReference = reference && roots.find(entry => entry.move.every((value, index) => value === reference[0][index]));
    if (sameReference && sameReference.rank < 2) return reference;
    return scan(known, current ? 90000 : 40000, 80, true) ||
      scan(known, current ? 34000 : 16000, 36) || (sameReference && reference) ||
      scan(roots.filter(entry => entry.rank >= 2), current ? 16000 : 10000, 40, true);
  }

  return fromPosition(true) || fromPosition(false) || null;
}

if (typeof module !== 'undefined' && module.exports) module.exports = searchHint;
