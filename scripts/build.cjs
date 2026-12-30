/* El HTML publicado se arma desde src/. No requiere instalar dependencias. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const source = path.join(root, 'src');

function build() {
  const manifest = JSON.parse(fs.readFileSync(path.join(source, 'manifest.json'), 'utf8'));
  const read = name => {
    const file = path.resolve(source, name);
    if (!file.startsWith(source + path.sep)) throw new Error('Fuente fuera de src/: ' + name);
    return fs.readFileSync(file, 'utf8');
  };
  const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Versión de entrega inválida.');
  const parts = { BOARD_CSS: read('board.css'), ENGINE: read('engine.js'), GENERATOR: read('generator.js'), LEVELS: read('levels.js'), RUNTIME: manifest.runtime.map(read).join(''), VERSION: version };
  let html = read('index.template.html');
  for (const [key, value] of Object.entries(parts)) {
    const marker = '/*KIOSCO_' + key + '*/';
    if (html.split(marker).length !== 2) throw new Error('Marcador duplicado o ausente: ' + key);
    if (/<\/script/i.test(value)) throw new Error('Cierre de script inesperado en ' + key);
    html = html.replace(marker, () => value);
  }
  if (/\/\*KIOSCO_[A-Z_]+\*\//.test(html)) throw new Error('Quedaron fuentes sin insertar.');
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)];
  // Cuatro scripts del juego y tres de la vista 3D: el mapa de importación, el mapa ilustrado y el arranque.
  const plain = scripts.filter(s => !/\btype="(?:importmap|module)"/.test(s[0].slice(0, s[0].indexOf('>'))));
  if (plain.length !== 4 || scripts.length !== 7) throw new Error('Cantidad inesperada de scripts.');
  plain.forEach((s, i) => new vm.Script(s[1], { filename: 'index-script-' + i + '.js' }));
  JSON.parse(scripts.find(s => s[0].startsWith('<script type="importmap"'))[1]);
  return html;
}
if (require.main === module) {
  const html = build(), output = path.join(root, 'index.html');
  if (process.argv.includes('--check')) {
    if (fs.readFileSync(output, 'utf8') !== html) {
      console.error('index.html no coincide con src/. Ejecutá npm run build.');
      process.exitCode = 1;
    } else console.log('OK: fuentes, sintaxis e index.html coinciden.');
  } else {
    fs.writeFileSync(output, html);
    console.log('index.html generado y validado desde src/.');
  }
}
module.exports = { build };
