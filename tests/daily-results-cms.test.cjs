'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const COPY = require('../src/tutorial-content.js');
const CMS = require('../../fuentes/tutorial/preparar-cms.cjs');
const root = path.resolve(__dirname, '../..'), sceneFile = path.join(root, 'fuentes/tutorial/tutorial.html');
const plain = value => JSON.parse(JSON.stringify(value));

test('CMS explica el reloj y los siete pasos respetan la extensión acordada', () => {
  assert.equal(CMS.validateContent(COPY, require('../package.json').version), COPY);
  assert.ok(Object.isFrozen(COPY) && Object.isFrozen(COPY.steps));
  const published = [...fs.readFileSync(path.join(root, 'PARA EL CMS/textos-tutorial.md'), 'utf8')
    .matchAll(/^(\d+)\. \*\*(.+)\*\*\r?\n\s+([^\r\n]+)/gm)];
  assert.equal(published.length, 7);
  for (const [index, step] of COPY.steps.entries()) {
    assert.equal(step.title, published[index][2]); assert.equal(step.text, published[index][3]);
    assert.ok(step.text.trim().split(/\s+/u).length <= 25);
    assert.doesNotMatch(step.text,/movimientos?\b/i);
    assert.ok(step.alt.length > 10);
    assert.ok(COPY.rules[step.key]);
  }
  assert.doesNotMatch(JSON.stringify(COPY), /pedido/i); assert.match(COPY.rules.medals, /2 estrellas.*plata.*3.*oro/);
  assert.match(COPY.rules.lives, /3 vidas.*10.*00:00/);
  assert.match(COPY.rules.move, /tocá.*producto.*estante.*arrastr/i);
  assert.match(COPY.rules.timer, /reloj arranca apenas se ve la góndola/i);
  assert.match(COPY.rules.dailyTimeBonus, /segundo.*2 puntos/i);
  assert.match(COPY.steps[3].text, /reloj arranca apenas ves la góndola.*cero.*ganás.*segundo.*2 puntos/i);
  assert.equal(Object.keys(COPY.mechanics).length, 5);
});

test('entrega rechaza otra versión y textos que exceden el límite del CMS', () => {
  assert.throws(() => CMS.validateContent(COPY, '0.5.0'), /Versión/);
  const long = plain(COPY); long.steps[0].text = Array(26).fill('palabra').join(' ');
  assert.throws(() => CMS.validateContent(long, COPY.version), /máximo 25/);
  const order = plain(COPY); order.steps[0].n = 7;
  assert.throws(() => CMS.validateContent(order, COPY.version), /fuera de orden/);
  const tooLong = plain(COPY); tooLong.steps[3].text = Array(27).fill('reloj').join(' ');
  assert.throws(() => CMS.validateContent(tooLong, COPY.version), /máximo 25/);
  const missing = plain(COPY); missing.steps[3].alt = '';
  assert.throws(() => CMS.validateContent(missing, COPY.version), /incompleto/);
});

test('Markdown, texto plano y JSON del CMS coinciden con las reglas de la versión cronometrada', () => {
  const texts = CMS.makeTexts();
  for (const name of ['textos-tutorial.md', 'textos-tutorial.txt'])
    assert.ok(Buffer.from(texts[name]).equals(fs.readFileSync(path.join(root, 'PARA EL CMS', name))), name);
  for (const step of COPY.steps) {
    for (const name of ['textos-tutorial.md', 'textos-tutorial.txt']) {
      assert.ok(texts[name].includes(step.text)); assert.ok(texts[name].includes(step.title));
    }
  }
  assert.deepEqual(JSON.parse(texts['tutorial-content.json']), plain(COPY));
  assert.doesNotMatch(texts['textos-tutorial.md'] + texts['ficha-juego.md'], /movimientos?\b/i);
  for (const key of ['goal', 'timer', 'timeLimit', 'dailyTimeBonus', 'dailyHintCost', 'adventureHintCost', 'medals', 'lives'])
    assert.ok(texts['ficha-juego.md'].toLowerCase().includes(COPY.rules[key].toLowerCase()));
});

test('validador lee dimensiones JPEG reales y comprueba los siete archivos', () => {
  const assets = path.join(root, 'PARA EL CMS/tutorial'), bytes = fs.readFileSync(path.join(assets, 'paso-1.jpg'));
  assert.deepEqual(CMS.jpegSize(bytes), { width: 1200, height: 600 });
  assert.throws(() => CMS.jpegSize(Buffer.from('Esto no es una imagen JPEG.')), /JPEG/);
  const images = CMS.validateImages(assets);
  assert.equal(images.length, 7);
  for (const image of images) { assert.equal(image.width, 1200); assert.equal(image.height, 600); assert.ok(image.bytes <= 150 * 1024); assert.match(image.sha256, /^[a-f0-9]{64}$/); }
});

