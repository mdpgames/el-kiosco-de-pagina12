/* Prueba voluntaria de Debug. No modifica la partida, el perfil ni el reloj. */
const REACTION_TEST = (() => {
  const PRACTICE = 2, TARGET = 10, MIN = 100, MAX = 1500;
  const delay = () => 2000 + Math.floor(Math.random() * 2501);
  const round = ms => Math.round(ms * 10) / 10;

  function series() {
    const trials = [], values = [];
    let practice = 0;
    function record(ms, input) {
      if (values.length === TARGET) return;
      const training = practice < PRACTICE;
      const value = ms === null ? null : round(Math.max(0, ms));
      const status = !input || value > MAX ? 'tardía' : value === null || value < MIN ? 'anticipada' : 'válida';
      const row = {
        practica: training, entrada: input, tiempoMs: value, estado: status,
        atipica: status === 'válida' && (value < 150 || value > 800)
      };
      trials.push(row);
      if (status === 'válida') {
        if (training) practice++;
        else values.push(value);
      }
      return row;
    }
    function report(automatic) {
      if (values.length !== TARGET) return null;
      const sorted = values.slice().sort((a, b) => a - b), mid = TARGET / 2;
      return {
        formato: 'kiosco-reaccion-v1', automatizacion: automatic,
        metodo: 'Señal visual aleatoria tras 2 a 4,5 s. Desde el cuadro que solicita la señal hasta presionar. Incluye demoras del navegador y del equipo. No interviene en el balance.',
        criterio: 'Se repiten anticipaciones, respuestas menores a 100 ms, mayores a 1500 ms y omisiones. Las válidas fuera de 150 a 800 ms se marcan y se incluyen. Los descartes incluyen las prácticas.',
        practicas: practice, mediciones: values.length,
        medianaMs: round((sorted[mid - 1] + sorted[mid]) / 2),
        promedioMs: round(values.reduce((a, b) => a + b, 0) / TARGET),
        anticipadas: trials.filter(t => t.estado === 'anticipada').length,
        tardias: trials.filter(t => t.estado === 'tardía').length,
        atipicas: trials.filter(t => !t.practica && t.atipica).length,
        intentos: trials
      };
    }
    return {
      record, report,
      get progress() {
        return practice < PRACTICE ? `Práctica ${practice + 1} de ${PRACTICE}` : `Medición ${values.length + 1} de ${TARGET}`;
      }
    };
  }

  function open() {
    const get = id => document.getElementById(id);
    if (!get('studyReaction') || get('reactionTest')) return false;
    const game = get('game'), playing = () => !game.classList.contains('off');
    if (playing()) {
      get('studyStatus').textContent = 'Para probar tu reacción, volvé al mapa o al inicio.';
      return false;
    }
    const automatic = !!navigator.webdriver || new URLSearchParams(location.search).has('bot');
    const dialog = document.createElement('dialog');
    dialog.id = 'reactionTest';
    dialog.setAttribute('aria-labelledby', 'reactionTitle');
    dialog.innerHTML = `
      <style>
        #reactionTest{width:min(420px,calc(100vw - 24px));max-height:94vh;margin:auto;padding:16px;
          background:var(--cream);color:var(--ink);border:3px solid var(--wood-dd);border-radius:12px;
          font:16px/1.35 var(--cond);text-align:center;overflow:auto;overscroll-behavior:contain}
        #reactionTest::backdrop{background:rgba(8,20,28,.8)}
        #reactionTitle{font:400 21px/1.2 var(--slab);margin:0;color:var(--red-d)}
        #reactionTest p{margin:10px 0}
        #reactionTest button{margin:4px;touch-action:manipulation}
        #reactionTest button:focus-visible{outline:3px solid #96201d;outline-offset:2px}
        #reactionTest #reactionPad{margin:6px 0;width:100%;height:clamp(110px,30vh,200px);
          font:400 30px var(--slab);border-radius:10px;border:2px solid #192840;cursor:pointer;
          background:#243555;color:white}
        #reactionTest #reactionPad[data-state="go"]{background:#85ff9a;color:#112c17;font-size:46px}
        #reactionStatus,#reactionResult{font-size:19px;font-variant-numeric:tabular-nums}
        #reactionTest small{display:block;font-size:14px;margin-top:10px}
      </style>
      <h2 id="reactionTitle">Reacción visual</h2>
      <p id="reactionIntro">Cuando el recuadro cambie a verde y diga <b>¡YA!</b>, tocá el recuadro o presioná la barra espaciadora. Usá siempre el mismo método. Son 2 prácticas y 10 mediciones.</p>
      <div role="status" aria-live="polite">
        <p id="reactionStatus"></p>
        <p id="reactionResult" hidden></p>
      </div>
      <button id="reactionPad" hidden></button>
      <button id="reactionStart" class="tag red" autofocus>Empezar</button>
      <button id="reactionExport" class="tag" hidden>Exportar JSON</button>
      <button id="reactionClose" class="tag">Cerrar</button>
      <small>Incluye demoras del navegador y del equipo. No modifica la dificultad. Los datos quedan en memoria hasta repetir o cerrar. No se envían.</small>
      ${automatic ? '<small>Prueba automatizada. No representa tiempos humanos.</small>' : ''}`;
    document.body.appendChild(dialog);
    const start = get('reactionStart'), pad = get('reactionPad'), status = get('reactionStatus');
    const result = get('reactionResult'), download = get('reactionExport'), intro = get('reactionIntro');
    let run = null, report = null, onset = null, timer = 0, frame = 0;
    function cancel() {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      onset = null;
    }
    function stop(text) {
      cancel();
      run = null;
      status.textContent = text;
      pad.hidden = true;
      intro.hidden = !!report;
      start.textContent = 'Repetir';
      start.hidden = false;
      start.focus({preventScroll:true});
    }
    function abort() {
      if (run) stop('Se interrumpió la prueba. Volvé a empezar sin cambiar de ventana.');
    }
    function visible() {
      if (document.hidden || !document.hasFocus() || playing()) abort();
      return !!run;
    }
    function wait(feedback) {
      status.textContent = run.progress + (feedback ? ' · ' + feedback : '');
      pad.dataset.state = 'wait';
      pad.textContent = 'Esperá';
      timer = setTimeout(() => {
        frame = requestAnimationFrame(() => {
          if (!visible()) return;
          pad.dataset.state = 'go';
          pad.textContent = '¡YA!';
          onset = performance.now();
          timer = setTimeout(() => respond(null, null), MAX + 1);
        });
      }, delay());
    }
    function respond(event, input) {
      if (!visible()) return;
      // timeStamp normalmente comparte el origen de performance.now().
      const now = performance.now();
      const t = event?.timeStamp > 0 && event.timeStamp <= now ? event.timeStamp : now;
      const row = run.record(onset === null || !event ? null : t - onset, input);
      cancel();
      report = run.report(automatic);
      if (!report) {
        const message = row.estado === 'anticipada' ? 'Te adelantaste. Repetí.' :
          row.estado === 'tardía' ? 'Muy tarde. Repetí.' : row.tiempoMs + ' ms' + (row.atipica ? ' (atípica)' : '');
        wait(message);
        return;
      }
      stop('10 mediciones válidas');
      result.innerHTML = `<b>Mediana ${report.medianaMs} ms</b><br>Promedio ${report.promedioMs} ms
        <small>${report.atipicas} atípicas incluidas. Se repitieron ${report.anticipadas} anticipadas y ${report.tardias} tardías, contando las prácticas.</small>`;
      result.hidden = download.hidden = false;
    }
    start.onclick = () => {
      if (playing() || document.hidden || !document.hasFocus()) return;
      run = series();
      report = null;
      intro.hidden = start.hidden = result.hidden = download.hidden = true;
      pad.hidden = false;
      wait('');
      pad.focus({preventScroll:true});
    };
    pad.onpointerdown = event => {
      if (event.isTrusted && event.isPrimary && event.button === 0) respond(event, event.pointerType);
    };
    pad.onkeydown = event => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      if (event.isTrusted && !event.repeat) respond(event, 'teclado');
    };
    dialog.onkeydown = event => event.stopPropagation();
    download.onclick = () => {
      if (!report) return;
      const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], {type:'application/json'}));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'kiosco-reaccion.json';
      dialog.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    window.addEventListener('blur', abort);
    window.addEventListener('pagehide', abort);
    document.addEventListener('visibilitychange', visible);
    get('reactionClose').onclick = () => dialog.close();
    dialog.onclose = () => {
      cancel();
      run = report = null;
      window.removeEventListener('blur', abort);
      window.removeEventListener('pagehide', abort);
      document.removeEventListener('visibilitychange', visible);
      dialog.remove();
    };
    dialog.showModal();
    return true;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { series, delay, open };
  return { open };
})();
