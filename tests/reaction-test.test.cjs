'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../src/reaction-test.js'), 'utf8');
const { series } = require('../src/reaction-test.js');

test('dos prácticas y diez mediciones válidas, sin adelantar la serie por descartes', () => {
  const run = series();
  assert.equal(run.progress, 'Práctica 1 de 2');
  assert.equal(run.record(null, 'mouse').estado, 'anticipada');
  assert.equal(run.record(99, 'touch').estado, 'anticipada');
  assert.equal(run.record(1501, 'teclado').estado, 'tardía');
  assert.equal(run.record(null, null).estado, 'tardía');
  assert.equal(run.progress, 'Práctica 1 de 2');
  run.record(100, 'mouse');
  run.record(1500, 'mouse');
  assert.equal(run.progress, 'Medición 1 de 10');
  run.record(30, 'mouse');
  run.record(null, null);
  const times = [100, 800, 801, 150, 149, 210, 250, 300, 400, 1500];
  for (const ms of times) {
    assert.equal(run.report(false), null);
    run.record(ms, 'touch');
  }
  const report = run.report(false);
  assert.equal(report.automatizacion, false);
  assert.equal(report.medianaMs, 275);
  assert.equal(report.promedioMs, 466);
  assert.equal(report.anticipadas, 3);
  assert.equal(report.tardias, 3);
  assert.equal(report.atipicas, 4);
  assert.equal(report.intentos.length, 18);
  assert.deepEqual(report.intentos.slice(-10).map(t => t.tiempoMs), times);
  assert.equal(run.record(250, 'mouse'), undefined);
});

// Las señales y los gestos se disparan por separado para detectar anticipaciones
// entre el vencimiento del temporizador y el cuadro de la señal.
function harness() {
  const events = {}, nodes = {}, timers = new Map();
  const window = {
    addEventListener(name, fn) { events[name] = fn; },
    removeEventListener(name, fn) { if (events[name] === fn) delete events[name]; }
  };
  let seq = 0, now = 100, playing = false, data;
  const schedule = (fn, ms) => { timers.set(++seq, { fn, ms }); return seq; };
  const element = () => ({
    dataset: {}, focus() {}, showModal() {}, setAttribute() {}, click() {}, remove() { delete nodes[this.id]; },
    close() { this.onclose(); }, appendChild(el) { nodes[el.id] = el; }
  });
  const document = {
    ...window, hasFocus: () => true, body: element(),
    getElementById: id => nodes[id], createElement: element
  };
  nodes.game = { classList: { contains: () => !playing } };
  nodes.studyReaction = nodes.studyStatus = {};
  for (const key of ['Pad','Status','Close','Start','Export','Result','Intro']) nodes['reaction' + key] = element();
  const api = vm.runInNewContext(source + '\nREACTION_TEST', {
    window, document, URLSearchParams, navigator: { webdriver: true }, location: { search: '' },
    setTimeout: schedule, requestAnimationFrame: fn => schedule(fn, 16),
    clearTimeout: id => timers.delete(id), cancelAnimationFrame: id => timers.delete(id),
    performance: { now: () => now }, Blob,
    URL: { createObjectURL(blob) { data = blob; }, revokeObjectURL() {} }
  });
  const pad = nodes.reactionPad;
  function step() {
    assert.equal(timers.size, 1);
    const [id, task] = [...timers][0];
    timers.delete(id);
    now += task.ms;
    task.fn();
    return task.ms;
  }
  return {
    ...api, nodes, timers, events, step, pad, document,
    playing: value => { playing = value; },
    touch: (ms = 230, isTrusted = true) => {
      now += ms;
      pad.onpointerdown({ isTrusted, isPrimary: true, pointerType: 'touch', button: 0, timeStamp: now });
    },
    data: () => data
  };
}

test('solo desde fuera de la partida, sin temporizadores hasta que se acepta', () => {
  const h = harness();
  h.playing(true);
  assert.equal(h.open(), false);
  h.playing(false);
  assert.equal(h.open(), true);
  assert.equal(h.open(), false);
  assert.equal(h.timers.size, 0);
  h.nodes.reactionStart.onclick();
  h.step();
  h.touch(5);
  assert.match(h.nodes.reactionStatus.textContent, /adelantaste/);
  assert.equal(h.pad.dataset.state, 'wait');
  h.step(); h.step();
  assert.equal(h.pad.dataset.state, 'go');
  h.touch(300, false);
  h.pad.onkeydown({ key: ' ', preventDefault() {}, repeat: true, isTrusted: true });
  assert.equal(h.pad.dataset.state, 'go');
  h.step();
  assert.match(h.nodes.reactionStatus.textContent, /Muy tarde/);
  h.nodes.reactionClose.onclick();
  assert.equal(h.timers.size, 0);
  assert.deepEqual(h.events, {});
});

test('perder el foco o quedar oculta la pestaña cancela la serie completa', () => {
  const h = harness();
  h.open();
  for (const name of ['blur', 'pagehide', 'visibilitychange']) {
    h.nodes.reactionStart.onclick();
    assert.match(h.nodes.reactionStatus.textContent, /Práctica 1/);
    h.step(); h.step(); h.touch();
    assert.match(h.nodes.reactionStatus.textContent, /Práctica 2/);
    h.step();
    h.document.hidden = name === 'visibilitychange';
    h.events[name]();
    assert.equal(h.timers.size, 0);
    assert.match(h.nodes.reactionStatus.textContent, /interrumpió/);
    assert.equal(h.nodes.reactionExport.hidden, true);
    h.document.hidden = false;
  }
});

test('se mide desde la señal y solo se exporta a pedido, con marca de automatización', async () => {
  const h = harness();
  h.open();
  h.nodes.reactionStart.onclick();
  for (let i = 0; i < 12; i++) {
    const delay = h.step();
    assert.ok(delay >= 2000 && delay <= 4500);
    h.step();
    assert.equal(h.pad.dataset.state, 'go');
    h.touch(275);
  }
  assert.equal(h.timers.size, 0);
  assert.equal(h.nodes.reactionExport.hidden, false);
  assert.equal(h.data(), undefined);
  h.nodes.reactionExport.onclick();
  const report = JSON.parse(await h.data().text());
  assert.equal(report.automatizacion, true);
  assert.equal(report.medianaMs, 275);
  assert.equal(report.promedioMs, 275);
  assert.equal(report.mediciones, 10);
  assert.ok(report.intentos.every(t => t.entrada === 'touch'));
});
