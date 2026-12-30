'use strict';
// Los modelos alivianados (fuentes/livianos) tienen que abrirse completos y apuntar sólo a vértices que existen.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const dir = path.join(__dirname, '../g3d/modelo');

test('los índices livianos de productos y estantes son válidos', () => {
  const mapa = JSON.parse(fs.readFileSync(path.join(dir, 'livianos.json'))), d = zlib.gunzipSync(fs.readFileSync(path.join(dir, 'livianos.bin')));
  const n = d.length / 2, I = new Uint16Array(n);
  for (let i = 0; i < n; i++) I[i] = (i < 3 ? 0 : I[i - 3]) + (d[i] | d[n + i] << 8);
  let fin = 0;
  for (const [nombre, [desde, largo, vertices]] of Object.entries(mapa)) {
    assert.equal(desde, fin, nombre); assert.ok(largo && largo % 3 === 0, nombre); fin += largo;
    for (let i = desde; i < fin; i++) if (I[i] >= vertices) assert.fail(nombre + ' apunta a un vértice que no existe');
  }
  assert.equal(fin, n);
  for (let v = 0; v < 6; v++) for (let k = 0; k < 6; k++) assert.ok(mapa[`c/${v}/${k}`]);
});

test('las piezas del inicio se abren con los tamaños que declara la escena', () => {
  for (const o of ['h', 'v']) for (const p of JSON.parse(fs.readFileSync(path.join(dir, 'inicio3d', o, 'escena.json'))).piezas) {
    const d = zlib.gunzipSync(fs.readFileSync(path.join(dir, 'inicio3d', o, p.n + '.bin')));
    assert.equal(d.length, p.v * 20 + p.i * 4, o + '/' + p.n);
    const I = new Uint32Array(d.buffer.slice(d.byteOffset + p.v * 20, d.byteOffset + d.length));
    assert.ok(I.every(i => i < p.v), o + '/' + p.n);
  }
});
