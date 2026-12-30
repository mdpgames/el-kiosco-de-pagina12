'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.resolve(__dirname, '../src', name), 'utf8');
function section(text, from, to) {
  const a = text.indexOf(from), b = text.indexOf(to, a + from.length);
  assert.ok(a >= 0 && b > a, from);
  return text.slice(a, b);
}
const code = read('clock.js') + '\n' + section(read('setup.js'), 'function starLims(', '\nconst STAR =') +
  section(read('board.js'), 'function buildTimeBar()', '\nfunction showTapa(') +
  section(read('board.js'), 'function hud()', '\n// Deshacer y Pista:') +
  section(read('effects.js'), 'function starsFor()', '\nfunction resultCard(');
function harness(mode, level) {
  const bar = {
    children: [], est: false, attributes: {},
    classList: { toggle(_class, enabled) { bar.est = enabled; } },
    getAttribute(key) { return this.attributes[key]; },
    setAttribute(key, value) { this.attributes[key] = value; },
    querySelectorAll(selector) { return this.children.filter(item => selector !== '.mk' || item.kind === 'star'); },
    insertAdjacentHTML(_where, html) {
      const item = { html, kind: html.startsWith('<span class="mk') ? 'star' : 'divisions' };
      item.dataset = { s: html.match(/data-s="([\d.]+)"/)?.[1] };
      item.classList = { toggle(name, on) { if (name === 'off') item.off = on; } };
      item.remove = () => { this.children = this.children.filter(child => child !== item); };
      this.children.push(item);
    }
  };
  const nodes = new Map(), mock = { toggle() {} };
  const $ = selector => {
    if (selector === '.bar') return bar;
    if (!nodes.has(selector)) nodes.set(selector, { style: {}, parentNode: { classList: mock }, classList: mock });
    return nodes.get(selector);
  };
  const sounds = [], speech = [];
  const c = vm.createContext({ G: { mode, L: level, sh: [], score: 0, used: 0, elapsedMs: 0, total: 9 }, $,
    STAR_ORO: () => '<svg></svg>', insignia: k => '<svg data-medal="'+k+'"></svg>',
    popNum() {}, VIDAS: { pintar() {} }, SND: { play: name => sounds.push(name) }, ayudasHud() {}, orderHud() {},
    A11Y: {say: msg => speech.push(msg)}, A11Y_COPY: {quedanSegundos:s=>s+' segundos'} });
  vm.runInContext(code, c);
  const stars = () => bar.children.map(item => ({
    k:+item.dataset.s, percent:+item.html.match(/left:([\d.]+)%/)[1],
    number:item.html.match(/<b>(\d+)<\/b>/)?.[1], off:item.off === true
  }));
  const at = (elapsedMs,used=1) => {
    Object.assign(c.G, {elapsedMs,used}); c.clockHud();
    return parseFloat($('#hBar').style.width);
  };
  c.buildTimeBar();
  return { c, bar, $, stars, sounds, speech, at, build: () => c.buildTimeBar() };
}

test('cada nivel vuelve a dibujar los premios correctos sin acumular controles', () => {
  const h = harness('av', { seconds:100 });
  for (const mode of ['av', 'av', 'dia', 'test']) {
    h.c.G.mode = mode; h.build();
    assert.equal(h.bar.children.length, 3);
    assert.deepEqual(h.stars().map(s=>s.k),[1,2,3]);
    for (const item of h.bar.children) {
      assert.doesNotMatch(item.html, /move-division|button/);
      assert.match(item.html, mode === 'dia' ? /mk med/ : /mk num/);
    }
    if(mode==='dia') assert.deepEqual(h.bar.children.map(i=>i.html.match(/data-medal="(\w+)"/)[1]),['bronze','silver','gold']);
    else assert.deepEqual(h.stars().map(s=>s.number), ['1','2','3']);
  }
  assert.doesNotMatch(read('index.template.html'), /move-division|id="hMoves"|class="bar"[^>]*role="button"/);
});

