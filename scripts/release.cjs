/* Entrega local: sin dependencias instaladas, red, publicación ni lectura de .env. */
'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { buildSingle, FONT_FILES, LICENSE_FILES } = require('../../fuentes/html-unico.js');
const CMS = require('../../fuentes/tutorial/preparar-cms.cjs');
const COPY = require('../src/tutorial-content.js');
const workspace = path.resolve(__dirname, '../..'), game = path.join(workspace, 'juego');
const { version: VERSION, releaseDate: DATE } = require('../package.json');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const posix = value => value.split(path.sep).join('/');
function inside(base, name) {
  const file = path.resolve(base, name), rel = path.relative(base, file);
  if (!rel || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) throw Error('Ruta fuera del destino: ' + name);
  return file;
}
function walk(directory) {
  const out = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name))) {
    const file = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw Error('No se empaquetan enlaces simbólicos: ' + file);
    if (entry.isDirectory()) out.push(...walk(file)); else if (entry.isFile()) out.push(file);
  }
  return out;
}
function chooseOutput(base = path.join(workspace, 'entregas', DATE + '_' + VERSION)) {
  inside(workspace, base);
  if (!fs.existsSync(base)) return path.resolve(base);
  for (let n = 1; n < 10000; n++) {
    const next = base + '-staging-' + String(n).padStart(3, '0'); if (!fs.existsSync(next)) return path.resolve(next);
  }
  throw Error('No hay un nombre de staging disponible.');
}
function webFiles() {
  const files = ['index.html', 'runtime-config.json', 'vercel.json', 'api/game-state.js', 'fonts/fonts.css',
    ...FONT_FILES.map(n => 'fonts/' + n), ...LICENSE_FILES.map(n => 'fonts/' + n)];
  for (const [dir, extension] of [['sprites', /\.(webp|svg|png|jpe?g)$/i], ['skin', /\.(webp|svg|png|jpe?g|css|js)$/i],
    ['g3d', /\.(js|glb|webp|bin|json|wasm|txt)$/i], ['sonidos/web', /\.mp3$/i]])
    files.push(...walk(path.join(game, dir)).filter(file => extension.test(file)).map(file => posix(path.relative(game, file))));
  const html = fs.readFileSync(path.join(game, 'index.html'), 'utf8');
  for (const rel of new Set(html.match(/versiones\/[\w-]+\/arte\/[\w./-]+\.(?:webp|svg|png|jpe?g)/g) || [])) files.push(rel);
  return [...new Set(files)].sort();
}
function verifyCMS(directory) {
  const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'manifest.json'), 'utf8'));
  if (manifest.version !== VERSION || manifest.complete !== true) throw Error('CMS sin versión correcta o incompleto.');
  if (manifest.sourceHash !== sha(fs.readFileSync(path.join(game, 'src/tutorial-content.js')))) throw Error('CMS generado con textos anteriores.');
  if (!Array.isArray(manifest.files)) throw Error('CMS sin lista de archivos.');
  const names = new Set();
  for (const file of manifest.files) {
    if (typeof file.path !== 'string' || file.path.includes('\\') || file.path.startsWith('.') || names.has(file.path)) throw Error('Ruta CMS inválida o duplicada.');
    const allowed = /^(?:textos-tutorial\.(?:md|txt)|ficha-juego\.md|tutorial-content\.json|integracion\.md|tutorial\/paso-[1-7]\.jpg|logo\/[\w.-]+\.(?:png|svg))$/;
    if (!allowed.test(file.path)) throw Error('Archivo inesperado en CMS: ' + file.path);
    const bytes = fs.readFileSync(inside(path.resolve(directory), file.path)); names.add(file.path);
    if (bytes.length !== file.bytes || sha(bytes) !== file.sha256) throw Error('Hash CMS distinto: ' + file.path);
  }
  for (const required of [...Object.keys(CMS.makeTexts()), 'integracion.md', ...COPY.steps.map(s => `tutorial/paso-${s.n}.jpg`)])
    if (!names.has(required)) throw Error('Falta un archivo CMS: ' + required);
  CMS.validateImages(path.join(directory, 'tutorial'));
  return manifest;
}
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1; return c >>> 0;
});
function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) c = crcTable[(c ^ b) & 255] ^ c >>> 8; return (c ^ 0xffffffff) >>> 0; }
function zipStore(entries) {
  if (entries.length > 65535) throw Error('ZIP demasiado grande.');
  const chunks = [], central = []; let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.path, 'utf8'), data = Buffer.from(entry.bytes), crc = crc32(data);
    if (/^[\\/]|(?:^|\/)\.\.(?:\/|$)|\\/.test(entry.path)) throw Error('Ruta ZIP inválida.');
    if (data.length > 0xffffffff) throw Error('Archivo demasiado grande para ZIP.');
    const [year, month, day] = DATE.split('-').map(Number);
    const local = Buffer.alloc(30), header = Buffer.alloc(46), date = (year - 1980) << 9 | month << 5 | day;
    local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26);
    header.writeUInt32LE(0x02014b50); header.writeUInt16LE(20, 4); header.writeUInt16LE(20, 6); header.writeUInt16LE(0x0800, 8); header.writeUInt16LE(date, 14);
    header.writeUInt32LE(crc, 16); header.writeUInt32LE(data.length, 20); header.writeUInt32LE(data.length, 24); header.writeUInt16LE(name.length, 28); header.writeUInt32LE(offset, 42);
    chunks.push(local, name, data); central.push(header, name); offset += local.length + name.length + data.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, directory, end]);
}
function prepareRelease({ images, cms, output } = {}) {
  if (!!images === !!cms) throw Error('Indicá exactamente una opción: --images o --cms.');
  const pkg = JSON.parse(fs.readFileSync(path.join(game, 'package.json'), 'utf8'));
  if (pkg.version !== VERSION) throw Error('package.json debe tener versión ' + VERSION);
  CMS.validateContent(COPY, VERSION);
  const runtime = JSON.parse(fs.readFileSync(path.join(game, 'src/manifest.json'), 'utf8')).runtime;
  if (runtime.indexOf('tutorial-content.js') < 0 || runtime.indexOf('tutorial-content.js') > runtime.indexOf('setup.js')) throw Error('El tutorial común debe cargar antes de setup.');
  execFileSync(process.execPath, [path.join(__dirname, 'build.cjs'), '--check'], { encoding: 'utf8' });
  if (cms) verifyCMS(path.resolve(cms)); else CMS.validateImages(path.resolve(images));
  const html = fs.readFileSync(path.join(game, 'index.html'), 'utf8');
  if (!html.includes(`<meta name="application-version" content="${VERSION}">`)) throw Error('El HTML web no declara la versión actual.');
  const single = buildSingle(html), target = chooseOutput(output), incomplete = path.join(target, '.incomplete');
  fs.mkdirSync(path.dirname(target), { recursive: true }); fs.mkdirSync(target); fs.writeFileSync(incomplete, 'Entrega todavía en preparación.\n');
  const put = (name, bytes) => { const file = inside(target, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, bytes); };
  for (const rel of webFiles()) put('web/' + rel, fs.readFileSync(inside(game, rel)));
  if (cms) {
    const manifest = verifyCMS(path.resolve(cms));
    for (const file of [...manifest.files, { path: 'manifest.json' }]) put('CMS/' + file.path, fs.readFileSync(inside(path.resolve(cms), file.path)));
  } else CMS.prepare({ output: path.join(target, 'CMS'), images: path.resolve(images) });
  verifyCMS(path.join(target, 'CMS'));
  put('html-unico/Kiosco-' + VERSION + '.html', single.html);
  const version = { gameId: 'p12kiosco', version: VERSION, date: DATE, schemaVersion: 1, dailyVersion: 'v5', timingVersion: 2, campaignVersion: require('../src/campaign.js').version };
  const versionText = JSON.stringify(version, null, 2) + '\n'; put('version.json', versionText); put('web/version.json', versionText);
  put('INSTRUCCIONES.txt', `Kiosco ${VERSION}\n\nweb/: juego y recursos, configuración y función api/game-state para Vercel. Requiere la configuración de servidor existente; no incluye secretos.\nhtml-unico/: abrir el HTML local sin parámetros de cuenta. Incluye arte, audio, fuentes y licencias; no incorpora la API de servidor.\nCMS/: siete pasos, textos, logos e instrucciones de integración. No está cargado ni publicado.\nmanifest.json: SHA-256 y tamaño de cada archivo de la entrega. El ZIP tiene su checksum aparte.\n`);
  const files = walk(target).filter(file => file !== incomplete).map(file => {
    const bytes = fs.readFileSync(file); return { path: posix(path.relative(target, file)), bytes: bytes.length, sha256: sha(bytes) };
  });
  const manifest = { ...version, complete: true, validation: { buildCheck: true, scripts: single.scripts, embeddedFonts: single.fonts, cmsImages: 7 }, files };
  put('manifest.json', JSON.stringify(manifest, null, 2) + '\n');
  const entries = [...files.map(file => ({ path: file.path, bytes: fs.readFileSync(inside(target, file.path)) })), { path: 'manifest.json', bytes: fs.readFileSync(path.join(target, 'manifest.json')) }];
  const archive = `Kiosco-${VERSION}.zip`, zip = zipStore(entries); put(archive, zip); put(archive + '.sha256', sha(zip) + '  ' + archive + '\n');
  fs.unlinkSync(incomplete);
  return { directory: target, archive: path.join(target, archive), bytes: zip.length, files: files.length, manifest };
}
if (require.main === module) {
  try {
    const args = process.argv.slice(2), value = key => args.includes(key) ? args[args.indexOf(key) + 1] : undefined;
    const result = prepareRelease({ images: value('--images'), cms: value('--cms'), output: value('--out') });
    console.log(JSON.stringify({ directory: result.directory, archive: result.archive, bytes: result.bytes, files: result.files }, null, 2));
  } catch (error) { console.error('Entrega no creada: ' + error.message); process.exitCode = 1; }
}
module.exports = { prepareRelease, chooseOutput, webFiles, verifyCMS, zipStore, crc32, VERSION };
