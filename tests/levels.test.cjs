const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const KE = require('../src/engine.js');
const levels = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/levels.js'), 'utf8') + '\nLEVELS;');

for (const level of levels.slice(0, 10)) {
  test('Aventura ' + level.n + ': el nivel fijo admite solución independiente del generador', { timeout: 20000 }, () => {
    const state = { m: 0, g: 0, cols: level.cols, rows: level.rows, sh: level.shelves.map(s => ({ f: Array.from(s.f), b: s.b.map(r => Array.from(r)), k: s.k })) };
    const moves = KE.solveP(state, 40, level.par + 6);
    assert.ok(moves && moves.length > 0 && !Object.hasOwn(level,"moves"), 'No se encontró solución dentro del límite.');
    const result = KE.clone(state);
    for (const [a, sa, b, sb] of moves) {
      assert.ok(KE.isOpen(result, a) && KE.isOpen(result, b));
      assert.ok(result.sh[a].f[sa]); assert.equal(result.sh[b].f[sb], null);
      KE.move(result, a, sa, b, sb);
    }
    assert.ok(KE.solved(result));
  });
}