test('antes de mover el reloj muestra minutos y segundos completos', () => {
  const h=harness('av',{seconds:135});
  assert.equal(h.at(0,0),100);
  assert.match(h.bar.attributes['aria-label'],/^Tiempo restante 2:15\./);
  h.at(15100,57);
  assert.equal(h.$('#hTime').textContent,'2:00');
  assert.match(h.bar.attributes['aria-label'],/2:00.*3 estrellas/);
  assert.doesNotMatch(h.bar.attributes['aria-label'],/primera jugada/);
});

test('una prórroga de 20 segundos aumenta la duración y conserva las metas originales', () => {
  const h = harness('av', {seconds:100});
  const goals = [65000,85000].map(ms=>h.at(ms));
  Object.assign(h.c.G.L,{baseSeconds:100,seconds:120});
  assert.equal(h.at(0),100);
  assert.equal(h.c.G.barSeconds,120);
  assert.deepEqual([65000,85000].map(ms=>h.at(ms)),goals);
  assert.equal(h.c.starsFor(),2);
  assert.ok(h.at(100000)>0);
  assert.equal(h.c.starsFor(),1);
  assert.equal(h.at(120000),0);
});

test('los 80 niveles aplican los mismos umbrales en la barra y en el resultado, incluso con segundos extra', () => {
  const C = require('../src/campaign.js');
  assert.equal(C.numbers.length,80);
  for (const n of C.numbers) {
    const L=C.get(n), h=harness('av',{...L, baseSeconds:L.seconds,seconds:L.seconds+15});
    const {s3,s2}=h.c.starLims(L.seconds,L);
    assert.equal(s3,L.rewardClock.s3);assert.equal(s2,L.rewardClock.s2);
    assert.ok(s3>0 && s3<s2 && s2<L.seconds);
    for (const [ms,stars] of [[0,3],[s3*1000,3],[s3*1000+1,2],[s2*1000,2],[s2*1000+1,1],[(L.seconds+14)*1000,1]]) {
      h.at(ms,n*10);
      assert.equal(h.c.starsFor(),stars);
      assert.equal(h.stars().filter(s=>!s.off).length,stars);
    }
  }
});

test('el tutorial muestra la práctica sin reloj ni estrellas', () => {
  const h = harness('av', {seconds:100});
  h.c.G.mode = 'tut'; h.c.G.L.seconds = 0; h.build(); h.c.hud();
  assert.equal(h.bar.children.length,0);
  assert.equal(h.bar.est,false);
  assert.equal(h.$('#hTime').textContent,'Sin reloj');
  assert.equal(h.bar.attributes['aria-label'],'9 de 9 productos vendidos.');
});

test('cada segundo activo consume una porción del relleno y las marcas se distinguen', () => {
  for (const seconds of [30,41,60,79,95,110,240,320,600]) {
    const h = harness('av', {seconds}), marks = h.stars();
    assert.ok(marks[1].percent-marks[0].percent>=19);
    assert.ok(marks[2].percent-marks[1].percent>=19);
    let last = h.at(0);
    assert.equal(last,100);
    for (let i=1;i<=seconds;i++) {
      const percent=h.at(i*1000);
      assert.ok(Number.isFinite(percent) && percent<last && percent>=0);
      last=percent;
    }
    assert.equal(last,0);
    assert.equal(h.sounds.length,1);
    assert.deepEqual(h.speech,['10 segundos']);
  }
});

for (const mode of ['av','dia']) {
  test(mode+' cambia el premio sólo al cruzar el umbral de tiempo', () => {
    const h=harness(mode,{seconds:100});
    const initial=h.stars();
    for (const [k,ms] of [[3,65000],[2,85000]]) {
      assert.ok(Math.abs(h.at(ms)-initial[k-1].percent)<.1);
      assert.equal(h.stars()[k-1].off,false);
      assert.ok(h.at(ms+1)<initial[k-1].percent);
      assert.equal(h.stars()[k-1].off,true);
      assert.deepEqual(h.stars().map(r=>r.number),initial.map(r=>r.number));
    }
    h.at(99999);
    assert.equal(h.$('#hTime').textContent,'0:01');
    assert.match(h.bar.attributes['aria-label'],mode==='av'?/1 estrella/:/bronce/);
    assert.equal(h.at(100000),0);
  });
}
