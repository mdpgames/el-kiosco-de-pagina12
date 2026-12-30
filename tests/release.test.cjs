'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), os = require('node:os');
const { createHash } = require('node:crypto');
const exporter = require('../../fuentes/html-unico.js'), release = require('../scripts/release.cjs');
const CMS = require('../../fuentes/tutorial/preparar-cms.cjs'), COPY = require('../src/tutorial-content.js');
const root = path.resolve(__dirname, '../..'), source = require('../scripts/build.cjs').build();
const single = exporter.buildSingle(source);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

const inside = exporter.openSingle(single.html), page = inside.get('index.html').toString('utf8');

test('HTML único conserva cuatro scripts del juego y guarda las fuentes y licencias exactas', () => {
  assert.equal(single.scripts, 4); assert.equal(single.fonts, exporter.FONT_FILES.length);
  assert.equal([...page.matchAll(/<script(?![^>]*type=)/g)].length, 4);
  assert.doesNotMatch(page, /<link[^>]+(?:fonts\/|fonts\.googleapis|fonts\.gstatic)/);
  for (const name of exporter.FONT_FILES) assert.ok(inside.get('fonts/' + name).equals(fs.readFileSync(path.join(root, 'juego/fonts', name))), name);
  for (const name of exporter.LICENSE_FILES)
    assert.ok(single.html.includes(fs.readFileSync(path.join(root, 'juego/fonts', name), 'utf8').replace(/\r\n/g, '\n')), name);
});

