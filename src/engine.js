/* Motor del Kiosco de Página/12: reglas + solucionador.
   Estado compacto: {m: ventas hechas, sh: [{f:[t|null x3], b:[[t|null x3], ...], k: ventas para abrir la persiana (0 = abierto)}],
                     cols, rows (para saber qué estantes están pegados; los que pasan de cols*rows son pliegos de la rotativa),
                     goal, g: siempre null y 0. Eran del pedido, que se sacó el 22/12/2026. Quedan para leer partidas guardadas}
   Productos especiales: 'caja' (ocupa un lugar, no se mueve, se abre con una venta en un estante pegado: un estante con caja no puede vender)
                         'caramelo' (completa cualquier venta: 2 iguales + 1 caramelo, o 3 caramelos; desde el 11/12/2026 no se mueve: se vende en su estante) */
(function (root) {
  const E = {};
  const BOX = E.BOX = 'caja', WILD = E.WILD = 'caramelo';
  E.clone = s => ({ m: s.m, g: s.g || 0, goal: s.goal, cols: s.cols, rows: s.rows,
    sh: s.sh.map(x => ({ f: x.f.slice(), b: x.b.map(r => r.slice()), k: x.k })) });
  E.isOpen = (s, i) => s.sh[i].k <= s.m;
  E.cnt = r => (r[0] != null) + (r[1] != null) + (r[2] != null);

  // ¿Estos 3 lugares hacen una venta? Devuelve el producto vendido ('caramelo' si son 3 caramelos), o null.
  E.sale = function (r) {
    if (r[0] == null || r[1] == null || r[2] == null) return null;
    let t = null;
    for (const u of r) { if (u === BOX) return null; if (u === WILD) continue; if (t && u !== t) return null; t = u; }
    return t || WILD;
  };
  // Estantes pegados (arriba, abajo, izquierda, derecha). Un pliego de la rotativa solo se toca a sí mismo.
  E.near = function (s, i) {
    const c = s.cols, R = s.rows;
    if (!c || i >= c * R) return [i];
    const out = [i], col = i % c, row = Math.floor(i / c);
    if (col > 0) out.push(i - 1); if (col < c - 1) out.push(i + 1);
    if (row > 0) out.push(i - c); if (row < R - 1) out.push(i + c);
    return out;
  };

  // Resuelve un estante: ventas, cajas que se abren y avance de la capa de atrás.
  E.resolve = function (s, i) {
    const x = s.sh[i];
    for (;;) {
      const n = E.cnt(x.f), t = n === 3 ? E.sale(x.f) : null;
      if (t) {
        const usoCaramelo = t !== WILD && x.f.includes(WILD);
        // En una recuperación, avisar también qué se vendió y qué capa avanzó.
        // El solucionador sólo necesita los tipos y no instala observadores.
        if (s.onSale) s.onSale(i, t);
        x.f = [null, null, null]; s.m++;
        const otros = usoCaramelo ? E.vuelto(s, t).filter(j => j !== i) : [];
        for (const j of E.near(s, i)) {
          const y = s.sh[j];
          if (y.f.includes(BOX)) { y.f = y.f.map(u => u === BOX ? null : u); if (j !== i) E.resolve(s, j); }
        }
        otros.forEach(j => E.resolve(s, j));
        continue;
      }
      if (n === 0 && x.b.length) { x.f = x.b.shift(); if (s.onLayer) s.onLayer(i); continue; }
      break;
    }
  };
  // Vuelto (30/11/2026): si un caramelo completó la venta de t y a t le quedan piezas que ya no alcanzan para un trío
  // (su cantidad no es múltiplo de 3), esas piezas se convierten en caramelos. Sin esto, usar el caramelo con otro producto
  // dejaba al producto que reemplazaba con 2 piezas y el nivel sin solución. Primero se convierten las del frente.
  E.vuelto = function (s, t) {
    const lug = [];
    s.sh.forEach((x, i) => x.f.forEach((u, k) => u === t && lug.push([x.f, k, i])));
    s.sh.forEach(x => x.b.forEach(r => r.forEach((u, k) => u === t && lug.push([r, k, -1]))));
    const tocados = new Set();
    lug.slice(0, lug.length % 3).forEach(([r, k, i]) => { r[k] = WILD; if (i >= 0) tocados.add(i); });
    return [...tocados];   // estantes cuyo frente cambió: pueden haber quedado con una venta
  };
  E.move = function (s, a, sa, b, sb) {
    const t = s.sh[a].f[sa];
    s.sh[a].f[sa] = null; s.sh[b].f[sb] = t;
    E.resolve(s, b); E.resolve(s, a);
    return s;
  };
  // Ganar: vaciar la góndola.
  E.solved = s => s.sh.every(x => E.cnt(x.f) === 0 && x.b.length === 0);
  E.itemsLeft = s => s.sh.reduce((a, x) => a + E.cnt(x.f) + x.b.reduce((c, r) => c + E.cnt(r), 0), 0);

  const sortRow = r => r.filter(v => v != null).sort().join(',');
  E.key = s => (s.g || 0) + '#' + s.sh.map(x => (x.k > s.m ? 'L' + (x.k - s.m) : '') + sortRow(x.f) + '|' + x.b.map(sortRow).join('/')).join(';');

  // Movidas posibles (deduplicadas por tipo de origen y por estante destino equivalente)
  E.moves = function (s) {
    const out = [], dests = [];
    s.sh.forEach((x, i) => {
      if (!E.isOpen(s, i)) return;
      const free = x.f.indexOf(null);
      if (free < 0) return;
      const sig = sortRow(x.f) + '|' + x.b.map(sortRow).join('/');
      dests.push({ i, free, sig });
    });
    s.sh.forEach((x, a) => {
      if (!E.isOpen(s, a)) return;
      const done = new Set();
      x.f.forEach((t, sa) => {
        if (t == null || t === BOX || t === WILD || done.has(t)) return;   // la caja y el caramelo no se mueven
        done.add(t);
        const ds = new Set();
        const srcN = E.cnt(x.f);
        let pairOther = false;
        if (E.prune) { const c = {}; x.f.forEach(u => { if (u != null && u !== t && u !== BOX) c[u] = (c[u] || 0) + 1; }); pairOther = Object.values(c).some(v => v >= 2) || x.f.includes(BOX); }
        for (const d of dests) {
          if (d.i === a) continue;
          if (E.prune) {
            const df = s.sh[d.i].f;
            const fits = d.sig[0] === '|' || df.includes(t) || (t === WILD && E.cnt(df) > 0) || df.includes(WILD);
            if (!(srcN === 1 || pairOther || fits)) continue;
          }
          if (ds.has(d.sig)) continue; ds.add(d.sig);
          out.push([a, sa, d.i, d.free, t]);
        }
      });
    });
    return out;
  };

  // Heurística: por cada tipo, cuántas piezas le faltan para tener 3 en un mismo frente.
  E.h = function (s) {
    const tot = {}, best = {};
    let boxes = 0, hidden = 0, wild = 0;
    s.sh.forEach(x => {
      const c = {};
      x.f.forEach(t => { if (t == null) return; if (t === BOX) { boxes++; return; } if (t === WILD) { wild++; return; } c[t] = (c[t] || 0) + 1; tot[t] = (tot[t] || 0) + 1; });
      for (const t in c) best[t] = Math.max(best[t] || 0, c[t]);
      x.b.forEach(r => r.forEach(t => { if (t == null) return; hidden++; if (t === WILD) wild++; else tot[t] = (tot[t] || 0) + 1; }));
    });
    let h = 0;
    for (const t in tot) h += 3 - (best[t] || 0);
    return h + hidden * 0.15 + boxes * .5 + wild * .5;
  };

  // Búsqueda en haz: devuelve la secuencia de movidas más corta que encuentra.
  E.prune = false;
  E.solveP = function (s0, W) { E.prune = true; let r = E.solve(s0, W); E.prune = false; return r; };
  E.solve = function (s0, W, maxDepth) {
    W = W || 800; maxDepth = maxDepth || 400;
    if (E.solved(s0)) return [];
    let beam = [{ s: s0, p: null, mv: null }];
    const seen = new Set([E.key(s0)]);
    for (let d = 0; d < maxDepth; d++) {
      const next = [];
      for (const node of beam) {
        for (const mv of E.moves(node.s)) {
          const ns = E.move(E.clone(node.s), mv[0], mv[1], mv[2], mv[3]);
          const nn = { s: ns, p: node, mv };
          if (E.solved(ns)) {
            const path = []; let n = nn;
            while (n.p) { path.unshift(n.mv); n = n.p; }
            return path;
          }
          const k = E.key(ns);
          if (seen.has(k)) continue;
          seen.add(k);
          nn.f = E.h(ns) + ns.m * -0.01;
          next.push(nn);
        }
      }
      if (!next.length) return null;
      next.sort((x, y) => x.f - y.f);
      beam = next.length > W ? next.slice(0, W) : next;
    }
    return null;
  };

  E.stuck = s => E.moves(s).length === 0 && !E.solved(s);

  if (typeof module !== 'undefined') module.exports = E; else root.KE = E;
})(this);
