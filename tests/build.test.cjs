'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('../scripts/build.cjs');
test('el HTML distribuido reproduce exactamente las fuentes actuales', () => {
  assert.ok(build() === fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8'), 'Ejecutar npm run build antes de verificar la entrega.');
});
test('la entrega conserva JavaScript inline, arte, sonido y 80 niveles', () => {
  const html = build();
  // Las reglas siguen dentro del HTML. De afuera sólo se carga el dibujo en 3D, con su mapa de importación.
  assert.equal([...html.matchAll(/<script\b(?![^>]*type=)/g)].length, 4);
  assert.deepEqual([...html.matchAll(/<script[^>]+type="(\w+)"/g)].map(m => m[1]), ['importmap', 'module', 'module']);
  assert.deepEqual([...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m => m[1].split('?')[0]).filter(s => !/^(g3d|skin\/pizarra)\//.test(s)), []);
  for (const feature of ['const SND =', 'const ARTE =', 'const CAJA =', 'const TUT =', 'MAX = 80']) assert.ok(html.includes(feature), feature);
  assert.match(html, /skin\//);
});