test('HTML único guarda cada recurso byte por byte y no deja referencias sueltas', () => {
  const names = exporter.assetFiles(); assert.ok(names.length > 200);
  for (const name of names) assert.ok(inside.get(name)?.equals(fs.readFileSync(path.join(root, 'juego', name))), name);
  for (const [name, bytes] of inside) if (/\.(?:js|html)$/.test(name))
    for (const [, ref] of bytes.toString('utf8').matchAll(/@@k:([\w./-]+)@@/g)) assert.ok(inside.has(ref), name + ' pide ' + ref);
  assert.match(page, /fetch\(globalThis\.__recursoKiosco\(DIR \+ n/); assert.match(page, /new Audio\(globalThis\.__recursoKiosco\(DIR \+ 'musica-'/);
});

test('exportador falla si cambia un patrón de audio o la cantidad de scripts', () => {
  assert.throws(() => exporter.buildSingle(source.replace("fetch(DIR + n + '.mp3')", 'fetchOtraRuta(n)')), /Patrón SND/);
  assert.throws(() => exporter.buildSingle(source.replace('</body>', '<script>void 0;<\/script></body>')), /cuatro scripts/);
});

test('ZIP real tiene CRC estándar y rechaza rutas fuera de su raíz', () => {
  assert.equal(release.crc32(Buffer.from('123456789')), 0xcbf43926);
  const zip = release.zipStore([{ path: 'archivo.txt', bytes: Buffer.from('prueba') }]);
  assert.equal(zip.readUInt32LE(0), 0x04034b50); assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  assert.equal(zip.readUInt16LE(8), 0); assert.equal(zip.readUInt32LE(14), release.crc32(Buffer.from('prueba')));
  assert.throws(() => release.zipStore([{ path: '../fuera.txt', bytes: Buffer.alloc(0) }]), /Ruta ZIP/);
  assert.throws(() => release.chooseOutput(os.tmpdir()), /fuera del destino/);
});

test('entrega de fixture contiene sólo archivos permitidos, CMS completo y hashes comprobables', () => {
  const script = path.join(root, 'juego/scripts/release.cjs'), index = path.join(root, 'juego/index.html'), read = fs.readFileSync;
  let checked = 0;
  // Fixture de index construido en memoria: no genera index.html ni ejecuta una entrega final.
  const fileSystem = Object.assign({}, fs, { readFileSync(file, options) {
    return path.resolve(file) === index ? options === 'utf8' ? source : Buffer.from(source) : read(file, options);
  } });
  const c = vm.createContext({ module: { exports: {} }, __dirname: path.dirname(script), Buffer, Uint32Array, Set, Map, process,
    require: name => name === 'node:fs' ? fileSystem : name === 'node:child_process' ? { execFileSync(binary, args) {
      assert.equal(binary, process.execPath); assert.equal(args[1], '--check'); checked++;
    } } : name.includes('html-unico.js') ? exporter : name.includes('preparar-cms.cjs') ? CMS : name.includes('tutorial-content.js') ? COPY : name === '../package.json' ? require('../package.json') : require(name) });
  vm.runInContext(read(script, 'utf8'), c);
  const parent = path.join(root, 'pruebas'), temporary = fs.mkdtempSync(path.join(parent, '.test-release-'));
  try {
    const result = c.module.exports.prepareRelease({ images: path.join(root, 'PARA EL CMS/tutorial'), output: path.join(temporary, 'entrega') });
    assert.equal(checked, 1); assert.equal(result.manifest.complete, true); assert.equal(fs.existsSync(path.join(result.directory, '.incomplete')), false);
    assert.equal(result.manifest.campaignVersion, require('../src/campaign.js').version);
    assert.equal(JSON.parse(read(path.join(result.directory, 'web/version.json'), 'utf8')).campaignVersion, result.manifest.campaignVersion);
    for (const file of result.manifest.files) {
      assert.doesNotMatch(file.path, /(?:^|\/)(?:src|tests|\.git|\.env[^/]*)\//);
      const bytes = read(path.join(result.directory, file.path)); assert.equal(bytes.length, file.bytes); assert.equal(sha(bytes), file.sha256);
    }
    for (const required of ['web/index.html', 'web/api/game-state.js', 'web/fonts/fonts.css', 'web/g3d/g3d.js', 'web/skin/pizarra/nuestro.css', 'CMS/manifest.json', 'html-unico/Kiosco-' + release.VERSION + '.html', 'version.json'])
      assert.ok(result.manifest.files.some(file => file.path === required), required);
    const zip = read(result.archive), checksum = read(result.archive + '.sha256', 'utf8'); assert.ok(checksum.startsWith(sha(zip)));
    let offset = 0, entries = 0;
    while (zip.readUInt32LE(offset) === 0x04034b50) {
      const length = zip.readUInt32LE(offset + 18), nameLength = zip.readUInt16LE(offset + 26), extra = zip.readUInt16LE(offset + 28);
      const start = offset + 30 + nameLength + extra, bytes = zip.subarray(start, start + length);
      assert.equal(release.crc32(bytes), zip.readUInt32LE(offset + 14)); offset = start + length; entries++;
    }
    assert.equal(entries, result.manifest.files.length + 1); assert.equal(zip.readUInt32LE(offset), 0x02014b50);
    assert.ok(c.module.exports.chooseOutput(result.directory).endsWith('-staging-001'));
    const cmsDir = path.join(result.directory, 'CMS'), cmsManifest = JSON.parse(read(path.join(cmsDir, 'manifest.json'), 'utf8'));
    cmsManifest.complete = false; fs.writeFileSync(path.join(cmsDir, 'manifest.json'), JSON.stringify(cmsManifest));
    assert.throws(() => c.module.exports.verifyCMS(cmsDir), /incompleto/);
    cmsManifest.complete = true; fs.writeFileSync(path.join(cmsDir, 'manifest.json'), JSON.stringify(cmsManifest));
    fs.appendFileSync(path.join(cmsDir, 'textos-tutorial.txt'), 'alteración');
    assert.throws(() => c.module.exports.verifyCMS(cmsDir), /Hash CMS/);
  } finally {
    assert.equal(path.dirname(path.resolve(temporary)), parent); assert.ok(path.basename(temporary).startsWith('.test-release-'));
    fs.rmSync(temporary, { recursive: true, force: true });
  }
});

