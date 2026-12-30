'use strict';
const vm = require('node:vm');
const { hash, plain, initialState } = require('./level-audit-runtime.cjs');

function engine(snapshot, events = false) {
  let source = snapshot.sources['engine.js'];
  if (events) {
    // Snapshots históricos anteriores a los observadores de recuperación del Diario.
    const patches = [
      [/\bs\.onSale\b/, 'x.f = [null, null, null]; s.m++;', 'if (s.onSale) s.onSale(i, t); x.f = [null, null, null]; s.m++;'],
      [/\bs\.onLayer\b/, 'x.f = x.b.shift(); continue;', 'x.f = x.b.shift(); if (s.onLayer) s.onLayer(i); continue;']
    ];
    for (const [hook, from, to] of patches) {
      if (hook.test(source)) continue;
      if (source.split(from).length !== 2) throw Error('Cambió un punto de instrumentación del motor: ' + from);
      source = source.replace(from, to);
    }
  }
  const context = vm.createContext({ console });
  vm.runInContext(source, context, { filename: 'engine-audit.js' });
  const E = context.KE;
  if (events) {
    const move = E.move;
    E.move = (state, a, sa, b, sb) => {
      const observe = E.__auditObserver;
      if (!observe) return move(state, a, sa, b, sb);
      const { onSale, onLayer } = state;
      observe({ type: 'move', from: [a, sa], to: [b, sb] }, state);
      state.onSale = (i, t) => { observe({ type: 'sale', shelf: i, product: t }, state); onSale?.call(state, i, t); };
      state.onLayer = i => { observe({ type: 'advance', shelf: i }, state); onLayer?.call(state, i); };
      try { return move(state, a, sa, b, sb); }
      finally {
        if (onSale === undefined) delete state.onSale; else state.onSale = onSale;
        if (onLayer === undefined) delete state.onLayer; else state.onLayer = onLayer;
      }
    };
  }
  return E;
}

function legalMove(state, move, E) {
  const [a, sa, b, sb] = move;
  return [a, sa, b, sb].every(Number.isInteger) && a !== b && state.sh[a] && state.sh[b] &&
    sa >= 0 && sa < 3 && sb >= 0 && sb < 3 && E.isOpen(state, a) && E.isOpen(state, b) &&
    state.sh[a].f[sa] != null && ![E.BOX, E.WILD].includes(state.sh[a].f[sa]) && state.sh[b].f[sb] == null;
}
function allMoves(state, E) {
  const moves = [];
  state.sh.forEach((shelf, a) => shelf.f.forEach((item, sa) => {
    if (item == null || item === E.BOX || item === E.WILD || !E.isOpen(state, a)) return;
    state.sh.forEach((target, b) => {
      if (b !== a && E.isOpen(state, b)) target.f.forEach((value, sb) => { if (value == null) moves.push([a, sa, b, sb]); });
    });
  }));
  return moves;
}
function replay(level, moves, E) {
  const state = initialState(level, E), trace = [];
  for (let index = 0; index < moves.length; index++) {
    const move = moves[index];
    if (!legalMove(state, move, E)) return { valid: false, reason: 'illegal-move', index, move, state: plain(state) };
    const sales = state.m; E.move(state, ...move.slice(0, 4)); trace.push({ move: move.slice(0, 4), sales: state.m - sales });
    if (E.solved(state)) return { valid: true, solved: true, used: index + 1, state: plain(state), trace };
  }
  return { valid: true, solved: E.solved(state), used: moves.length, state: plain(state), trace };
}

function maskFor(level) {
  const shelves = level.shelves.map(shelf => ({ f: [false, false, false], b: shelf.b.map(() => [false, false, false]) }));
  for (const [i, layer, slot] of level.wrap || []) {
    const row = layer === 0 ? shelves[i]?.f : shelves[i]?.b[layer - 1]; if (row) row[slot] = true;
  }
  return shelves;
}
function attachMask(E, mask) {
  E.__auditObserver = (event, state) => {
    if (event.type === 'move') {
      const [a, sa] = event.from, [b, sb] = event.to;
      mask[b].f[sb] = mask[a].f[sa]; mask[a].f[sa] = false;
    } else if (event.type === 'sale') {
      mask[event.shelf].f = [false, false, false];
      for (const neighbor of E.near(state, event.shelf)) mask[neighbor].f = [false, false, false];
    } else if (event.type === 'advance') mask[event.shelf].f = mask[event.shelf].b.shift() || [false, false, false];
  };
}

