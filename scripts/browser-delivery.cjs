/* Carga, audio y exportación CMS desde el navegador temporal del arnés. Nunca usa el escritorio. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const version = require('../package.json').version;
async function run({ evaluate, wait, size, send, checks, output, url, requests }) {
  await send('Page.navigate', { url }); await wait(() => !!window.__kiosco);
  await evaluate(() => { __kiosco.ACCESS.set('lightEffects', true); __kiosco.SND.set('sfx', true); __kiosco.SND.set('mus', true); __kiosco.SND.set('vs', .8); __kiosco.SND.set('vm', .5); });
  assert.equal(await evaluate(() => document.documentElement.dataset.effects), 'light');
  await send('Page.reload'); await wait(() => !!window.__kiosco);
  assert.equal(await evaluate(() => __kiosco.ACCESS.get('lightEffects')), true);
  const first = requests.length;
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16 });
  await evaluate(() => __kiosco.SND.play('agarrar'));
  await wait(() => __kiosco.SND.stats().loaded === 1);
  const sound = await evaluate(() => __kiosco.SND.stats());
  assert.equal(sound.tracks, 1); assert.equal(sound.loading, 0);
  const audioRequests = requests.slice(first).filter(u => /sonidos\/web\//.test(u));
  assert.equal(audioRequests.every(u => /(?:agarrar|musica-1)\.mp3/.test(u)), true);
  assert.equal(audioRequests.some(u => /agarrar\.mp3/.test(u)), true);
  await evaluate(() => { __kiosco.SND.scene(); __kiosco.SND.set('mus', false); });
  assert.equal(await evaluate(() => __kiosco.SND.stats().voices), 0);
  checks.push('Efectos livianos persisten; gesto CDP dentro del perfil temporal carga sólo 1 tema y el SFX pedido, sin precarga masiva');

  // Otra pestaña del mismo Chrome de prueba permite observar visibilidad real, sin tocar las del usuario.
  const original = await send('Target.getTargetInfo');
  const other = await send('Target.createTarget', { url: 'about:blank', background: false });
  await send('Target.activateTarget', { targetId: other.targetId });
  await evaluate(() => new Promise(r => setTimeout(r, 100)));
  const hidden = await evaluate(() => document.hidden);
  if (hidden) {
    assert.equal(await evaluate(() => document.documentElement.dataset.background === 'paused' && __kiosco.SND.stats().voices === 0 && !__kiosco.SND.stats().loop), true);
    checks.push('Pestaña de prueba oculta: rotativa y audio suspendidos sin cambiar preferencias');
  }
  await send('Target.activateTarget', { targetId: original.targetInfo.targetId });
  await send('Target.closeTarget', { targetId: other.targetId });
  await wait(() => !document.hidden && document.documentElement.dataset.background === 'active');

  const cms = path.resolve(output, '../cms-imagenes'); fs.mkdirSync(cms, { recursive: true });
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 600, deviceScaleFactor: 1, mobile: false });
  for (let n = 1; n <= 7; n++) {
    await send('Page.navigate', { url: new URL('fuentes/tutorial/tutorial.html?paso=' + n, url).href });
    await wait(() => !!window.tutorialReady);
    await evaluate(async () => { await window.tutorialReady; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); });
    assert.equal(await evaluate(() => document.documentElement.dataset.version), version);
    assert.equal(await evaluate(() => [...document.images].every(i => i.complete && i.naturalWidth > 0)), true);
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85, captureBeyondViewport: false });
    const bytes = Buffer.from(shot.data, 'base64'); assert.ok(bytes.length <= 150 * 1024);
    fs.writeFileSync(path.join(cms, 'paso-' + n + '.jpg'), bytes);
  }
  assert.equal(requests.some(u => /fonts\.(?:googleapis|gstatic)\.com/.test(u)), false);
  fs.writeFileSync(path.join(output, 'carga-y-cms.json'), JSON.stringify({ sound, audioRequests, backgroundVisibilityObserved: hidden, cms, tutorialVersion: version, externalFonts: false, note: 'El sonido del proceso está silenciado. No evalúa la mezcla auditiva física de un celular.' }, null, 2));
  checks.push('7 imágenes CMS nuevas 1200×600 JPEG ≤150 KB, arte y textos ' + version + '; ninguna fuente externa');

  const artifact = process.argv.find(a => a.startsWith('--artifact='));
  if (artifact) {
    const file = path.resolve(artifact.slice('--artifact='.length)), workspace = path.resolve(__dirname, '../..');
    assert.ok(file.startsWith(workspace + path.sep) && file.endsWith('.html') && fs.existsSync(file));
    const before = requests.length;
    await size(390, 844); await send('Page.navigate', { url: pathToFileURL(file).href });
    await wait(() => !!window.__kiosco);
    await evaluate(() => document.fonts.ready);
    await wait(() => [...document.images].filter(i => i.getClientRects().length).every(i => i.complete && i.naturalWidth));
    assert.equal(await evaluate(v => document.fonts.check('16px "Alfa Slab One"') && document.querySelector('meta[name="application-version"]').content === v, version), true);
    assert.equal(requests.slice(before).some(u => /^(?:https?:)/.test(u) || /\.(?:woff2|mp3|webp|svg)(?:\?|$)/.test(u)), false);
    checks.push('HTML único ' + version + ' abre desde archivo con arte y fuentes embebidos sin pedidos externos');
  }
}
module.exports = { run };
