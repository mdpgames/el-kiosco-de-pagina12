/* Pruebas del proyecto en Chrome headless: perfil temporal, sin ventanas ni entrada del escritorio. */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const { handler } = require('./serve.cjs');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run() {
  const executable = process.env.KIOSCO_TEST_CHROME || 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
  if (!fs.existsSync(executable)) throw new Error('Definí KIOSCO_TEST_CHROME con la ruta de Chrome.');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'kiosco-browser-'));
  const thirdPhase = process.argv.includes('--phase=3');
  const fourthPhase = process.argv.includes('--phase=4');
  const fifthPhase = process.argv.includes('--phase=5');
  const finalPhase = process.argv.includes('--phase=final');
  const artOnly = process.argv.includes('--phase=arte');
  const adventure = process.argv.includes('--phase=aventura') || !process.argv.some(a=>a.startsWith('--phase='));
  const restorePhase = adventure || process.argv.includes('--phase=restore');
  const comparePhase = process.argv.includes('--phase=compare');
  const polishPhase = process.argv.includes('--phase=polish');
  const simplePhase = restorePhase || comparePhase || polishPhase || artOnly || process.argv.includes('--phase=simple');
  const standalone = process.argv.includes('--standalone') ? path.resolve(__dirname, '../Kiosco-' + require('../package.json').version + '.html') : null;
  const artifactOnly = process.argv.includes('--artifact-only');
  const extrasOnly = process.argv.includes('--extras-only');
  const entryOnly = process.argv.includes('--entry-only');
  const campaignSample = process.argv.find(a => a.startsWith('--campaign-sample='));
  const completePhase = thirdPhase || fourthPhase || fifthPhase || finalPhase || process.argv.includes('--phase=2-complete');
  const nextPhase = completePhase || process.argv.includes('--phase=2');
  const output = path.resolve(__dirname, finalPhase ? (artifactOnly ? '../../pruebas/2026-12-16-revision-final/navegador-html-unico' : '../../pruebas/2026-12-16-revision-final/navegador') : fifthPhase ? '../../pruebas/2026-12-16-tanda-5/navegador' : fourthPhase ? '../../pruebas/2026-12-16-tanda-4/navegador' : thirdPhase ? '../../pruebas/2026-12-16-tanda-3/' + (campaignSample ? 'navegador-revision-visual' : 'navegador') : completePhase ? '../../pruebas/2026-12-16-tanda-2-final' : nextPhase ? '../../pruebas/2026-12-16-tanda-2-headless' : '../../pruebas/2026-12-16-navegador-aislado');
  const feedback = process.argv.includes('--feedback');
  const reviewDir = '../../pruebas/mapa-debug/';
  const debugMap = process.argv.includes('--map-debug');
  const startOnly = process.argv.includes('--start');
  const sampleFrom = process.argv.find(a => /^--campaign-from=\d+$/.test(a))?.split('=')[1];
  const testOutput = startOnly ? path.resolve(__dirname,reviewDir,standalone ? 'arranque-html' : 'arranque') : debugMap ? path.resolve(__dirname,reviewDir,standalone ? 'selector-html' : 'selector-web') :
    standalone ? path.resolve(__dirname,reviewDir,'sin-conexion') : artOnly ? path.resolve(__dirname, '../../pruebas/2026-12-18-kiosco/arte') :
    adventure && sampleFrom ? path.resolve(__dirname, reviewDir, 'muestra-' + sampleFrom) :
    adventure && process.argv.includes('--smoke') ? path.resolve(__dirname, reviewDir, 'controles') :
    comparePhase ? path.resolve(__dirname,'../../documentos/2026-12-16_comparativo/capturas') : simplePhase ? path.resolve(__dirname, (restorePhase ? reviewDir : polishPhase ? '../../pruebas/2026-12-16-marta-final/' : '../../pruebas/2026-12-16-simplificacion/') + (feedback ? 'pantallas' : artifactOnly ? 'html-unico' : entryOnly ? 'entrada-mecanica' : extrasOnly ? 'extras' : restorePhase ? 'navegador-final' : 'navegador')) : output;
  fs.mkdirSync(testOutput, { recursive: true });
  // La prueba aislada del arte permite revisar src/ antes de generar el HTML de entrega.
  const preview = artOnly && require('./build.cjs').build();
  const server = http.createServer(comparePhase ? require('./browser-comparison.cjs').handler : (req, res) => {
    if (!preview || req.url !== '/') return handler(req, res);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(preview);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = standalone ? require('node:url').pathToFileURL(standalone).href : 'http://127.0.0.1:' + server.address().port + '/';
  const child = spawn(executable, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--mute-audio', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  let startupStderr=''; child.stderr.on('data', bytes=>{startupStderr=(startupStderr+bytes.toString()).slice(-2000);});
  let ws, sequence = 0; const pending = new Map(), errors = [], checks = [], requests = [];
  const send = (method, params = {}, timeout = 30000, sessionId) => new Promise((resolve, reject) => {
    const id = ++sequence, timer = setTimeout(() => { pending.delete(id); reject(new Error('Timeout: ' + method)); }, timeout);
    pending.set(id, { resolve, reject, timer }); ws.send(JSON.stringify({ id, method, params, ...(sessionId?{sessionId}:{}) }));
  });
  const evaluate = async (fn, arg) => {
    const result = await send('Runtime.evaluate', { expression: '(' + fn.toString() + ')(' + JSON.stringify(arg ?? null) + ')', awaitPromise: true, returnByValue: true }, 90000);
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  const wait = async (fn, timeout = 10000) => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) { if (await evaluate(fn)) return; await pause(40); }
    throw new Error('No se cumplió una condición de la página: ' + fn.toString());
  };
  const photo = async name => {
    if (simplePhase && !feedback && !artifactOnly && !adventure) return;
    await evaluate(() => Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]));
    await evaluate(async () => {
      const finite = document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity && a.playState === 'running');
      await Promise.race([Promise.all(finite.map(a => a.finished.catch(() => {}))), new Promise(r => setTimeout(r, 1000))]);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    const result = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    fs.writeFileSync(path.join(testOutput, name + '.png'), Buffer.from(result.data, 'base64'));
  };
  const size = async (width, height) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
    await evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  };
  try {
    let port;
    for (let i = 0; i < 80; i++) {
      try { port = Number(fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]); if (port) break; } catch {}
      if (child.exitCode !== null) throw new Error('Chrome headless no pudo iniciar (salida '+child.exitCode+'). '+startupStderr.trim());
      await pause(100);
    }
    if (!port) throw new Error('Chrome headless no abrió su puerto local de prueba.');
    const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
    const page = tabs.find(t => t.type === 'page' && t.url === 'about:blank');
    if (!page) throw new Error('No apareció la página del perfil temporal.');
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    ws.onmessage = event => {
      const message = JSON.parse(event.data);
      if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      if (message.method === 'Network.requestWillBeSent') requests.push(message.params.request.url);
      const task = pending.get(message.id); if (!task) return;
      pending.delete(message.id); clearTimeout(task.timer);
      message.error ? task.reject(new Error(message.error.message)) : task.resolve(message.result);
    };
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 1, mobile: true });
    if (standalone) await send('Network.emulateNetworkConditions', { offline:true, latency:0, downloadThroughput:0, uploadThroughput:0 });
    const study = process.argv.includes('--study');
    await send('Page.navigate', { url: study ? url+'?medir=1&bot=1' : url });
    await wait(() => !!window.__kiosco);
    if (fourthPhase || fifthPhase || finalPhase || simplePhase) {
      assert.deepEqual(await evaluate(() => __kiosco.SND.stats()), { loaded: 0, loading: 0, voices: 0, tracks: 0, loop: false, maxVoices: 8, maxSame: 2 });
      await evaluate(() => document.fonts.ready);
      assert.equal(await evaluate(() => document.fonts.check('16px "Alfa Slab One"') && document.fonts.check('16px Oswald')), true);
      assert.equal(requests.some(u => /fonts\.(googleapis|gstatic)\.com/.test(u) || /sonidos\/web\//.test(u)), false);
      checks.push('Inicio sin descargas de sonido; fuentes locales listas sin Google Fonts');
    }
    if (study) {
      await send('Emulation.setFocusEmulationEnabled',{enabled:true});
      await wait(()=>!!document.querySelector('#studyReaction') && !document.getElementById('dbg').hidden);
      assert.equal(await evaluate(()=>document.querySelector('#studyStart').disabled),true);
      await size(320,568);
      await evaluate(()=>document.querySelector('#studyReaction').click());
      await wait(()=>document.querySelector('#reactionTest')?.open);
      await photo('00-test-visual-320');
      assert.equal(await evaluate(()=>{const d=document.querySelector('#reactionTest');return d.scrollWidth<=d.clientWidth+1;}),true);
      await evaluate(()=>document.querySelector('#reactionStart').click());
      for (let j=0;j<12;j++){
        await wait(()=>document.querySelector('#reactionPad')?.dataset.state==='go',6500);
        await pause(220);
        for (const type of ['keyDown','keyUp'])
          await send('Input.dispatchKeyEvent',{type,key:' ',code:'Space',windowsVirtualKeyCode:32,nativeVirtualKeyCode:32});
      }
      await wait(()=>!document.querySelector('#reactionExport').hidden);
      assert.match(await evaluate(()=>document.querySelector('#reactionResult').textContent),/Mediana.*ms/);
      await evaluate(()=>{document.getElementById('reactionClose').click();document.getElementById('d_x').click();});
      await wait(()=>!document.querySelector('#reactionTest') && document.getElementById('dbg').hidden);
      checks.push('El panel excluye entradas automáticas. Test visual de 2 prácticas y 10 respuestas sintéticas sin guardar resultados.');
      await send('Emulation.setFocusEmulationEnabled',{enabled:false});
      await send('Page.navigate',{url});
      await wait(()=>!!window.__kiosco && !location.search);
    }
    if(!simplePhase&&!process.argv.includes('--campaign-only')&&!artifactOnly) {
    await wait(() => [...document.images].filter(i => i.getClientRects().length).every(i => i.complete && i.naturalWidth > 0));
    await photo('01-inicio-360'); checks.push('Inicio local con imágenes visibles cargadas');

    await evaluate(() => window.__kiosco.TUT.run(() => window.__kiosco.HOME.show(), true));
    await wait(() => window.__kiosco.G?.mode === 'tut' && !!document.querySelector('.tutbox'));
    if (nextPhase) {
      assert.equal(await evaluate(() => document.querySelector('.tutbox').parentElement.classList.contains('tips')), true);
      assert.equal(await evaluate(() => getComputedStyle(document.querySelector('#game>.hud')).display), 'none');
      assert.equal(await evaluate(() => document.querySelector('#board').getBoundingClientRect().bottom <= document.querySelector('.tutbox').getBoundingClientRect().top + 2), true);
      checks.push('Práctica sin contadores y texto fuera del tablero');
    }
    await evaluate(() => window.__kiosco.doMove(0, 1, 1, 1, 'tap'));
    await wait(() => document.querySelector('.tutbox .th span')?.textContent.startsWith('2'));
    await photo('02-tutorial-toque-360'); checks.push('Tutorial avanza con toque en DOM real');
    await evaluate(() => window.__kiosco.TUT.close());

    await evaluate(() => window.__kiosco.PROC.play(true));
    await wait(() => window.__kiosco.G?.mode === 'av' && window.__kiosco.G.geo && !window.__kiosco.G.cuenta);
    await evaluate(() => document.querySelector('#btnRetry').click());
    await wait(() => window.__kiosco.G?.mode === 'av' && window.__kiosco.G.geo);
    assert.deepEqual(await evaluate(() => ({ mode: __kiosco.G.mode, hints: __kiosco.G.hints, scoreHidden: document.querySelector('#hScoreBox').hidden, livesHidden: document.querySelector('#gameVidas').hidden })), { mode: 'av', hints: 1, scoreHidden: true, livesHidden: false });
    await photo('03-reinicio-aventura-360'); checks.push('Reinicio sin mover conserva Aventura y sus ayudas');
    if (nextPhase) {
      assert.equal(await evaluate(() => document.querySelectorAll('.move-division').length === __kiosco.G.L.moves - 1), true);
      assert.equal(await evaluate(() => parseFloat(getComputedStyle(document.querySelector('#hMovesBox .k')).fontSize) >= 12), true);
      assert.equal(await evaluate(() => document.querySelector('#btnHint').getAttribute('aria-label').includes('Cuesta 1 movimiento')), true);
      assert.equal(await evaluate(() => { const e = document.querySelector('.rule-open'), r = e.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.rule-open') === e; }), true);
      checks.push('Un tramo por movimiento, texto de movimientos legible y costo accesible');
    }

    await evaluate(() => { __kiosco.G.hintOk = true; document.querySelector('#btnHint').click(); });
    await wait(() => __kiosco.G.used === 1 && !!__kiosco.G.vidaId);
    if (completePhase) {
      const paid = await evaluate(() => ({ used: __kiosco.G.used, hints: __kiosco.G.hints, lives: __kiosco.VIDAS.n }));
      assert.equal(await evaluate(() => document.querySelector('#btnHint').textContent.includes('Repetir pista')), true);
      await evaluate(() => document.querySelector('#btnHint').click());
      assert.deepEqual(await evaluate(() => ({ used: __kiosco.G.used, hints: __kiosco.G.hints, lives: __kiosco.VIDAS.n })), paid);
      checks.push('Pista pagada repetida desde su botón sin otro movimiento, ayuda ni vida');
    }
    if (nextPhase) assert.equal(await evaluate(() => Math.abs(parseFloat(document.querySelector('#hBar').style.width) - parseFloat(document.querySelector('.move-division[data-left="' + (__kiosco.G.L.moves - __kiosco.G.used) + '"]').style.left)) < .001), true);
    await evaluate(() => { window.__qaGame = __kiosco.G; window.__qaSnapshot = JSON.stringify(__kiosco.compact()); document.querySelector('#btnCfg').click(); document.querySelector('#cfgTut').click(); });
    await wait(() => !!document.querySelector('#tutHelpClose') && document.querySelector('#game').inert);
    assert.equal(await evaluate(() => __kiosco.G === window.__qaGame && JSON.stringify(__kiosco.compact()) === window.__qaSnapshot && __kiosco.G.used === 1), true);
    await photo('04-ayuda-sin-abandonar-360');
    await evaluate(() => document.querySelector('#tutHelpClose').click());
    await wait(() => !document.querySelector('#game').inert);
    checks.push('Pista inicial registra intento y consultar ayuda conserva partida y coste');
    await send('Page.reload'); await wait(() => !!window.__kiosco);
    assert.equal(await evaluate(() => __kiosco.VIDAS.n), 3); checks.push('Recargar conserva una Aventura reanudable sin cobrar vida'); await evaluate(() => __kiosco.RESUME.clear());

    await evaluate(() => { localStorage.setItem('kiosco-cuenta-prueba', 'aso'); __kiosco.VIDAS.sync(); return __kiosco.PROC.replay(41); });
    await evaluate(() => { while (document.querySelector('#tutNext') && !document.querySelector('#modal').classList.contains('off')) document.querySelector('#tutNext').click(); });
    await wait(() => __kiosco.G?.n === 41 && __kiosco.G.geo && !__kiosco.G.cuenta);
    await evaluate(() => document.querySelector('#btnRetry').click());
    await wait(() => __kiosco.G?.n === 41 && __kiosco.G.mode === 'av' && __kiosco.G.geo);
    await photo('05-nivel-41-360'); checks.push('Nivel 41 de la campaña vigente reiniciado sin caer en lista antigua');
    if (nextPhase) {
      await evaluate(() => document.querySelector('#btnCfg').click());
      await wait(() => !!document.querySelector('#cfgMotion'));
      await evaluate(() => { const e = document.querySelector('#cfgMotion'); e.value = 'normal'; e.dispatchEvent(new Event('change', { bubbles: true })); });
      assert.equal(await evaluate(() => document.documentElement.getAttribute('data-motion')), 'normal');
      await evaluate(() => { const e = document.querySelector('#cfgMotion'); e.value = 'reduced'; e.dispatchEvent(new Event('change', { bubbles: true })); const t = document.querySelector('#cfgTextLarge'); t.checked = true; t.dispatchEvent(new Event('change', { bubbles: true })); });
      assert.equal(await evaluate(() => document.documentElement.getAttribute('data-motion')), 'reduced');
      assert.equal(await evaluate(() => document.documentElement.getAttribute('data-text-size')), 'large');
      await photo('05b-configuracion-accesibilidad');
      assert.equal(await evaluate(() => { const c = document.querySelector('#modal>.card'), r = c.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && ['auto', 'scroll'].includes(getComputedStyle(c).overflowY); }), true);
      // Tab se prueba únicamente dentro de la página headless, sin entrada del escritorio.
      await size(320, 480);
      assert.equal(await evaluate(() => {
        const card = document.querySelector('#modal>.card');
        const items = [...card.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])')].filter(e => !e.disabled && !e.hidden && e.getClientRects().length && !e.closest('[hidden], [inert]'));
        card.scrollTop = card.scrollHeight; items.at(-1).focus({ preventScroll: true });
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
        return card.scrollHeight > card.clientHeight && document.activeElement === items[0];
      }), true);
      await evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      assert.equal(await evaluate(() => {
        const a = document.activeElement.getBoundingClientRect(), c = document.querySelector('#modal>.card').getBoundingClientRect();
        return a.top >= c.top && a.bottom <= c.bottom;
      }), true);
      await evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })));
      await evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      assert.equal(await evaluate(() => {
        const a = document.activeElement, r = a.getBoundingClientRect(), c = document.querySelector('#modal>.card').getBoundingClientRect();
        return a.getAttribute('data-a') === 'close' && r.top >= c.top && r.bottom <= c.bottom;
      }), true);
      await size(360, 640);
      await evaluate(() => { __kiosco.ACCESS.set('textLarge', false); __kiosco.ACCESS.set('motion', 'system'); document.querySelector('#modal [data-a="close"]').click(); });
      await wait(() => !document.querySelector('#game').inert);
      checks.push('Preferencias, texto grande y foco visible al recorrer Configuración con scroll');
    }
    if (completePhase) {
      for (const key of ['persiana', 'envuelto', 'rotativa', 'caja', 'caramelo', 'pedido']) {
        const initial = await evaluate(key => {
          window.__practiceOrigin = __kiosco.G;
          const snapshot = { board: __kiosco.compact(), used: __kiosco.G.used, hints: __kiosco.G.hints, lives: __kiosco.VIDAS.n };
          __kiosco.TUT.help(key); document.querySelector('#tutPractice').click(); return snapshot;
        }, key);
        await wait(() => !!document.querySelector('#practiceBoard'));
        await photo('11-practica-' + key);
        assert.equal(await evaluate(key => {
          for (const move of __kiosco.PRACTICE.definitions[key].solution) {
            if (move[0] === 'belt') { document.querySelector('#practiceBelt').click(); continue; }
            const [a, sa, b, sb] = move;
            const source = document.querySelector(`#practiceBoard [data-i="${a}"][data-s="${sa}"]`);
            if (!source || source.disabled) throw Error('Origen inaccesible: ' + key);
            source.click();
            const target = document.querySelector(`#practiceBoard [data-i="${b}"][data-s="${sb}"]`);
            if (!target || target.disabled) throw Error('Destino inaccesible: ' + key);
            target.click();
          }
          return __kiosco.PRACTICE.getState().done;
        }, key), true);
        await evaluate(() => document.querySelector('#practiceBack').click());
        assert.equal(await evaluate(() => __kiosco.G === window.__practiceOrigin && !!document.querySelector('#tutHelpTopic')), true);
        assert.deepEqual(await evaluate(() => ({ board: __kiosco.compact(), used: __kiosco.G.used, hints: __kiosco.G.hints, lives: __kiosco.VIDAS.n })), initial);
        await evaluate(() => document.querySelector('#tutHelpClose').click());
      }
      checks.push('Seis prácticas completadas por controles reales sin cambiar la partida, vidas ni ayudas');
      await evaluate(() => document.querySelector('.bar').click());
      await wait(() => document.querySelector('#modal').textContent.includes('Movimientos sin usar'));
      await photo('12-reglas-estrellas');
      await evaluate(() => document.querySelector('#modal [data-a="close"]').click());
      checks.push('Consulta de umbrales y resultado sin estrellas desde la barra');
    }
    await evaluate(() => __kiosco.PROC.replay(80));
    await evaluate(() => { while (document.querySelector('#tutNext') && !document.querySelector('#modal').classList.contains('off')) document.querySelector('#tutNext').click(); });
    await wait(() => __kiosco.G?.n === 80 && __kiosco.G.geo && !__kiosco.G.cuenta);
    await evaluate(() => document.querySelector('#btnRetry').click());
    await wait(() => __kiosco.G?.n === 80 && __kiosco.G.mode === 'av');
    await photo('06-nivel-80-360');
    await size(844, 390); await photo('07-nivel-80-horizontal'); checks.push('Nivel 80 y composición horizontal');
    await size(390, 844); await photo('08-nivel-80-390');

    await evaluate(() => { localStorage.setItem('kiosco-cuenta-prueba', 'free'); __kiosco.VIDAS.sync(); return __kiosco.PROC.replay(10); });
    await wait(() => __kiosco.G?.n === 10 && __kiosco.G.geo && !__kiosco.G.cuenta);
    const result = await evaluate(async () => {
      const api = __kiosco, moves = KE.solveP(api.compact(), 160);
      if (!moves) throw Error('No se encontró solución del nivel 10.');
      for (const [a, sa, b, sb] of moves) {
        while (api.G.lock.size) await new Promise(r => setTimeout(r, 20));
        api.doMove(a, sa, b, sb, 'tap');
        while (api.G.lock.size) await new Promise(r => setTimeout(r, 20));
      }
      while (!api.G.over) await new Promise(r => setTimeout(r, 20));
      return { won: api.G.won, n: api.VIDAS.n, finished: api.G.vidaTerminada };
    });
    assert.equal(result.won, true); assert.equal(result.finished, true);
    await wait(() => document.querySelector('#modal')?.textContent.includes('Terminaste los 10 niveles gratuitos de Aventura.'));
    await wait(() => document.querySelectorAll('#rStars .on').length === 3);
    await photo('09-victoria-nivel-10');
    await send('Page.reload'); await wait(() => !!window.__kiosco);
    assert.equal(await evaluate(() => __kiosco.VIDAS.n), result.n); checks.push('Nivel 10 resuelto, victoria gratuita y recarga sin cobrar vida');
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await evaluate(() => __kiosco.PROC.play(true));
    await wait(() => __kiosco.G?.cuenta);
    assert.equal(await evaluate(() => __kiosco.G.used), 0);
    await wait(() => !__kiosco.G.cuenta, 6000);
    await photo('10-apertura-animada'); checks.push('Cuenta animada termina y libera la partida');
    if (completePhase) {
      await evaluate(() => __kiosco.TUT.run(() => __kiosco.HOME.show(), true));
      await wait(() => __kiosco.G?.mode === 'tut' && __kiosco.G.geo && !__kiosco.G.cuenta);
      assert.equal(await evaluate(async () => {
        const api = __kiosco, solution = KE.solveP(api.compact(), 200);
        if (!solution) throw Error('Práctica básica sin solución');
        const key = cell => { cell.focus({ preventScroll: true }); cell.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); };
        for (const [a, sa, b, sb] of solution) {
          while (api.G.lock.size) await new Promise(r => setTimeout(r, 20));
          key(document.querySelector(`.board-cell[data-shelf="${a}"][data-slot="${sa}"]`));
          if (!api.G.sel) throw Error('No se seleccionó el producto por teclado');
          key(document.querySelector(`.board-cell[data-shelf="${b}"][data-slot="${sb}"]`));
          while (api.G.lock.size) await new Promise(r => setTimeout(r, 20));
        }
        return KE.solved(api.compact());
      }), true);
      await wait(() => !!document.querySelector('#tutNext'));
      await photo('13-tutorial-teclado-completo');
      await evaluate(() => __kiosco.TUT.close());
      checks.push('Práctica básica completa sólo con eventos de teclado en la página aislada');

      await evaluate(() => { __kiosco.ACCESS.set('beltSteps', true); localStorage.setItem('kiosco-cuenta-prueba', 'aso'); __kiosco.VIDAS.sync(); return __kiosco.PROC.replay(31); });
      await evaluate(() => { while (document.querySelector('#tutNext') && !document.querySelector('#modal').classList.contains('off')) document.querySelector('#tutNext').click(); });
      await wait(() => __kiosco.G?.n === 31 && __kiosco.G.geo && !__kiosco.G.cuenta);
      const beforeStep = await evaluate(() => ({ off: __kiosco.G.off, used: __kiosco.G.used, board: __kiosco.compact() }));
      await evaluate(() => document.querySelector('#btnBeltStep').click());
      assert.equal(await evaluate(off => __kiosco.G.off !== off, beforeStep.off), true);
      assert.deepEqual(await evaluate(() => ({ used: __kiosco.G.used, board: __kiosco.compact() })), { used: beforeStep.used, board: beforeStep.board });
      const held = await evaluate(() => __kiosco.G.off);
      await evaluate(() => new Promise(r => setTimeout(r, 350)));
      assert.equal(await evaluate(() => __kiosco.G.off), held);
      await photo('14-rotativa-por-pasos');
      await size(1024, 768); await photo('14a-rotativa-horizontal-alta');
      assert.equal(await evaluate(() => {
        const a = document.querySelector('#beltControls').getBoundingClientRect(), b = document.querySelector('#game>.tips').getBoundingClientRect();
        return (a.bottom <= b.top || b.bottom <= a.top) && b.bottom <= innerHeight && document.querySelector('.rule-copy').getBoundingClientRect().width >= 60;
      }), true);
      await size(844, 390); await photo('14b-rotativa-horizontal');
      assert.equal(await evaluate(() => {
        const a = document.querySelector('#btnBeltStep').getBoundingClientRect(), b = document.querySelector('#btnRetry').getBoundingClientRect();
        const tip = document.querySelector('#game>.tips').getBoundingClientRect();
        const debug = document.querySelector('#dbgTab')?.getBoundingClientRect();
        return a.top >= 0 && a.bottom <= innerHeight && a.width >= 44 && a.height >= 44 && tip.bottom <= innerHeight && (!debug || debug.bottom <= tip.top) && (a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
      }), true);
      await size(360, 640); await photo('14c-rotativa-360');
      assert.equal(await evaluate(() => {
        const a = document.querySelector('#btnBeltStep').getBoundingClientRect(), b = document.querySelector('#btnHint').getBoundingClientRect();
        return a.top >= 0 && a.bottom <= b.top && b.bottom <= innerHeight;
      }), true);
      const ax = await send('Accessibility.getFullAXTree');
      assert.equal(ax.nodes.some(n => n.role?.value === 'grid' && n.name?.value === 'Góndola de productos'), true);
      assert.equal(ax.nodes.some(n => n.role?.value === 'gridcell' && /Rotativa|Estante/.test(n.name?.value)), true);
      checks.push('Rotativa por pasos conserva reglas y costo; tablero figura en árbol accesible real');

      await size(640, 400);
      await evaluate(() => { document.querySelector('#btnCfg').click(); __kiosco.ACCESS.set('textLarge', true); });
      assert.equal(await evaluate(() => {
        const card = document.querySelector('#modal>.card'), close = card.querySelector('[data-a="close"]');
        close.scrollIntoView({ block: 'nearest' }); const r = close.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight && getComputedStyle(card).overflowY === 'auto';
      }), true);
      await photo('15-layout-ampliado-640');
      await evaluate(() => { __kiosco.ACCESS.set('textLarge', false); document.querySelector('#modal [data-a="close"]').click(); });
      await size(360, 640);
      checks.push('Lectura ampliada en viewport equivalente a escritorio 1280×800 al 200 %, controles alcanzables');

      await evaluate(() => {
        __kiosco.ACCESS.set('motion', 'normal');
        const shelves = [{ f: ['mate', 'mate', null], b: [], k: 0 }, { f: ['mate', null, null], b: [], k: 0 }, { f: ['alfajor', null, null], b: [], k: 0 }, { f: [null, null, null], b: [], k: 0 }];
        __kiosco.startLevel(2, true, { cols: 2, rows: 2, par: 0, moves: 1, goal: { t: 'mate', n: 1 }, shelves }, 'av');
      });
      await wait(() => !!document.querySelector('#skipOpening'));
      await evaluate(() => document.querySelector('#skipOpening').click());
      await wait(() => __kiosco.G.geo && !__kiosco.G.cuenta);
      await evaluate(() => __kiosco.doMove(1, 0, 0, 2, 'tap'));
      await wait(() => !!document.querySelector('#skipCelebration'));
      const wonLives = await evaluate(() => __kiosco.VIDAS.n);
      await evaluate(() => document.querySelector('#skipCelebration').click());
      await wait(() => !document.querySelector('#modal').classList.contains('off') && !!document.querySelector('#rStars'));
      assert.equal(await evaluate(() => __kiosco.G.won && __kiosco.G.g === 1 && __kiosco.G.used === 1 && __kiosco.G.sh.some(s => s.f.some(Boolean))), true);
      assert.equal(await evaluate(() => document.querySelectorAll('#rStars .on').length), 0);
      assert.equal(await evaluate(() => __kiosco.VIDAS.n), wonLives);
      assert.equal(await evaluate(() => document.querySelector('#modal').textContent.includes('Ganaste aunque queden productos')), true);
      await photo('16-pedido-ganado-sin-estrellas');
      checks.push('Omitir apertura/festejo mantiene Pedido ganado con sobrantes y cero estrellas sin perder vida');
      await evaluate(() => { document.querySelector('#modal').classList.add('off'); return __kiosco.DIA.play(); });
      await evaluate(() => { while (document.querySelector('#tutNext') && !document.querySelector('#modal').classList.contains('off')) document.querySelector('#tutNext').click(); });
      await wait(() => __kiosco.G?.mode === 'dia' && __kiosco.G.geo, 20000);
      if (await evaluate(() => !!document.querySelector('#skipOpening'))) await evaluate(() => document.querySelector('#skipOpening').click());
      await wait(() => !__kiosco.G.cuenta);
      const daily = await evaluate(() => ({ board: __kiosco.compact(), score: __kiosco.G.score, used: __kiosco.G.used, lives: __kiosco.VIDAS.n }));
      await evaluate(() => { document.querySelector('#btnCfg').click(); document.querySelector('#cfgRules').click(); });
      await wait(() => !!document.querySelector('#tutHelpTopic'));
      await evaluate(() => document.querySelector('#tutHelpClose').click());
      assert.deepEqual(await evaluate(() => ({ board: __kiosco.compact(), score: __kiosco.G.score, used: __kiosco.G.used, lives: __kiosco.VIDAS.n })), daily);
      assert.equal(await evaluate(() => document.querySelectorAll('.move-division').length === __kiosco.G.L.moves - 1 && document.querySelector('#btnRetry').hidden && document.querySelector('#hLvlBox').hidden), true);
      await photo('17-partida-del-dia');
      checks.push('Partida del día real: reglas y barra conservan tablero, puntos, movimientos y vidas');
    }
    }
    if (simplePhase) {
      const context={evaluate,wait,photo,size,send,checks,output:testOutput,url,requests};
      if (adventure && debugMap) {
        await require('./browser-debug-map.cjs').run(context);
      } else if (adventure && startOnly) {
        await require('./browser-start.cjs').run(context);
      } else if (adventure) {
        if (!process.argv.includes('--campaign-only')) await require('./browser-clock.cjs').run(context);
        if (!process.argv.includes('--smoke')) await require('./browser-final-campaign.cjs').run(context);
      } else if(feedback)await require('./browser-feedback.cjs').run(context);
      else if(comparePhase)await require('./browser-comparison.cjs').run(context);
      else if(artifactOnly) {
        await require('./browser-artifact.cjs').run(context);
        if (process.argv.includes('--offline-campaign')) {
          const first = requests.length;
          await send('Network.emulateNetworkConditions', { offline:true, latency:0, downloadThroughput:0, uploadThroughput:0 });
          await require('./browser-final-campaign.cjs').run(context);
          assert.equal(requests.slice(first).filter(url => /^https?:/.test(url)).length, 0);
          checks.push('HTML único sin conexión, sin solicitudes HTTP en los 80 niveles.');
        }
      }
      else if(entryOnly)await require('./browser-simple-extras.cjs').runMechanicEntry(context);
      else if(extrasOnly){
        if(!process.argv.includes('--results-only'))await require('./browser-simple-extras.cjs').run(context);
        await require('./browser-simple-results.cjs').run(context);
        if(!process.argv.includes('--results-only'))await require('./browser-native-input.cjs').run(context);
      }
      else {
        if(restorePhase){
          await require('./browser-original-tutorials.cjs').run(context);
          await require('./browser-board-geometry.cjs').run(context);
          await require('./browser-scrolling.cjs').run(context);
        }
        if(polishPhase || restorePhase)await require('./browser-marta-flow.cjs').run(context);
        await require('./browser-simplification.cjs').run(context);
        await require('./browser-native-input.cjs').run(context);
        await require('./browser-daily-resume.cjs').run(context);
        await require('./browser-real-tabs.cjs').run(context);
        if(!process.argv.includes('--smoke'))await require('./browser-final-campaign.cjs').run(context);
      }
    }
    if (finalPhase && !process.argv.includes('--smoke')) {
      const context={evaluate,wait,photo,size,send,checks,output,url,requests};
      if(artifactOnly)await require('./browser-artifact.cjs').run(context);
      else {
      if(!process.argv.includes('--campaign-only')) {
      await require('./browser-native-input.cjs').run(context);
      }
      await require('./browser-final-campaign.cjs').run(context);
      if(!process.argv.includes('--campaign-only')) {
      await require('./browser-fourth.cjs').run(context);
      await require('./browser-fifth.cjs').run(context);
      await require('./browser-daily-resume.cjs').run(context);
      await require('./browser-real-tabs.cjs').run(context);
      await require('./browser-delivery.cjs').run(context);
      }
      }
    }
    if (fifthPhase && !process.argv.includes('--smoke')) { await require('./browser-fifth.cjs').run({ evaluate, wait, photo, size, send, checks, output, url }); await require('./browser-delivery.cjs').run({ evaluate, wait, photo, size, send, checks, output, url, requests }); }
    if (thirdPhase) await require('./browser-campaign.cjs').run({ evaluate, wait, photo, size, send, checks, output });
    if (fourthPhase && !process.argv.includes('--smoke')) {
      await require('./browser-fourth.cjs').run({ evaluate, wait, photo, size, send, checks, output, url });
      await require('./browser-delivery.cjs').run({ evaluate, wait, photo, size, send, checks, output, url, requests });
    }
    assert.deepEqual(errors, []);
    const oldFailures=['error.json','error.png'].filter(name=>fs.existsSync(path.join(testOutput,name)));
    if(oldFailures.length){const folder=path.join(testOutput,'fallos-anteriores');fs.mkdirSync(folder,{recursive:true});for(const name of oldFailures)fs.renameSync(path.join(testOutput,name),path.join(folder,Date.now()+'-'+name));}
    if (standalone) {
      assert.deepEqual(requests.filter(u=>/^https?:/.test(u)),[]);
      checks.push('Archivo HTML autónomo verificado con la red deshabilitada.');
    }
    const tested = standalone || (artifactOnly ? path.resolve(process.argv.find(arg=>arg.startsWith('--artifact=')).slice(11)) : path.resolve(__dirname,'../index.html'));
    const report = { date: new Date().toISOString(), version:require('../package.json').version,
      sha256:require('node:crypto').createHash('sha256').update(preview || fs.readFileSync(tested)).digest('hex'),
      mode: 'Chrome headless, perfil temporal; sin entrada del escritorio', checks, errors, output:testOutput };
    fs.writeFileSync(path.join(testOutput, 'resultado.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } catch (error) {
    if (ws?.readyState === 1) {
      try {
        const state = await evaluate(() => ({ mode: window.__kiosco?.G?.mode, level: window.__kiosco?.G?.n, account: window.__kiosco?.P12.cuenta, modal: document.querySelector('#modal')?.textContent, images: [...document.images].filter(i => !i.complete || !i.naturalWidth).map(i => i.getAttribute('src')) }));
        fs.writeFileSync(path.join(testOutput, 'error.json'), JSON.stringify({ message: error.message, checks, state, errors }, null, 2));
        await photo('error');
      } catch {}
    }
    throw error;
  } finally {
    if (ws?.readyState === 1) { try { await send('Browser.close', {}, 2000); } catch {} ws.close(); }
    for (const task of pending.values()) clearTimeout(task.timer);
    server.close();
    if (child.exitCode === null) child.kill();
    const resolved = path.resolve(profile), tempRoot = path.resolve(os.tmpdir());
    if (path.dirname(resolved) === tempRoot && /^kiosco-browser-/.test(path.basename(resolved))) {
      for (let i = 0; i < 10; i++) { try { fs.rmSync(resolved, { recursive: true, force: true }); break; } catch { await pause(100); } }
    }
  }
}
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { run };