function geometry(snapshot, level, { width = 360, height = 560 } = {}) {
  const source = snapshot.sources['board.js'], from = source.indexOf('function layout()'), to = source.indexOf('function slotXY(', from);
  const regular = level.cols * level.rows;
  const context = vm.createContext({
    G: { L: level, sh: plain(level.shelves), nReg: regular, nb: level.belt || 0, off: 0, tipH: 0, shelfEls: [] }, els: new Map(),
    $: selector => selector === '#board' ? { clientWidth: width, clientHeight: height } : { style: {} }
  });
  vm.runInContext(source.slice(from, to), context); context.layout();
  const visibleFrom = source.indexOf('function cartVisible('), visibleTo = source.indexOf('\nfunction render(', visibleFrom);
  vm.runInContext(source.slice(visibleFrom, visibleTo), context);
  const speed = context.G.geo.beltSpeed ?? 20; // Las capturas históricas usaban una velocidad fija.
  return { width, height, regular, speed, loopSeconds: (context.G.geo.loop || 0) / speed,
    visible(i, seconds = 0) { if (i < regular) return true; context.G.off = (seconds * speed) % context.G.geo.loop; return context.cartVisible(i); } };
}

function visibleView(state, mask, belt, seconds = 0) {
  return { cols: state.cols, rows: state.rows, goal: state.goal ? { ...state.goal, sold: state.g || 0 } : null,
    shelves: state.sh.map((shelf, i) => {
      const open = shelf.k <= state.m, onScreen = belt.visible(i, seconds);
      if (!open || !onScreen) return { open, onScreen, f: ['hidden', 'hidden', 'hidden'], movable: [false, false, false], b: [] };
      const hide = (row, flags) => row.map((item, slot) => item == null ? null : flags?.[slot] ? 'wrapped' : item);
      return { open, onScreen, f: hide(shelf.f, mask[i].f), movable: shelf.f.map(item => item != null && !['caja', 'caramelo'].includes(item)),
        b: shelf.b.slice(0, 2).map((row, layer) => hide(row, mask[i].b[layer])) };
    }) };
}
function chooseVisibleMove(view, seen = new Map(), random = () => 0) {
  const candidates = [], key = JSON.stringify(view);
  view.shelves.forEach((source, a) => source.f.forEach((item, sa) => {
    if (!source.open || !source.onScreen || source.movable?.[sa] === false || item == null || ['hidden', 'caja', 'caramelo'].includes(item)) return;
    view.shelves.forEach((target, b) => {
      if (a === b || !target.open || !target.onScreen) return;
      target.f.forEach((value, sb) => {
        if (value != null) return;
        const known = item !== 'wrapped', matching = known ? target.f.filter(value => value === item).length : 0;
        const wild = target.f.filter(value => value === 'caramelo').length, occupied = target.f.filter(Boolean).length;
        let score = matching * 14 + (known && matching + wild === 2 && occupied === 2 ? 120 : 0);
        if (source.f.filter(Boolean).length === 1) score += 12 + (source.b.length ? 8 : 0);
        if (known && source.f.filter(value => value === item).length >= 2) score -= 20;
        if (occupied === 2 && matching + wild < 2) score -= 30;
        if (!occupied) score -= 4;
        if (!known) score -= 6;
        if (view.goal?.t === item) score += matching ? 8 : 1;
        const move = [a, sa, b, sb], signature = key + ':' + move.join(',');
        score -= (seen.get(signature) || 0) * 150;
        candidates.push({ move, score: score + random() * .001, signature });
      });
    });
  }));
  candidates.sort((a, b) => b.score - a.score); return candidates[0] || null;
}

