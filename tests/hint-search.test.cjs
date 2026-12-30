'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const KE = require('../src/engine.js');
const CAMPAIGN = require('../src/campaign.js');
const searchHint = require('../src/hint-search.js');

function position(state, reaches = () => true) {
  return state.sh.map((_, index) => Array(3).fill(reaches(index)));
}

function campaign(n, opening = [], edition = CAMPAIGN) {
  const level = edition.get(n);
  const state = { m: 0, g: 0, goal: level.goal, cols: level.cols, rows: level.rows, sh: level.shelves };
  const wrapped = position(state, () => false);
  for (const [shelf, layer, slot] of level.wrap) if (!layer) wrapped[shelf][slot] = true;
  for (const move of opening) KE.move(state, ...move);
  const visible = position(state);
  return { state, budget: Math.max(64, KE.itemsLeft(state)*3), wrapped, visible, possible: [visible] };
}

function assertWinning(request, route, firstOnScreen = true) {
  assert.ok(Array.isArray(route) && route.length > 0 && route.length <= request.budget);
  const state = KE.clone(request.state);
  route.forEach((move, step) => {
    const [a, sa, b, sb] = move;
    assert.equal(move.length, 4);
    assert.ok(move.every(Number.isSafeInteger));
    assert.notEqual(a, b);
    assert.equal(KE.solved(state), false, 'La ruta termina al cumplir el objetivo');
    assert.ok(KE.isOpen(state, a) && KE.isOpen(state, b));
    assert.ok(state.sh[a].f[sa] && ![KE.BOX, KE.WILD].includes(state.sh[a].f[sa]));
    assert.equal(state.sh[b].f[sb], null);
    const positions = step || !firstOnScreen ? [request.visible, ...request.possible] : [request.visible];
    assert.ok(positions.some(p => p[a][sa] && p[b][sb]), 'Las dos puntas comparten posición');
    KE.move(state, a, sa, b, sb);
  });
  assert.ok(KE.solved(state));
  return state;
}

for (const n of [1, 22, 31, 62, 80]) test('pista de apertura en la edición cronometrada ' + n, () => {
  const req = campaign(n); req.solution = CAMPAIGN.solution(n);
  const route = searchHint(KE,req);
  assertWinning(req,route);
  assert.ok(!req.wrapped[route[0][0]][route[0][1]]);
});

function board(rows) {
  return { m: 0, g: 0, cols: 1, rows: 1, sh: rows.map(f => ({ f, b: [], k: 0 })) };
}

test('dos carros visibles por separado no cuentan como un traslado posible', () => {
  const state = board([[null,null,null], ['mate','mate',null], ['mate',null,null]]);
  const visible = position(state, i => i < 2), other = position(state, i => i !== 1);
  const request = { state, budget: 1, visible, possible: [visible, other], solution: [[2,0,1,2]] };
  assert.equal(searchHint(KE, request), null);
  request.possible.push(position(state));
  assertWinning(request, searchHint(KE, request), false);
});

test('una ruta ganadora en la posición actual tiene prioridad sobre una referencia de otro pliego', () => {
  const state = board([['mate','mate',null], ['mate',null,null], [null,null,null]]);
  const visible = position(state, i => i < 2), possible = [visible, position(state)];
  const request = { state, budget: 2, visible, possible, solution: [[1,0,2,0],[2,0,0,2]] };
  const answer = searchHint(KE, request);
  assertWinning(request, answer);
  assert.deepEqual(answer, [[1,0,0,2]]);
});

test('entre dos primeras ventas conocidas, prefiere la que revela un paquete vecino', () => {
  const state = board([['mate','mate',null], ['radio','radio',null], ['mate','radio','diario'], ['diario','diario',null]]);
  state.cols = state.rows = 2;
  const visible = position(state), wrapped = position(state, () => false);
  wrapped[3][0] = true;
  const request = { state, budget: 3, visible, possible: [visible], wrapped };
  const answer = searchHint(KE, request);
  assertWinning(request, answer);
  assert.equal(answer[0][2], 1, 'Vender en el estante 1 revela el paquete del 3');
});

test('el código serializado conserva la ruta y deja intacta la solicitud', () => {
  const searchInWorker = vm.runInNewContext(`(${searchHint.toString()})`);
  const request = { ...campaign(10), solution: CAMPAIGN.solution(10) };
  const snapshot = JSON.stringify(request);
  const answer = searchInWorker(KE, request);
  assertWinning(request, answer);
  assert.equal(JSON.stringify(request), snapshot);
  assert.equal(searchHint(KE, { ...request, budget: 0 }), null);
});