test('visor SSR contiene los siete JPG, texto exacto y la versión vigente', async () => {
  const html = fs.readFileSync(sceneFile, 'utf8'), moduleSource = fs.readFileSync(path.join(root, 'juego/src/tutorial-content.js'), 'utf8');
  assert.doesNotMatch(html, /https?:\/\//); assert.match(html, /juego\/src\/tutorial-content.js/);
  assert.doesNotMatch(html, /@font-face|PASOS\s*=|const shelf|<canvas|<svg/);
  const articles = [...html.matchAll(/<article id="paso-(\d+)"[^>]*>([\s\S]*?)<\/article>/g)];
  assert.equal(articles.length, 7, 'el contenido original es visible también sin ejecutar JavaScript');
  const script = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].at(-1)[1];
  for (const step of COPY.steps) {
    const article = articles[step.n - 1][2], nodes = COPY.steps.map(s => ({ dataset: { step: String(s.n) }, hidden: false }));
    assert.ok(article.includes(`<h1>${step.title}</h1>`));
    assert.ok(article.includes(`<p>${step.text}</p>`)); assert.ok(article.includes(`alt="${step.alt}"`));
    const src = article.match(/<img[^>]+src="([^"]+)"/)[1];
    assert.equal(src, `../../PARA%20EL%20CMS/tutorial/paso-${step.n}.jpg`);
    const sourceFile = path.resolve(path.dirname(sceneFile), decodeURIComponent(src));
    assert.ok(fs.readFileSync(sourceFile).equals(fs.readFileSync(path.join(root, 'PARA EL CMS/tutorial', `paso-${step.n}.jpg`))));
    const c = vm.createContext({ URLSearchParams, location: { search: '?paso=' + step.n }, window: {},
      document: { querySelectorAll: () => nodes, documentElement: { dataset: {} }, images: [{ decode: async () => {} }] } });
    vm.runInContext(moduleSource, c); vm.runInContext(script, c); await c.window.tutorialReady;
    assert.equal(c.document.documentElement.dataset.version, require('../package.json').version);
    assert.deepEqual(nodes.map(n => !n.hidden), COPY.steps.map(s => s.n === step.n));
  }
});

test('el CMS rechaza un paso que no mide 1200×600', () => {
  const parent = path.join(root, 'pruebas'), temporary = fs.mkdtempSync(path.join(parent, '.test-cms-images-'));
  try {
    for (const step of COPY.steps) fs.copyFileSync(path.join(root, 'PARA EL CMS/tutorial', `paso-${step.n}.jpg`), path.join(temporary, `paso-${step.n}.jpg`));
    const file=path.join(temporary,'paso-4.jpg'), bytes=fs.readFileSync(file);
    const dimensions=bytes.indexOf(Buffer.from([0x02,0x58,0x04,0xb0]));
    assert.ok(dimensions>0);bytes[dimensions+3]=0xaf;fs.writeFileSync(file,bytes);
    assert.throws(() => CMS.validateImages(temporary), /paso-4.jpg: debe medir/);
  } finally {
    assert.equal(path.dirname(path.resolve(temporary)), parent); assert.ok(path.basename(temporary).startsWith('.test-cms-images-'));
    fs.rmSync(temporary, { recursive: true, force: true });
  }
});

test('preparación completa produce hashes verificables y distingue una entrega sólo de textos', () => {
  const script = path.join(root, 'fuentes/tutorial/preparar-cms.cjs'), realRead = fs.readFileSync;
  // El fixture fija únicamente la versión del paquete; el resto lee y copia los archivos reales.
  const fileSystem = Object.assign({}, fs, { readFileSync(file, options) {
    return path.resolve(file) === path.join(root, 'juego/package.json') ? JSON.stringify({ version: COPY.version }) : realRead(file, options);
  } });
  const c = vm.createContext({ module: { exports: {} }, __dirname: path.dirname(script), Buffer,
    require: name => name === 'node:fs' ? fileSystem : name.endsWith('/tutorial-content.js') ? COPY : require(name) });
  vm.runInContext(realRead(script, 'utf8'), c);
  const parent = path.join(root, 'pruebas'), temporary = fs.mkdtempSync(path.join(parent, '.test-cms-'));
  try {
    const output = path.join(temporary, 'completa'), data = c.module.exports.prepare({ output, images: path.join(root, 'PARA EL CMS/tutorial') });
    assert.equal(data.version, COPY.version); assert.equal(data.complete, true);
    assert.equal(data.preservedException, undefined);
    assert.equal(data.files.filter(file => file.path.startsWith('tutorial/')).length, 7);
    for (const file of data.files) {
      const bytes = realRead(path.join(output, file.path));
      assert.equal(bytes.length, file.bytes); assert.equal(createHash('sha256').update(bytes).digest('hex'), file.sha256);
      if (file.path.startsWith('tutorial/')) assert.ok(bytes.equals(realRead(path.join(root, 'PARA EL CMS', file.path))));
    }
    assert.throws(() => c.module.exports.prepare({ output, images: path.join(root, 'PARA EL CMS/tutorial') }), /no está vacía/);
    const partial = c.module.exports.prepare({ output: path.join(temporary, 'textos'), textOnly: true });
    assert.equal(partial.complete, false); assert.equal(partial.files.some(file => file.path.startsWith('tutorial/')), false);
  } finally {
    assert.equal(path.dirname(path.resolve(temporary)), parent); assert.ok(path.basename(temporary).startsWith('.test-cms-'));
    fs.rmSync(temporary, { recursive: true, force: true });
  }
});