function visibleRun(level, snapshot, { seed = level.n, decisionSeconds = 2, maxWaitSeconds = 120 } = {}) {
  const E = engine(snapshot, true), state = initialState(level, E), mask = maskFor(level), belt = geometry(snapshot, level);
  attachMask(E, mask);
  let randomState = seed || 1, seconds = 0, waits = 0, moves = 0, hiddenMoves = 0;
  const random = () => { randomState = Math.imul(randomState ^ randomState >>> 15, 1 | randomState); randomState ^= randomState + Math.imul(randomState ^ randomState >>> 7, 61 | randomState); return ((randomState ^ randomState >>> 14) >>> 0) / 4294967296; };
  const seen = new Map(), path = [];
  while (seconds < level.seconds && !E.solved(state)) {
    const view = visibleView(state, mask, belt, seconds), choice = chooseVisibleMove(view, seen, random);
    if (!choice) {
      if (!level.belt || waits >= maxWaitSeconds || E.stuck(state)) break;
      seconds += .25; waits += .25; continue;
    }
    if (!legalMove(state, choice.move, E)) throw Error('El bot visible produjo una acción ilegal.');
    const [a, sa] = choice.move; if (view.shelves[a].f[sa] === 'wrapped') hiddenMoves++;
    seen.set(choice.signature, (seen.get(choice.signature) || 0) + 1);
    E.move(state, ...choice.move); path.push(choice.move); moves++; if (!E.solved(state)) seconds += decisionSeconds;
  }
  return { policy: 'visible-greedy-v1', seed, solved: E.solved(state), used: moves, seconds, budget: level.seconds,
    remaining: E.itemsLeft(state), wrappedMoves: hiddenMoves, waitSeconds: waits, decisionSeconds, path,
    information: 'Solo frentes y dos capas visibles; paquetes desconocidos, persianas cerradas y pliegos fuera de vista ocultos. No usa el solucionador.' };
}

function levelMetrics(level, E) {
  const state = initialState(level, E), items = level.shelves.flatMap(shelf => [shelf.f, ...shelf.b]).flat().filter(Boolean);
  const types = [...new Set(items.filter(item => item !== E.BOX && item !== E.WILD))].sort();
  const mechanics = [];
  if (level.shelves.some(shelf => shelf.k > 0)) mechanics.push('persiana');
  if (level.wrap?.length) mechanics.push('envuelto'); if (level.belt) mechanics.push('rotativa');
  if (items.includes(E.BOX)) mechanics.push('caja'); if (items.includes(E.WILD)) mechanics.push('caramelo'); if (level.goal) mechanics.push('pedido');
  return { n: level.n, cols: level.cols, rows: level.rows, shelves: level.shelves.length, pieces: E.itemsLeft(state), types, typeCount: types.length,
    parEstimate: level.par, seconds: level.seconds,
    maxLayers: Math.max(...level.shelves.map(shelf => 1 + shelf.b.length)), backPieces: level.shelves.reduce((sum, shelf) => sum + shelf.b.flat().filter(Boolean).length, 0),
    deepPieces: level.shelves.reduce((sum, shelf) => sum + shelf.b.slice(2).flat().filter(Boolean).length, 0), wrapped: level.wrap?.length || 0,
    lockedShelves: level.shelves.filter(shelf => shelf.k > 0).length, boxes: items.filter(item => item === E.BOX).length, wild: items.filter(item => item === E.WILD).length,
    beltShelves: level.belt || 0, beltBackPieces: level.shelves.slice(level.cols * level.rows).reduce((sum, shelf) => sum + shelf.b.flat().filter(Boolean).length, 0),
    frontFree: level.shelves.filter(shelf => !shelf.k).reduce((sum, shelf) => sum + shelf.f.filter(item => item == null).length, 0),
    mechanics, declaredMechanics: level.mechs || [], goal: level.goal || null, levelHash: hash(level) };
}

function beltWait(level, moves, snapshot) {
  if (!level.belt) return { seconds: 0, model: 'Sin rotativa.', physicalReplay: true };
  const belt = geometry(snapshot, level); let seconds = 0, waiting = 0;
  for (const [a, , b] of moves) {
    let delay = 0;
    while ((!belt.visible(a, seconds + delay) || !belt.visible(b, seconds + delay)) && delay <= belt.loopSeconds + .2) delay += .1;
    if (delay > belt.loopSeconds + .2) return { seconds: null, physicalReplay: false, reason: 'Dos pliegos no coinciden en la ventana de interacción de este modelo.' };
    waiting += delay; seconds += delay + 2;
  }
  return { seconds: Math.round(waiting * 10) / 10, physicalReplay: true, decisionSeconds: 2,
    viewport: { width: belt.width, boardHeight: belt.height }, model: `Estimación geométrica a ${Number(belt.speed.toFixed(2))} px/s, sin salto automático ni pausas. No es tiempo observado en jugadores.` };
}
module.exports = { engine, legalMove, allMoves, replay, maskFor, attachMask, geometry, visibleView, chooseVisibleMove, visibleRun, levelMetrics, beltWait };
