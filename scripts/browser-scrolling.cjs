/* Desplazamiento real CDP en el Chrome temporal del arnés. No abre navegador ni captura imágenes. */
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');

async function run({ evaluate, wait, send, size, checks, output, url }) {
  const report = { date: new Date().toISOString(), version: require('../package.json').version,
    method: 'Rueda, touch y mouse por CDP sólo en el target headless del arnés; sin entrada del escritorio ni capturas.',
    fixtures: ['Mapa continuo real: ocho barrios visibles, sin victorias sembradas.',
      'Regreso al mapa: nivel 38 ganado y 39 actual, con tableros del catálogo.',
      'Configuración real: se añaden párrafos de prueba sólo al DOM temporal hasta medir overflow suficiente. No se fuerza la altura ni se cambia el CSS.'],
    panels: {}, controls: {}, board: {}, cms: {}, passed: false };
  let viewingCMS = false;
  const idle = () => wait(() => !!__kiosco.G?.geo && !__kiosco.G.cuenta && !__kiosco.G.lock.size && document.querySelector('#modal').classList.contains('off'));
  async function settled(selector) {
    return evaluate(async selector => {
      const node = document.querySelector(selector); if (!node) throw Error('Falta panel: ' + selector);
      let before = node.scrollTop, stable = 0;
      for (let i = 0; i < 80 && stable < 4; i++) {
        await new Promise(resolve => setTimeout(resolve, 30));
        if (Math.abs(node.scrollTop - before) < .5) stable++; else stable = 0;
        before = node.scrollTop;
      }
      return { top: node.scrollTop, left: node.scrollLeft, max: node.scrollHeight - node.clientHeight };
    }, selector);
  }
  async function resetScroll(selector, phase) {
    await evaluate(({ selector, phase }) => {
      const node = document.querySelector(selector); node.scrollTop = 0; node.scrollLeft = 0;
      window.__qaScrollPhase = phase;
    }, { selector, phase });
    return settled(selector);
  }
  const state = selector => evaluate(selector => {
    const node = document.querySelector(selector), s = getComputedStyle(node), bar = getComputedStyle(node, '::-webkit-scrollbar'), r = node.getBoundingClientRect();
    return { top: node.scrollTop, left: node.scrollLeft, clientHeight: node.clientHeight, scrollHeight: node.scrollHeight,
      max: node.scrollHeight - node.clientHeight, overflowY: s.overflowY, scrollbarWidth: s.scrollbarWidth,
      webkitScrollbar: { display: bar.display, width: bar.width, height: bar.height }, rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } };
  }, selector);
  async function background(selector) {
    return evaluate(selector => {
      const node = document.querySelector(selector), r = node.getBoundingClientRect();
      const clip = { left: Math.max(4, r.left + 3), top: Math.max(4, r.top + 3), right: Math.min(innerWidth - 4, r.right - 3), bottom: Math.min(innerHeight - 4, r.bottom - 3) };
      for (let parent = node.parentElement; parent; parent = parent.parentElement) {
        const s = getComputedStyle(parent), p = parent.getBoundingClientRect();
        if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) { clip.left = Math.max(clip.left, p.left + 3); clip.right = Math.min(clip.right, p.right - 3); }
        if (/(auto|scroll|hidden|clip)/.test(s.overflowY)) { clip.top = Math.max(clip.top, p.top + 3); clip.bottom = Math.min(clip.bottom, p.bottom - 3); }
      }
      for (const fy of [.78, .68, .58, .48, .88]) for (const fx of [.025, .975, .07, .93, .2, .5, .8]) {
        const x = clip.left + (clip.right - clip.left) * fx, y = clip.top + (clip.bottom - clip.top) * fy;
        const hit = document.elementFromPoint(x, y);
        if (hit?.closest('#mapScroll,#modal>.card,#modal>.tapa,#dbg') === node && !hit.closest('button,input,select,textarea,a,summary,label,[role="button"],[contenteditable],#board')) {
          const travel = Math.min(120, (y - clip.top) * .65);
          if (travel >= 20) return { x, y, endY: y - travel, travel, target: hit.tagName, clip };
        }
      }
      throw Error('No hay fondo visible para iniciar el gesto en ' + selector);
    }, selector);
  }
  async function mouseDrag(from, to) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y, button: 'none', buttons: 0 });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: from.x, y: from.y, button: 'left', buttons: 1, clickCount: 1 });
    for (const step of [.2, .4, .6, .8, 1]) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x + (to.x - from.x) * step,
      y: from.y + (to.y - from.y) * step, button: 'left', buttons: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: to.x, y: to.y, button: 'left', buttons: 0, clickCount: 1 });
  }
  async function mouseClick(point) {
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', buttons: 1, clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', buttons: 0, clickCount: 1 });
  }
  async function enter() {
    const key = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
    await send('Input.dispatchKeyEvent', { ...key, type: 'keyDown', text: '\r', unmodifiedText: '\r' });
    await send('Input.dispatchKeyEvent', { ...key, type: 'keyUp' });
  }
  async function touchDrag(point) {
    const touch = y => [{ x: point.x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touch(point.y) });
    for (const step of [.12, .25, .4, .55, .7, .85, 1]) {
      await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: touch(point.y + (point.endY - point.y) * step) });
      await evaluate(() => new Promise(resolve => setTimeout(resolve, 20)));
    }
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await send('Emulation.setTouchEmulationEnabled', { enabled: false });
  }
  async function testPanel(selector, name) {
    const initial = await state(selector);
    assert.ok(initial.max > 20 && /^(auto|scroll|overlay)$/.test(initial.overflowY), 'Debe existir overflow real: ' + JSON.stringify(initial));
    assert.equal(initial.scrollbarWidth, 'none', 'scrollbar-width debe ocultar el indicador');
    assert.equal(initial.webkitScrollbar.display, 'none', 'El indicador WebKit debe quedar oculto');
    assert.equal(parseFloat(initial.webkitScrollbar.width), 0); assert.equal(parseFloat(initial.webkitScrollbar.height), 0);
    const entry = report.panels[name] = { selector, initial };
    for (const mode of ['wheel', 'touch', 'mouse']) {
      const before = await resetScroll(selector, name + '-' + mode), point = await background(selector);
      if (mode === 'wheel') await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: point.x, y: point.y, deltaX: 0,
        deltaY: Math.min(160, Math.max(30, before.max / 3)), buttons: 0 });
      else if (mode === 'touch') await touchDrag(point);
      else await mouseDrag(point, { x: point.x, y: point.endY });
      const after = await settled(selector);
      entry[mode] = { before, after, point };
      assert.ok(after.top > before.top + 2, name + ' no se desplazó con ' + mode + ': ' + JSON.stringify(entry[mode]));
      const events = await evaluate(phase => window.__qaScrollEvents.filter(event => event.phase === phase), name + '-' + mode);
      entry[mode].events = events;
      if (mode === 'wheel') { assert.ok(events.some(event => event.type === 'wheel')); assert.ok(events.filter(event => event.type === 'wheel').every(event => !event.prevented)); }
      if (mode === 'touch') { assert.ok(events.some(event => event.pointerType === 'touch' || event.type === 'touchmove')); assert.ok(events.every(event => !event.prevented)); }
      if (mode === 'mouse') assert.ok(events.some(event => event.type === 'pointermove' && event.pointerType === 'mouse' && event.prevented));
    }
  }
  try {
    if (url) { await send('Page.navigate', { url }); await wait(() => !!window.__kiosco); }
    await evaluate(() => {
      if (!['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname) || __kiosco.APP.app) throw Error('Sólo se permiten fixtures en el servidor local del arnés.');
      if (__kiosco.G) { __kiosco.G.over = true; __kiosco.G.resultHandled = 'qa-scroll-reset'; }
      __kiosco.RESUME.clear(); __kiosco.VIDAS.sinCobro(); localStorage.clear(); sessionStorage.clear();
      localStorage.setItem('kiosco-cuenta-prueba', 'aso');
      localStorage.setItem('kiosco-p12', JSON.stringify({ best: {}, open: 1, tut: true, avIntro: true,
        vistas: { persiana: true, envuelto: true, rotativa: true, caja: true, caramelo: true, pedido: true, vuelto: true } }));
      localStorage.setItem('kiosco-accesibilidad', JSON.stringify({ motion: 'reduced', vibration: false, beltSteps: true }));
      localStorage.setItem('kiosco-sonido', JSON.stringify({ sfx: false, mus: false, vs: .35, vm: .45 }));
    });
    await send('Page.reload'); await wait(() => !!window.__kiosco); if (size) await size(390, 640);
    await send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await evaluate(() => {
      window.__qaScrollEvents = []; window.__qaScrollPhase = 'setup'; window.__qaScrollWatchers = [];
      for (const type of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'touchstart', 'touchmove']) {
        const listener = event => window.__qaScrollEvents.push({ phase: window.__qaScrollPhase, type,
          pointerType: event.pointerType || null, prevented: event.defaultPrevented, target: event.target.tagName });
        document.addEventListener(type, listener, { passive: true }); window.__qaScrollWatchers.push({ type, listener });
      }
      __kiosco.PROC.map();
    });
    await evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await testPanel('#mapScroll', 'map');
    checks.push('Mapa con overflow medido y barras ocultas: rueda, touch nativo y pan de mouse CDP desplazan el panel');

    await resetScroll('#mapScroll', 'map-button');
    const currentPoint = await evaluate(() => {
      const button = document.querySelector('#mapScroll .lvl[aria-current="step"]'); button.scrollIntoView({ block: 'center' });
      const r = button.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await settled('#mapScroll'); await mouseClick(currentPoint); await idle();
    report.controls.currentLevel = await evaluate(() => ({ used: __kiosco.G.used, n: __kiosco.G.n, mode: __kiosco.G.mode }));
    assert.deepEqual(report.controls.currentLevel, { used: 0, n: 1, mode: 'av' });
    await evaluate(() => document.querySelector('#btnCfg').click());
    report.controls.modalFixture = await evaluate(() => {
      const card = document.querySelector('#modal>.card'), body = card.querySelector('.body'), actions = body.querySelector('.cfg-actions');
      let added = 0;
      while (card.scrollHeight - card.clientHeight < Math.max(160, card.clientHeight * .75) && added < 64) {
        const p = document.createElement('p'); p.dataset.qaScrollFixture = 'true';
        p.textContent = 'Contenido de prueba de desplazamiento. Este párrafo existe sólo en el DOM temporal para verificar rueda, gesto táctil y arrastre del panel.';
        body.insertBefore(p, actions); added++;
      }
      return { paragraphsAdded: added, clientHeight: card.clientHeight, scrollHeight: card.scrollHeight };
    });
    await testPanel('#modal>.card', 'modal');
    checks.push('Modal real con texto fixture y overflow medido: rueda, touch nativo y pan CDP siguen disponibles sin mostrar barras');

    const closePoint = await evaluate(() => {
      const button = document.querySelector('#modal [data-a="close"]'); button.scrollIntoView({ block: 'center' });
      const r = button.getBoundingClientRect(); window.__qaScrollPhase = 'modal-button-drag';
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, endY: Math.max(8, r.top - Math.max(20, r.height)) };
    });
    const beforeButton = await settled('#modal>.card');
    await mouseDrag(closePoint, { x: closePoint.x, y: closePoint.endY });
    const afterButton = await settled('#modal>.card');
    const buttonEvents = await evaluate(() => window.__qaScrollEvents.filter(event => event.phase === 'modal-button-drag'));
    report.controls.buttonDrag = { before: beforeButton, after: afterButton, events: buttonEvents };
    assert.ok(Math.abs(afterButton.top - beforeButton.top) <= 1, 'Arrastrar desde Cerrar no debe desplazar el panel');
    assert.ok(buttonEvents.filter(event => event.type === 'pointermove').every(event => !event.prevented));
    const closeAgain = await evaluate(() => {
      const button = document.querySelector('#modal [data-a="close"]'), r = button.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await mouseClick(closeAgain); await idle(); report.controls.closeWorked = true;

    const move = await evaluate(() => __kiosco.CAMPAIGN.solution(1)[0]);
    const boardPoints = await evaluate(([a, sa, b, sb]) => {
      const item = __kiosco.G.sh[a].f[sa], source = [...document.querySelectorAll('#board>.it')].find(node => node.it === item && node.layer === 0),
        destination = document.querySelector(`.board-cell[data-shelf="${b}"][data-slot="${sb}"]`);
      if (!source || !destination) throw Error('Falta origen/destino del tablero real.');
      const r = source.getBoundingClientRect(), d = destination.getBoundingClientRect(); window.__qaScrollPhase = 'board-drag';
      return { from: { x: r.left + r.width / 2, y: r.top + r.height / 2 }, to: { x: d.left + d.width / 2, y: d.top + d.height / 2 },
        before: { used: __kiosco.G.used, lives: __kiosco.VIDAS.n, mapTop: document.querySelector('#mapScroll').scrollTop } };
    }, move);
    await mouseDrag(boardPoints.from, boardPoints.to); await wait(() => !__kiosco.G.lock.size);
    report.board = { before: boardPoints.before, after: await evaluate(() => ({ used: __kiosco.G.used, lives: __kiosco.VIDAS.n, mapTop: document.querySelector('#mapScroll').scrollTop })) };
    assert.equal(report.board.after.used, report.board.before.used + 1); assert.equal(report.board.after.lives, report.board.before.lives);
    assert.equal(report.board.after.mapTop, report.board.before.mapTop);
    checks.push('El pan no roba controles: la ficha actual y Cerrar funcionan; arrastrar desde botón no desplaza y arrastrar un producto mueve una sola vez sin costo de vida');

    await evaluate(() => {
      __kiosco.DBGUI.abrir();
      document.querySelectorAll('#dbg details').forEach(group => { group.open = true; });
    });
    await testPanel('#dbg', 'debug');
    await evaluate(() => __kiosco.DBGUI.cerrar());
    checks.push('Debug se desplaza con la rueda, el dedo y el arrastre desde el fondo con las barras ocultas');

    await evaluate(() => {
      const app = __kiosco;
      app.RESUME.clear(); app.VIDAS.sinCobro();
      const replay = app.CAMPAIGN.get(38), current = app.CAMPAIGN.get(39);
      localStorage.setItem('kiosco-proc', JSON.stringify({ n: 39, cur: current, done: { 38: 0 }, lv: { 38: replay },
        levelVersions: { 38: replay.campaignVersion, 39: current.campaignVersion } }));
    });
    await send('Page.reload');
    await wait(() => window.__kiosco?.PROC.S.n === 39 && !document.querySelector('#home').classList.contains('off'));
    await evaluate(() => document.querySelector('#btnAv').focus()); await enter();
    await wait(() => !document.querySelector('#map').classList.contains('off') && document.activeElement?.dataset.n === '39');
    const before = await evaluate(() => {
      const panel = document.querySelector('#mapScroll'), group = panel.querySelector('.journey-barrio[data-current]');
      const section = group.getBoundingClientRect(), tile = group.querySelector('.lvl[aria-current="step"]').getBoundingClientRect();
      const frame = panel.getBoundingClientRect(), scale = frame.height / panel.offsetHeight;
      const toScrollCoordinate = value => panel.scrollTop + (value - frame.top) / scale - panel.clientTop;
      const prior = group.previousElementSibling?.getBoundingClientRect();
      const includePrevious = !!prior && (section.bottom - prior.top) / scale + 24 <= panel.clientHeight;
      const targetTop = toScrollCoordinate(includePrevious ? prior.top : section.top) - 6;
      const targetBottom = toScrollCoordinate(tile.bottom) + 8 - panel.clientHeight;
      const expected = Math.min(panel.scrollHeight - panel.clientHeight, Math.max(0, targetTop, targetBottom));
      const startingFocus = +document.activeElement.dataset.n, startTop = panel.scrollTop;
      const replay = panel.querySelector('.lvl[data-n="38"]');
      replay.scrollIntoView({ block: 'nearest' }); replay.focus({ preventScroll: true });
      return { startExpected: expected, startTop, startingFocus, includePrevious, resumeTop: panel.scrollTop };
    });
    assert.equal(before.startingFocus, 39);
    assert.ok(Math.abs(before.startTop - before.startExpected) <= 2, 'El panel muestra el barrio actual y conserva contexto si hay lugar');
    assert.ok(before.resumeTop > 0);
    await enter();
    await wait(() => __kiosco.G?.n === 38 && !document.querySelector('#game').classList.contains('off'));
    await idle();
    await evaluate(() => document.querySelector('#btnMap').click());
    await wait(() => !document.querySelector('#map').classList.contains('off') && document.activeElement?.dataset.n === '38');
    const returned = await settled('#mapScroll');
    assert.ok(Math.abs(returned.top - before.resumeTop) <= 2, 'El regreso al mapa conserva el desplazamiento de la ficha elegida');
    report.controls.mapReturn = { before, returned };
    checks.push('El mapa enfoca el siguiente nivel al entrar con teclado y al volver de una repetición restaura la ficha y el desplazamiento');
    assert.ok(url, 'Se necesita la URL local para revisar el visor CMS y volver al juego.');
    await send('Page.navigate', { url: new URL('fuentes/tutorial/tutorial.html', url).href }); viewingCMS = true;
    await wait(() => !!window.tutorialReady); await evaluate(() => window.tutorialReady);
    report.cms.viewer = await evaluate(async () => {
      const node = document.scrollingElement, style = getComputedStyle(node), bar = getComputedStyle(node, '::-webkit-scrollbar');
      const images = await Promise.all([...document.images].map(async (image, index) => {
        const response = await fetch(image.currentSrc), bytes = await response.arrayBuffer(), digest = await crypto.subtle.digest('SHA-256', bytes);
        return { n: index + 1, url: decodeURIComponent(new URL(image.currentSrc).pathname), loaded: image.complete && image.naturalWidth === 1200 && image.naturalHeight === 600,
          status: response.status, alt: image.alt, bytes: bytes.byteLength, sha256: [...new Uint8Array(digest)].map(n => n.toString(16).padStart(2, '0')).join('') };
      }));
      return { version: document.documentElement.dataset.version, cmsOriginal: document.documentElement.dataset.cmsOriginal,
        images, documentScroller: node === document.documentElement, clientHeight: node.clientHeight, scrollHeight: node.scrollHeight,
        scrollbarWidth: style.scrollbarWidth, webkitScrollbar: { display: bar.display, width: bar.width, height: bar.height } };
    });
    assert.equal(report.cms.viewer.version, report.version); assert.equal(report.cms.viewer.cmsOriginal, 'kiosco-cms-2026-12-14');
    assert.equal(report.cms.viewer.images.length, 7); assert.equal(report.cms.viewer.documentScroller, true);
    assert.equal(report.cms.viewer.scrollbarWidth, 'none'); assert.equal(report.cms.viewer.webkitScrollbar.display, 'none');
    for (const image of report.cms.viewer.images) {
      const original = fs.readFileSync(path.resolve(__dirname, '../../PARA EL CMS/tutorial', 'paso-' + image.n + '.jpg'));
      assert.equal(image.url, '/PARA EL CMS/tutorial/paso-' + image.n + '.jpg'); assert.equal(image.status, 200); assert.equal(image.loaded, true); assert.ok(image.alt);
      assert.equal(image.bytes, original.length); assert.equal(image.sha256, crypto.createHash('sha256').update(original).digest('hex'));
    }
    for (const mode of ['wheel', 'touch']) {
      const before = await resetScroll('html', 'cms-' + mode);
      const point = await evaluate(() => ({ x: innerWidth / 2, y: innerHeight * .78, endY: innerHeight * .32 }));
      if (mode === 'wheel') await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: point.x, y: point.y, deltaX: 0, deltaY: Math.min(160, Math.max(30, before.max / 3)), buttons: 0 });
      else await touchDrag(point);
      const after = await settled('html'); report.cms[mode] = { before, after };
      assert.ok(after.top > before.top + 2, 'El visor CMS no se desplazó con ' + mode);
    }
    checks.push('Visor CMS por HTTP: siete JPG cargados e idénticos a los originales, barras ocultas y desplazamiento documental con rueda y touch CDP');
    await send('Page.navigate', { url }); await wait(() => !!window.__kiosco); viewingCMS = false;
    report.passed = true; return report;
  } catch (error) {
    report.error = error.stack || String(error); throw error;
  } finally {
    try { await send('Emulation.setTouchEmulationEnabled', { enabled: false }); } catch (_) {}
    if (viewingCMS) try { await send('Page.navigate', { url }); await wait(() => !!window.__kiosco); } catch (_) {}
    try { await evaluate(() => { for (const { type, listener } of window.__qaScrollWatchers || []) document.removeEventListener(type, listener);
      document.querySelectorAll('[data-qa-scroll-fixture]').forEach(node => node.remove()); delete window.__qaScrollWatchers; }); } catch (_) {}
    report.finishedAt = new Date().toISOString(); fs.writeFileSync(path.join(output, 'scrolling-e2e.json'), JSON.stringify(report, null, 2));
  }
}

module.exports = { run };
