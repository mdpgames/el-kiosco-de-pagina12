/* La cancelación afecta únicamente la presentación de este intento. No cambia reglas ni preferencias. */
const PRESENTATION = (() => {
  const skipped = new WeakSet(), waits = new Set();
  const isSkipped = game => !!game && skipped.has(game);
  function skip(game) {
    if (!game || G !== game) return false;
    const changed = !isSkipped(game); skipped.add(game);
    for (const pending of [...waits]) if (pending.game === game) pending.finish(false);
    return changed;
  }
  function pause(ms, game) {
    if (!game || G !== game || isSkipped(game) || MOTION.reduced()) return Promise.resolve(false);
    return new Promise(resolve => {
      const pending = { game, timer: 0, finish(value) {
        if (!waits.delete(pending)) return;
        clearTimeout(pending.timer); resolve(value);
      } };
      waits.add(pending);
      pending.timer = setTimeout(() => pending.finish(G === game && !isSkipped(game) && !MOTION.reduced()), ms);
    });
  }
  MOTION.subscribe(reduced => { if (reduced) for (const pending of [...waits]) pending.finish(false); });
  return { skip, skipped: isSkipped, wait: pause };
})();

const fxCount = n => ACCESS.get('lightEffects') ? Math.max(2, Math.ceil(n * .4)) : n;
/* ---------- VFX / juice ----------
   Reglas (documentos/INVESTIGACION.md, 10/12): cada acción responde al instante; la respuesta crece con la jugada (combo);
   un efecto grande por vez; todo dura menos de 1 s en la partida y nada frena el juego; 8 a 30 partículas; el movimiento
   se apaga con "reducir movimiento"; no se agrega ningún texto. */
const FX = (() => {
  const rm = () => document.hidden || MOTION.reduced() || PRESENTATION.skipped(G), animations = new Set();
  function animate(el, frames, options, complete = () => {}) {
    if (rm()) { complete(); return; }
    let done = false;
    const animation = el.animate(frames, options);
    const finish = () => { if (done) return; done = true; animations.delete(stop); complete(); };
    const stop = () => { animation.onfinish = null; animation.oncancel = null; animation.cancel(); finish(); };
    stop.game = G;
    animation.onfinish = finish; animation.oncancel = finish; animations.add(stop);
  }
  MOTION.subscribe(reduced => { if (reduced) for (const stop of [...animations]) stop(); });
  const GOLD = ['#ffd75a', '#f2b632', '#fff3b0'], MIX = ['#c2272d', '#74b9e6', '#f2b632', '#ffffff', '#2f8a87'];
  let live = 0;
  const lay = () => ARTE.fxLayer();
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pt = el => { cintaAlDia(); const a = $('#app').getBoundingClientRect(), r = el.getBoundingClientRect(); return { x: (r.left - a.left + r.width / 2) / Z, y: (r.top - a.top + r.height / 2) / Z, w: r.width / Z, h: r.height / Z }; };
  const shelfPt = i => G && G.shelfEls && G.shelfEls[i] ? pt(G.shelfEls[i]) : null;
  const add = (cls, css, kf, opt) => {
    if (live >= 140) return null;
    const d = document.createElement('div'); d.className = cls; Object.assign(d.style, css); lay().appendChild(d); live++;
    animate(d, kf, Object.assign({ fill: 'forwards' }, opt), () => { d.remove(); live--; });
    return d;
  };
  const vib = p => { try { if (ACCESS.vibration && !document.hidden && navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
  // aro que se abre y se apaga
  const ring = (p, size, color) => rm() || add('fxring', { left: p.x - size / 2 + 'px', top: p.y - size / 2 + 'px', width: size + 'px', height: size + 'px', borderColor: color || '' },
    [{ transform: 'scale(.3)', opacity: .95 }, { transform: 'scale(1.25)', opacity: 0 }], { duration: 460, easing: 'ease-out' });
  // papelitos que salen de un punto y caen
  const confetti = (p, n, o = {}) => {
    if (rm()) return;
    const cols = o.cols || MIX, v = o.v || 60, up = o.up == null ? 40 : o.up;
    for (let k = 0; k < fxCount(n); k++) {
      const a = rnd(0, 6.283), s = rnd(.4, 1) * v, dx = Math.cos(a) * s, dy = Math.sin(a) * s - up, w = rnd(7, 12);
      add('fxp', { left: p.x + 'px', top: p.y + 'px', width: w + 'px', height: w * rnd(.6, 1.1) + 'px', background: cols[k % cols.length] },
        [{ transform: 'translate(-50%,-50%) rotate(0)', opacity: 1 },
         { transform: `translate(calc(-50% + ${dx * .7}px),calc(-50% + ${dy * .7}px)) rotate(${rnd(90, 260)}deg)`, opacity: 1, offset: .45 },
         { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy + rnd(30, 60)}px)) rotate(${rnd(200, 520)}deg)`, opacity: 0 }],
        { duration: rnd(600, 950), easing: 'cubic-bezier(.2,.7,.4,1)' });
    }
  };
  const flash = (color, a) => rm() || add('fxflash', { background: color }, [{ opacity: 0 }, { opacity: a }, { opacity: 0 }], { duration: 380, easing: 'ease-out' });
  const shake = (el, px) => { if (rm() || !el) return; animate(el, [{ translate: '0 0' }, { translate: `${-px}px 0` }, { translate: `${px}px ${px / 2}px` }, { translate: `${-px / 2}px 0` }, { translate: '0 0' }], { duration: 260, easing: 'ease-out' }); };
  let combo = 0, tCombo = 0;
  // El mismo contador se reutiliza entre partidas y puede recibir dos ventas seguidas.
  const marks = new WeakMap();
  function mark(el, cls, ms) {
    clearTimeout(marks.get(el));
    el.classList.add(cls);
    marks.set(el, setTimeout(() => { el.classList.remove(cls); marks.delete(el); }, ms));
  }
  return {
    skip(game = G) {
      if (G !== game) return false;
      let changed = false;
      for (const stop of [...animations]) if (stop.game === game) { changed = true; stop(); }
      return changed;
    },
    // La racha es visual. Nunca se comparte entre partidas ni suma puntos.
    sale(i, sinPapelitos) {
      const now=performance.now();
      combo=now-tCombo<3000?Math.min(combo+1,5):1;
      tCombo=now;
      vib(combo>=3?18:10);
      if(rm())return null;
      const p=shelfPt(i);
      if(!p)return null;
      if(!sinPapelitos) {
        ring(p,p.w*.82);
        confetti(p,8,{v:50,cols:MIX});
        return {racha:combo,p};
      }
      const ligero=ACCESS.get('lightEffects'), u=Math.min(p.w,p.h);
      const n=ligero?2:2+Math.min(4,combo)*2;
      for(let j=0;j<n;j++){
        const a=2*Math.PI*j/n, lado=Math.cos(a);
        const x=p.x+p.w*lado*.23, y=p.y+p.h*(.12+.11*Math.sin(a));
        const d=u*(j%2 ? .092:.122), dx=p.w*lado*.18, dy=p.h*.103*Math.sin(a);
        const f=[0,.26,.56,1].map(t=>({
          transform:`translate(${dx*(2*t-t*t)}px,${dy*(2*t-t*t)}px) rotate(${(j%2 ? 1:-1)*95*t}deg) scale(${Math.sin(t*Math.PI)**.65})`,
          opacity:t===1?0:1,offset:t
        }));
        add('centella',{left:x-d/2+'px',top:y-d/2+'px',width:d+'px',height:d+'px'},f,{duration:380+45*(j%3),easing:'ease-out'});
      }
      window.__g3d?.acento?.(G,i,combo);
      return {racha:combo,p};
    },
    estela(a,dx,dy,alto,racha){
      if(rm()||ACCESS.get('lightEffects'))return;
      const n=3+racha;
      // El mismo arco que recorre el producto, con un pequeño retardo.
      for(let i=0;i<n;i++){
        const t=(i+1)/(n+1), q=t*t*(3-2*t), e=q*q*(3-2*q);
        const d=Math.min(18,a.w*.19)*(i%2 ? .65:1);
        const x=a.x+dx*e, y=a.y+dy*e-Math.sin(Math.PI*q)*alto;
        add('centella',{left:x-d/2+'px',top:y-d/2+'px',width:d+'px',height:d+'px'},
          [{transform:'scale(.1)',opacity:0},{transform:'scale(1) rotate(20deg)',opacity:1,offset:.28},
           {transform:'translateY(-6px) scale(.1) rotate(80deg)',opacity:0}],
          {duration:238,delay:480*t+55,easing:'ease-out',fill:'both'});
      }
    },
    layer(i, delay) {
      const game = G, shelf = G.sh[i], row = shelf.f, ids = row.slice();
      const show = () => {
        if (G !== game || G.over || document.hidden || G.sh[i] !== shelf || shelf.f !== row ||
            row.some((it, k) => it !== ids[k]) || shelf.k > G.m || (shelf.belt && !cartVisible(i))) return;
        SND.play('capa-avanza');
      };
      if (delay) setTimeout(show, delay); else show();
    },
    // caja que se abre
    box(el) { if (!rm()) confetti(pt(el), 4, { cols: ['#d9a35f', '#b9803e', '#f6e7c4', '#ffd75a'], v: 26, up: 16 }); },
    // Sin borde en todos los estantes con lugar (feedback 14/12: ensuciaba la góndola al jugar y se mezclaba con
    // el fondo crema). Queda solo el borde del estante que está debajo del producto (.target).
    cands() {
      if (!G) return;
      G.shelfEls.forEach(d => d.classList.remove('cand'));
    },
    // el producto aterriza: se aplasta un poco y levanta un polvito
    land(id) {
      const el = els.get(id); if (!el || rm()) return;
      const img = el.querySelector('img'); if (!img) return;
      animate(img, [{ transform: 'scale(1,1)' }, { transform: 'scale(1.14,.86)', offset: .4 }, { transform: 'scale(.96,1.06)', offset: .7 }, { transform: 'scale(1,1)' }], { duration: 300, delay: 160, easing: 'ease-out' });
    },
    // movimiento que no se puede hacer: el producto se sacude
    nope(id) { const el = els.get(id); if (el) shake(el, 4); SND.play('movimiento-invalido'); },
    // deshacer: cada producto viaja de donde estaba a donde vuelve; lo que reaparece entra con un fundido
    undoBefore() {
      FX.resetCombo();
      document.querySelectorAll('#board .new-layer').forEach(el => el.classList.remove('new-layer'));
      cintaAlDia(); const m = new Map(); els.forEach((el, id) => m.set(id, el.getBoundingClientRect())); return m;
    },
    undoAfter(before) {
      if (rm()) return;
      cintaAlDia();
      els.forEach((el, id) => {
        const o = before.get(id), n = el.getBoundingClientRect();
        if (!o) return animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
        const dx = (o.left - n.left) / Z, dy = (o.top - n.top) / Z;
        if (Math.abs(dx) + Math.abs(dy) < 2) return;
        animate(el, [{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 320, easing: 'cubic-bezier(.3,1.2,.5,1)' });
        ring(pt(el), 40);
      });
    },
    // empieza el nivel: los productos entran de a poco, de arriba para abajo
    enter() {
      if (rm()) return;
      els.forEach(el => {
        const d = (el.shelf || 0) * 35 + (el.slot || 0) * 15 + (el.layer || 0) * 40;
        animate(el, [{ opacity: 0, translate: '0 -16px' }, { opacity: 1, translate: '0 0' }], { duration: 320, delay: d, easing: 'cubic-bezier(.3,1.3,.5,1)', fill: 'backwards' });
      });
    },
    // Papel plegado a los costados. El panel conserva el contraste desde el primer cuadro.
    win() {
      if (PRESENTATION.skipped(G)) return;
      SND.play('nivel-ganado');
      vib([20, 40, 30]);
      if (rm()) return;
      const marco=pt($('#app')), W=marco.w, H=marco.h;
      const paleta=['#ebb23c','#c93c28','#45978b','#ffdf87','#f4edd4','#7db1b8'];
      const u=Math.max(6,Math.min(16,W*.023,H*.022));
      const total=fxCount(22);
      for(let i=0;i<total;i++){
        const lado=i%2 ? 1 : -1;
        const x=W/2+lado*W*(W>1.4*H ? .205 : .404);
        const dx=lado*W*(W>1.4*H ? rnd(.06,.266) : rnd(.027,.11));
        const y=H*rnd(.25,.46), h=H*rnd(.05,.23);
        const giro=rnd(140,440)*lado, fase=rnd(-2,2), w=rnd(.68,1.14)*u;
        const f=[];
        for(let j=0;j<=12;j++){
          const t=j/12, v=1-(1-t)**2;
          const a=dx*v+w*Math.sin(t*9+fase), b=H*.74*t*t-4*h*t*(1-t);
          f.push({transform:`translate(${a}px,${b}px) rotate(${giro*t}deg) rotateX(${40+530*t}deg)`,
            opacity:Math.min(1,t*9,(1-t)*5)});
        }
        add(i%5===0?'centella':'papel-fiesta',
          {left:x+'px',top:y+'px',width:w+'px',height:w*(i%5===0?1:i%3===0?2.05:.74)+'px',
           backgroundColor:paleta[i%paleta.length]},f,{duration:rnd(780,970),delay:rnd(0,104),easing:'linear'});
      }
      window.__g3d?.acento?.(G,-1,3);
    },
    // El reflejo sigue al SVG aunque la tarjeta esté bajando o cambie de escala.
    star(el, n, total) {
      if (!el || PRESENTATION.skipped(G)) return;
      SND.play('estrella-' + Math.min(3, n + 1));
      if(rm()) return;
      const ligero=ACCESS.get('lightEffects');
      [...el.parentElement.children].slice(0,total).forEach((estrella,i)=>{
        const sombra='drop-shadow(0 1.5px .85px #51281147)';
        animate(estrella,[
          {transform:'scale(.86)',filter:sombra},
          {transform:ligero?'scale(1.03)':'scale(1.13) rotate(-6deg)',offset:.37,filter:sombra+' brightness(1.25)'},
          {transform:'scale(.98) rotate(2deg)',offset:.68,filter:sombra},
          {transform:'scale(1)',filter:sombra}
        ],{duration:410,delay:110+i*124,easing:ligero?'ease-out':'steps(7,end)',fill:'backwards'});
      });
    },
    // medalla de la Partida del día: rayos; la plata suma papelitos y el oro más
    medal(el, m) {
      if (PRESENTATION.skipped(G)) return;
      if (!el) return; SND.play(m === 'gold' ? 'estrella-3' : m === 'silver' ? 'estrella-2' : 'estrella-1'); const p = pt(el.querySelector('.insignia') || el);
      if (!rm()) add('fxrays', { left: p.x - 60 + 'px', top: p.y - 60 + 'px', width: '120px', height: '120px' },
        [{ transform: 'scale(.3) rotate(0)', opacity: 1 }, { transform: 'scale(1.6) rotate(40deg)', opacity: 0 }], { duration: 800, easing: 'ease-out' });
      if (m === 'silver') confetti(p, 12, { v: 70 });
      if (m === 'gold') { confetti(p, 18, { v: 90, cols: GOLD.concat(MIX) }); const c = $('#modal .card'); if (c) { const q = pt(c); confetti({ x: q.x - q.w / 2, y: q.y - q.h / 2 + 20 }, 6, { v: 60, up: 60 }); confetti({ x: q.x + q.w / 2, y: q.y - q.h / 2 + 20 }, 6, { v: 60, up: 60 }); } }
    },
    // perder: golpe leve en la góndola y un velo rojo; si no hay lugar, los estantes llenos se marcan en rojo punteado
    lose(why) {
      if (PRESENTATION.skipped(G)) return 0;
      if (why === 'stuck') { SND.play('gondola-trabada'); SND.play('nivel-perdido', { delay: .12 }); } else SND.play('nivel-perdido');
      vib([40, 50, 40]);
      if (rm()) return 0;
      shake($('#board'), 5); flash('rgba(194,39,45,.5)', .28);
      if (why === 'stuck') {
        const full = G.shelfEls.filter((d, i) => G.sh[i].k <= G.m && !G.sh[i].f.includes(null));
        full.forEach(d => d.classList.add('nolugar')); setTimeout(() => full.forEach(d => d.classList.remove('nolugar')), 300);
        return 80;
      }
      return 80;
    },
    resetCombo() {
      combo = tCombo = 0;
      window.__g3d?.acento?.(null);
      // Frenar también el vuelo que pertenece a ARTE. Al deshacer,
      // el inventario ya se restauró y la caja no debe volver a rebotar.
      document.querySelectorAll('#fx .motiva,#fx .pp').forEach(el=>{
        for(const anim of el.getAnimations())anim.cancel();
        el.remove();
      });
      if(G) FX.skip(G);
    }
  };
})();
/* ---------- Arte de taise.art (Drive: Kiosko/demo-completa, 11/12/2026), pasado al juego el 14/12 ----------
   Solo en Aventura y en la Partida del día (no en Cómo jugar ni en la lista de prueba). Con "reducir movimiento"
   no hay persiana, cuenta, frases ni partículas; la caja junta los productos sin volar.
   - CIERRE: la persiana del kiosco. Al empezar cuenta 3, 2, 1 y se abre. Al terminar baja
     con el cartel ("¡Vendido!" o "Cerrado") antes de la tarjeta del final.
   - CAJA: caja de cartón que junta el producto del medio de cada venta. Al ganar salta al medio de la persiana.
   - ARTE.venta: frase ("¡Bárbaro!") y partículas según el producto, que vuelan a Puntos (en Aventura, a la caja). */
const ARTE = (() => {
  const rm = () => document.hidden || MOTION.reduced() || PRESENTATION.skipped(G), cleanups = new Map();
  MOTION.subscribe(reduced => { if (reduced) for (const cleanup of [...cleanups.keys()]) cleanup(); });
  const onReduce = (cleanup, game = G) => { cleanups.set(cleanup, game); return () => cleanups.delete(cleanup); };
  function skip(game = G) {
    if (!game || G !== game) return false;
    if (!game.over) return CIERRE.skip(game); // abrir antes no omite los efectos de las ventas posteriores
    const changed = PRESENTATION.skip(game);
    CIERRE.skip(game);
    for (const [cleanup, owner] of [...cleanups]) if (owner === game) cleanup();
    FX.skip(game);
    return changed;
  }
  function animate(el, frames, options, complete = () => {}) {
    const owner = G;
    let done = false, animation = null, unsubscribe = () => {};
    const finish = cancelled => { if (done) return; done = true; unsubscribe(); complete(cancelled); };
    const stop = () => {
      if (animation) { animation.onfinish = null; animation.oncancel = null; animation.cancel(); }
      finish(true);
    };
    if (rm()) { finish(true); return { cancel: stop }; }
    animation = el.animate(frames, options);
    animation.onfinish = () => finish(G !== owner); animation.oncancel = () => finish(true);
    unsubscribe = onReduce(stop, owner); return animation;
  }
  const on = () => !!G && (G.mode === 'av' || G.mode === 'dia');
  const rnd = (a, b) => a + Math.random() * (b - a);
  const fxLayer = () => { let l = document.getElementById('fx'); if (!l) { l = document.createElement('div'); l.id = 'fx'; $('#app').appendChild(l); } return l; };
  // centro y medida de un elemento en px de #app o de #game (las cuentas de toda la pantalla se dividen por el zoom Z)
  const rel = (el, base) => { const a = base.getBoundingClientRect(), r = el.getBoundingClientRect(); return { x: (r.left - a.left + r.width / 2) / Z, y: (r.top - a.top + r.height / 2) / Z, w: r.width / Z, h: r.height / Z }; };
  return { on, rm, rnd, fxLayer, rel, onReduce, animate, skip,
    skipped: (game = G) => PRESENTATION.skipped(game), wait: (ms, game = G) => PRESENTATION.wait(ms, game) };
})();

const CIERRE = (() => {
  const STEP = 800, RISE = 520, DROP = 1000, IMPACT = .68;
  let opening = null, closing = null;
  const ready = new WeakSet();
  function notifyReady(game) {
    if (G !== game || game.over || ready.has(game)) return;
    ready.add(game); ARTE.listo && ARTE.listo();
  }
  // Al terminar la cuenta, la rotativa arranca sola: no espera a que el jugador toque nada.
  const rollBelt = () => { if (typeof BELT !== 'undefined') BELT?.sync(); };
  function finishOpening(state, announce = false) {
    if (!state || state.done) return;
    state.done = true; state.unsubscribe();
    state.timers.forEach(clearTimeout); state.timers.clear();
    state.c.querySelectorAll('*').forEach(el => el.getAnimations().forEach(a => a.cancel()));
    state.c.getAnimations().forEach(a => a.cancel()); state.c.remove();
    if (opening === state) opening = null;
    if (G === state.game) { G.cuenta = false; rollBelt(); hud(); if (announce) notifyReady(state.game); }
  }
  function cancelCuenta() { finishOpening(opening); }
  function skip(game = G) {
    if (!game || G !== game) return false;
    let changed = false;
    if (opening && opening.game === game) {
      changed = !opening.done; finishOpening(opening, opening.started);
    }
    if (closing && closing.game === game) { changed = closing.active() || changed; closing.stop(); }
    return changed;
  }
  function later(state, action, ms) {
    const id = setTimeout(() => { state.timers.delete(id); if (!state.done && G === state.game) action(); }, ms);
    state.timers.add(id);
  }
  const TXT = { time: ['Cerrado', 'Se terminó el tiempo'], stuck: ['Cerrado', 'Sin lugar libre'], quit: ['Cerrado', 'Partida terminada'] };
  const html = cartel => `<div class="cierre-filete arriba"></div><div class="cierre-filete abajo"></div><div class="cierre-barra"><i></i><i></i></div>${cartel}`;
  function medir(c) {
    const b = $('#board'), W = b.clientWidth, H = b.clientHeight;
    c.style.fontSize = Math.max(12, Math.min(40, W / 24, H / 11)) + 'px';
    c.style.setProperty('--s', Math.max(10, Math.min(36, H / 28)) + 'px');
  }
  // persiana baja y quieta, sin cartel: tapa la góndola mientras se ve la tarjeta de una mecánica nueva
  function tapar(restoring = false) {
    cancelCuenta();
    if (closing) { closing.stop(); closing = null; }
    if (restoring || !ARTE.on() || ARTE.rm()) return;
    const board = $('#board'); board.querySelectorAll('.cierre').forEach(e => e.remove());
    const c = document.createElement('div'); c.className = 'cierre cuenta'; c.style.transform = 'translateY(0)';
    const diario = G.mode === 'dia';
    const texto = diario ? IMPRENTA.portada(G.L) : '<small class="pre">El kiosco abre en</small><b class="num"></b>';
    c.innerHTML = html(`<div class="cierre-cartel${diario ? ' portada' : ''}" style="visibility:hidden">${texto}</div>`);
    board.appendChild(c); medir(c); G.cuenta = true;
    const state = { game: G, c, timers: new Set(), started: false, done: false, unsubscribe: () => {} };
    opening = state;
    state.unsubscribe = ARTE.onReduce(() => finishOpening(state, state.started));
  }
  function abrir(state = opening) {
    if (!state || state.game !== G || state.done) return;
    if (ARTE.rm()) { finishOpening(state, true); return; }
    SND.play('persiana-sube');
    ARTE.animate(state.c, [
      {transform:'translateY(0)', easing:'cubic-bezier(.33,.02,.21,.98)'},
      {transform:'translateY(-97%)',offset:.82,easing:'ease-out'},
      {transform:'translateY(-94.5%)',offset:.91,easing:'ease-in-out'},
      {transform:'translateY(-104%)'}],
      { duration: RISE, easing: 'linear', fill: 'forwards' }, () => finishOpening(state, true));
    // Algunos navegadores no entregan onfinish al retirar una animación.
    later(state, () => finishOpening(state, true), RISE + 80);
  }
  // El cartel de taise.art aparece al cerrar la tarjeta de mecánica. El tablero y la rotativa
  // se habilitan juntos cuando termina de subir la persiana, o de inmediato al reducir movimiento.
  function cuenta() {
    const g0 = G, c = G && $('#board .cierre.cuenta');
    if (!g0) return;
    if (!c) { G.cuenta = false; rollBelt(); notifyReady(g0); return; }
    const state = opening;
    if (!state || state.game !== g0 || state.started) return;
    state.started = true;
    if (ARTE.rm()) { finishOpening(state, true); return; }
    G.cuenta = true; medir(c);
    const sign = c.querySelector('.cierre-cartel'), num = sign.querySelector('.num');
    const pose = (scale, angle = 0) => `translate(-50%,-50%) rotate(${angle}deg) scale(${scale})`;
    function tick(n) {
      if (ARTE.rm() || !c.isConnected || $('#game').classList.contains('off')) { finishOpening(state, true); return; }
      sign.style.visibility = '';
      num.textContent = n ? String(n) : '¡Ya!';
      if (!n) {
        sign.querySelector('.pre').textContent = '¡A vender!';
        num.classList.add('ya');
        SND.play('tutorial-ok');
        ARTE.animate(sign, [{ transform: pose(.85) }, { transform: pose(1.1, -3), opacity: 1, offset: .55 },
          { transform: pose(1.5), opacity: 0 }], { duration: 650, easing: 'ease-in', fill: 'forwards' });
        later(state, () => abrir(state), 380);
        return;
      }
      SND.play('tutorial-paso');
      const entry = n === 3;
      // La portada se queda quieta mientras corre la cuenta para poder leerla.
      if (g0.mode === 'dia') {
        if (entry) ARTE.animate(sign, [{transform:pose(.93,-3),opacity:.2},{transform:pose(1),opacity:1}],{ duration:240, easing:'ease-out' });
      } else ARTE.animate(sign, [{ transform: entry ? pose(0, -40) : pose(1) },
        { transform: entry ? pose(1.12, 2) : pose(1.08, -3), offset: entry ? .6 : .3 },
        { transform: pose(1) }], { duration: entry ? 420 : 320, easing: 'ease-out' });
      if (g0.mode === 'dia') {
        ARTE.animate(num, [{transform:'scale(1.14)'},{transform:'scale(1)'}],{duration:160,easing:'ease-out'});
      } else ARTE.animate(num, [{ transform: 'scale(0) rotate(-25deg)', opacity: 0 },
        { transform: 'scale(1.3) rotate(8deg)', opacity: 1, offset: .22 },
        { transform: 'scale(.92) rotate(-3deg)', offset: .38 },
        { transform: 'scale(1)', offset: .5 }, { transform: 'scale(1)', opacity: 1, offset: .84 },
        { transform: 'scale(.35)', opacity: 0 }], { duration: STEP, easing: 'ease-out' });
      later(state, () => tick(n - 1), STEP);
    }
    tick(3);
  }
  // El sonido y el polvo coinciden con el primer impacto de la persiana.
  function bajar(kind, t1, t2) {
    return new Promise(res => {
      const game = G;
      cancelCuenta();
      if (closing) { closing.stop(); closing = null; }
      if (!ARTE.on() || ARTE.rm()) return res();
      const board = $('#board'); if (!board || !board.animate) return res();
      board.querySelectorAll('.cierre').forEach(e => e.remove());
      clearSel(); clearHint();
      if (!t1) [t1, t2] = TXT[kind] || TXT.time;
      const c = document.createElement('div'); c.className = 'cierre' + (kind === 'win' ? ' win' : '');
      c.innerHTML = html(`<div class="cierre-cartel"><b>${t1}</b><small>${t2}</small></div>`);
      board.appendChild(c); medir(c);
      let done = false, unsubscribe = () => {}, impactTimer = 0, endTimer = 0;
      const animations = new Set(), particles = new Set();
      const animate = (element, frames, options, complete) => {
        const animation = ARTE.animate(element, frames, options, complete); animations.add(animation); return animation;
      };
      const finish = () => { if (done) return; done = true; unsubscribe(); clearTimeout(impactTimer); clearTimeout(endTimer); res(); };
      const stop = () => { for (const animation of animations) animation.cancel(); particles.forEach(p => p.remove()); c.remove(); finish(); };
      closing = { game, stop, active: () => !done || c.isConnected };
      unsubscribe = ARTE.onReduce(stop);
      animate(c, [{ transform: 'translateY(-102%)', easing: 'cubic-bezier(.55,0,1,.45)' }, { transform: 'translateY(0)', offset: IMPACT, easing: 'ease-out' },
        { transform: 'translateY(-4%)', offset: .8, easing: 'ease-in' }, { transform: 'translateY(0)', offset: .9, easing: 'ease-out' },
        { transform: 'translateY(-1%)', offset: .95, easing: 'ease-in' }, { transform: 'translateY(0)' }], { duration: DROP, fill: 'both' });
      impactTimer = setTimeout(() => {
        if (G !== game) { stop(); return; }
        if (done || !c.isConnected || ARTE.rm()) return finish();
        SND.play('persiana-toque');
        animate(board, [{ transform: 'translateY(0)' }, { transform: `translateY(${G && G.geo ? G.geo.iw * .04 : 2}px)` }, { transform: 'translateY(0)' }], { duration: 100 });
        const W = board.clientWidth, H = board.clientHeight;
        for (let k = 0; k < fxCount(6); k++) {
          const p = document.createElement('div'); p.className = 'polvo'; const s = (G && G.geo ? G.geo.iw : 40) * (.3 + Math.random() * .4);
          particles.add(p);
          p.style.cssText = `left:${Math.random() * W}px;top:${H - s * .3}px;width:${s}px;height:${s}px`; c.after(p);
          animate(p, [{ transform: 'translate(-50%,-50%) scale(.3)', opacity: .8 }, { transform: `translate(${(Math.random() - .5) * s * 3 - s / 2}px,${-s * (1 + Math.random())}px) scale(1.6)`, opacity: 0 }],
            { duration: 450 + Math.random() * 200, easing: 'ease-out' }, () => { p.remove(); particles.delete(p); });
        }
        animate(c.querySelector('.cierre-cartel'), [{ transform: 'translate(-50%,-50%) rotate(-9deg)' }, { transform: 'translate(-50%,-50%) rotate(6deg)', offset: .3 },
          { transform: 'translate(-50%,-50%) rotate(-3deg)', offset: .55 }, { transform: 'translate(-50%,-50%) rotate(1.5deg)', offset: .78 }, { transform: 'translate(-50%,-50%) rotate(0deg)' }],
          { duration: 650, easing: 'ease-out' });
      }, DROP * IMPACT);
      endTimer = setTimeout(finish, DROP + (kind === 'win' ? 800 : 600));
    });
  }
  return { tapar, cuenta, bajar, abrir, cancelCuenta, skip };
})();

const CAJA = (() => {
  // dibujo de taise.art en un lienzo de 420 × 300: atrás (solapas y paredes de adentro) · productos · adelante (caras y solapas)
  // bandeja de cartón corrugado, del mismo cartón que la góndola (arte/v4/pulido/b_bandeja/bandeja.png, Codex): atrás la bandeja entera, adelante solo su cara de adelante
  const SVG = `<img class="caja-atras" src="skin/img/juego/bandeja_atras.webp" alt="" draggable="false"><div class="caja-items"></div><img class="caja-frente" src="skin/img/juego/bandeja_frente.webp" alt="" draggable="false">`;
  // los productos van ADENTRO: más chicos que antes y con la base tapada por la pared y las solapas de adelante, así se ven las paredes de adentro detrás
  const IW = 84, IH = 126;
  const SLOTS = [[210, 256], [150, 252], [270, 252], [180, 244], [240, 244], [100, 240], [320, 240], [210, 234], [140, 230], [280, 230]];   // bandeja de cartón (arte/v4/pulido/b_bandeja): borde de adelante en y 224
  const slot = i => { const s = SLOTS[i % 10], c = Math.floor(i / 10); return { x: s[0] + (c % 2 ? 18 : 0), y: s[1] - 14 * c }; };
  let el = null, nCopia = 0;
  // la copia que salta al medio lleva sus propios ids: si la caja original está oculta (display:none), sus degradados no se pintan en la copia
  function idsPropios(k) {
    const suf = '-c' + (++nCopia), ids = [...k.querySelectorAll('[id]')].map(e => e.id);
    k.querySelectorAll('[id]').forEach(e => { e.id += suf; });
    k.querySelectorAll('*').forEach(e => { for (const a of ['fill', 'stroke', 'clip-path']) { const v = e.getAttribute(a); if (v && v.includes('url(#')) e.setAttribute(a, v.replace(/url\(#([^)]+)\)/g, (m, id) => ids.includes(id) ? `url(#${id}${suf})` : m)); } });
  }
  const caja = () => {
    if (!el || !el.isConnected) { el = document.createElement('div'); el.className = 'caja'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = SVG; el.hidden = true; $('#game').appendChild(el); }
    return el;
  };
  const visible = () => !!el && el.isConnected && !el.hidden;
  function addItem(t, i, anim, root) {
    const box = (root || caja()).querySelector('.caja-items'); if (!box) return;
    const s = slot(i), w = IW, h = IH, im = document.createElement('img'), r = ((i * 37) % 11) - 5;
    im.src = SPR(t); im.alt = '';
    im.style.cssText = `left:${(s.x - w / 2) / 4.2}%;top:${(s.y - h) / 3}%;width:${w / 4.2}%;height:${h / 3}%;transform:rotate(${r}deg)`;
    box.appendChild(im);
    if (anim && !ARTE.rm()) ARTE.animate(im, [{ transform: 'translateY(-14%) scale(1.1,.9)' }, { transform: 'translateY(0) scale(1.12,.86)', offset: .35 }, { transform: 'scale(.95,1.06)', offset: .7 }, { transform: `rotate(${r}deg)` }], { duration: 340, easing: 'ease-out' });
  }
  function items(c = caja()) {
    const box = c.querySelector('.caja-items'); box.innerHTML = '';
    if (G && G.box) G.box.forEach((t, i) => addItem(t, i, false, c));
  }
  // La caja y las trayectorias de venta comparten el mismo rectángulo visible.
  function place() {
    const c = caja();
    if (!ARTE.on() || $('#game').classList.contains('off')) { c.hidden = true; return; }
    const g = $('#game').getBoundingClientRect();
    let w, x, y;
    if (typeof matchMedia === 'function' && matchMedia('(orientation: landscape) and (min-width:480px)').matches) {
      w = Math.min(g.width * .12, g.height * .215);
      x = g.left + g.width * .13 - w / 2;
      y = g.bottom - g.height * .025 - w * 300 / 420;
    } else {
      // En vertical la bandeja apoya en la vereda, entre el umbral y la botonera.
      w = g.width * .218;
      x = g.left + (g.width - w) / 2;
      y = g.bottom - g.width * .16 - w * 300 / 420;
    }
    if (!(w >= 44 * Z)) { c.hidden = true; return; }
    c.hidden = false;
    Object.assign(c.style, { left: (x - g.left) / Z + 'px', top: (y - g.top) / Z + 'px', width: w / Z + 'px', height: w * 300 / 420 / Z + 'px' });
  }
  function reset() {
    $('#game').querySelectorAll('.caja.final').forEach(e => e.remove());
    if (G) { G.box = []; G.boxFly = 0; }
    if (el) el.style.visibility = '';   // al ganar quedó escondida mientras la copia saltaba al medio
    items(); place();
  }
  function bounce() {
    if (!visible() || ARTE.rm()) return;
    el.style.transformOrigin='50% 100%';
    ARTE.animate(el, [{ transform: 'scale(1)' }, { transform: 'scale(1.055,.90)', offset: .3 }, { transform: 'scale(.98,1.03)', offset: .65 }, { transform: 'scale(1)' }], { duration: 300, easing: 'ease-out' });
  }
  // el producto del medio de la venta vuela a la caja y cae en su lugar
  function fly(img,t,racha,origen,cajaDestino) {
    const g0 = G; G.box.push(t); const idx = G.box.length - 1;
    let finished = false;
    // si mientras volaba se tocó Deshacer, la venta ya no está en G.box: no se dibuja
    const fin = cancelled => {
      if (finished) return; finished = true;
      if (G !== g0) return;
      G.boxFly = Math.max(0, G.boxFly - 1); if (G.box.length <= idx) return;
      addItem(t, idx, !cancelled); if (!cancelled) bounce();
    };
    if (!visible() || ARTE.rm() || !img) { addItem(t, idx, false); return; }
    G.boxFly++;
    const app = $('#app'), a = origen || ARTE.rel(img, app), c = cajaDestino || ARTE.rel(el, app), s = slot(idx);
    const h = IH / 300 * c.h, w = h * IW / IH;
    const bx = c.x - c.w / 2 + s.x / 420 * c.w, by = c.y - c.h / 2 + s.y / 300 * c.h - h / 2;
    const f = document.createElement('img'); f.className = 'pp pp-vuela'; f.src = img.src; f.alt = '';
    f.style.cssText = `left:${a.x - a.w / 2}px;top:${a.y - a.h / 2}px;width:${a.w}px;height:${a.h}px`;
    ARTE.fxLayer().appendChild(f);
    const dx = bx - a.x, dy = by - a.y, sc = Math.min(w / a.w, h / a.h), hop = Math.min(86, a.y*.43,Math.abs(dx)*.18+24), fr = [];
    for (let k = 0; k <= 14; k++) {
      const q = k / 14, e = q * q * (3 - 2 * q);
      fr.push({ transform: `translate(${dx * e}px,${dy * e - Math.sin(q * Math.PI) * hop}px) rotate(${-10 * Math.sin(q * Math.PI)}deg) rotateY(${34 * Math.sin(q * Math.PI)}deg) scale(${1 + (sc - 1) * e})` });
    }
    FX.estela(a,dx,dy,hop,racha);
    const vuelo = ARTE.animate(f, fr, { duration: 480, easing: 'ease-in-out', fill: 'forwards' }, cancelled => { f.remove(); fin(cancelled); });
    if (!finished) window.__g3d?.enviar(g0,idx,f,vuelo,img.closest('.it'));
  }
  // al ganar: la caja salta desde los contadores al medio de la persiana, debajo del cartel
  function toCenter() {
    return new Promise(res => {
      if (!el || ARTE.rm()) return res();
      const g0 = G, originalBox = el;
      const game = $('#game'), c = $('#board .cierre'); if (!c) return res();
      // el cartel se mide sin la animación de la persiana (que todavía está cayendo): su centro está en offsetTop
      const br = ARTE.rel($('#board'), game), cartel = c.querySelector('.cierre-cartel');
      // Si en horizontal no entró la caja en el lateral, la presentamos desde el centro de la góndola.
      const a = visible() ? ARTE.rel(el, game) : { x: br.x, y: br.y, w: 42, h: 30 };
      const top = br.y - br.h / 2 + cartel.offsetTop + cartel.offsetHeight / 2 + br.h * .04, bottom = br.y + br.h / 2 - br.h * .1;
      const w = Math.min(br.w * .62, Math.max(a.w * 1.25, br.w * .49), (bottom - top) * 420 / 300);
      if (w <= 0 || !a.w) return res();
      const h = w * 300 / 420, tx = br.x, ty = Math.min(bottom - h / 2, Math.max(br.y + br.h * .1, top + h / 2)), sc = w / a.w;
      const k = el.cloneNode(true); k.classList.add('final'); k.hidden = false; idsPropios(k);
      if (g0.boxFly) items(k); // Incluir también la última venta si el navegador demoró su animación.
      k.style.cssText = `left:${a.x - a.w / 2}px;top:${a.y - a.h / 2}px;width:${a.w}px;height:${a.h}px;transform-origin:50% 50%`;
      game.appendChild(k); el.style.visibility = 'hidden';
      let done = false, endTimer = 0, unsubscribe = () => {};
      const finish = () => { if (done) return; done = true; clearTimeout(endTimer); unsubscribe(); res(); };
      const stop = () => { k.remove(); if (G === g0 && el === originalBox) el.style.visibility = ''; finish(); };
      unsubscribe = ARTE.onReduce(stop);
      const fr = [], dx = tx - a.x, dy = ty - a.y, hop = Math.min(br.h * .25, 220);
      for (let i = 0; i <= 16; i++) {
        const s = i / 16, e = s * s * (3 - 2 * s);
        fr.push({ transform: `translate(${dx * e}px,${dy * e - Math.sin(s * Math.PI) * hop}px) rotate(${-10 * Math.sin(s * Math.PI)}deg) scale(${1 + (sc - 1) * e})` });
      }
      ARTE.animate(k, fr, { duration: 750, delay: 230, easing: 'ease-in-out', fill: 'both' }, cancelled => {
        if (cancelled || done) { stop(); return; }
        SND.play('soltar');
        // Al apoyar la caja, la mercadería se acomoda detrás del frente de cartón.
        ARTE.animate(k.querySelector('.caja-items'), [
          { transform: 'translateY(0)', easing: 'ease-out' },
          { transform: 'translateY(1.6%)', offset: .22, easing: 'ease-out' },
          { transform: 'translateY(-1%)', offset: .55, easing: 'ease-in' },
          { transform: 'translateY(0)' }
        ], { duration: 240 });
        endTimer = setTimeout(finish, 750);
      });
    });
  }
  const show = () => { if (el) el.style.visibility = ''; };
  return { reset, place, items, fly, toCenter, visible, show, el: () => el };
})();

// Venta: frase y partículas según el producto (taise.art). Las partículas salen disparadas del trío y vuelan a Puntos;
// en Aventura no hay puntos y vuelan a la caja.
(() => {
  const MOTIVA = ['¡Bien hecho!', '¡Bárbaro!', '¡De diez!', '¡Qué ojo!', '¡Un golazo!'];
  let lastMot=-1;
  function frase(i,racha,p) {
    const estante=G.shelfEls[i];
    if(!estante) return;
    document.querySelectorAll('#fx .motiva').forEach(e=>e.remove());
    // La cinta está por encima de los recortes y burbujas. Reutiliza
    // el centro de la venta medido en el mismo sistema de coordenadas.
    const {w,h}=p;
    if(w<2||h<2)return;
    // En un cubículo mínimo, la marca dorada alcanza para señalar la venta.
    const u=Math.min(w*.104,h*.126);
    let indice;
    do indice=Math.floor(Math.random()*MOTIVA.length); while(indice===lastMot);
    lastMot=indice;
    const b=document.createElement('div'); b.className='motiva'; b.setAttribute('aria-hidden','true');
    const texto=document.createElement('span');
    texto.textContent=u>=9?MOTIVA[indice]:'';
    b.style.fontSize=u+'px';
    const marcas=document.createElement('span'); marcas.className='racha';
    for(let j=0;j<racha;j++)marcas.appendChild(document.createElement('i'));
    if(!texto.textContent) { marcas.style.top='35%'; marcas.style.fontSize='1.4em'; }
    b.append(texto,marcas);
    b.style.width=w*.94+'px';
    b.style.left=p.x+'px';
    b.style.top=(p.y-h*.26)+'px';
    ARTE.fxLayer().appendChild(b);
    if(texto.textContent.length>10)texto.style.transform='scale(.92)';
    const rapido=G.sh[i].b.length>0||G.sh[i].belt||ACCESS.get('lightEffects');
    const cuadro=(s,y,opacity,offset)=>({transform:`translate(-50%,${y}%) scale(${s})`,opacity,offset});
    ARTE.animate(b,[cuadro(.72,-25,0,0),cuadro(1.035,-50,1,.19),cuadro(1,-50,1,.32),
      cuadro(1,-50,1,.68),cuadro(.94,-67,0,1)],{duration:rapido?380:620,easing:rapido?'linear':'steps(11,end)',fill:'both'},()=>b.remove());
  }
  // tipo de partícula según el producto (los que no están en la lista tiran papelitos)
  const PART = { diario:'recorte', alfajor:'miga', mate:'yerba', bandoneon: 'nota', radio: 'nota', casete: 'nota', vinilo: 'nota', bombo: 'nota',
    sifon: 'burbuja', pava: 'burbuja', pinguino: 'vino', damajuana: 'vino', chupetin: 'caramelo', caramelo: 'caramelo', maquina: 'letra' };
  const PAPEL = ['#74b9e6', '#ffffff', '#c2272d', '#f2b632', '#2f8a87', '#e8889e'];
  const NOTAS = ['♪', '♫', '♬', '♩'], NOTA_C = ['#ffe08a', '#fff3d6', '#9fd3f5', '#f7b6c8'];
  const CARAMELO = ['#d8242c', '#2e8fd6', '#f2b632', '#2f9a6a'].map(col => 'data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32"><path d="M18 16 2 4v24z M46 16 62 4v24z" fill="${col}" stroke="#3a1606" stroke-width="2" stroke-linejoin="round"/>` +
    `<circle cx="32" cy="16" r="13" fill="#fff6e6" stroke="#3a1606" stroke-width="2"/><path d="M22 8c6 4 14 12 18 18M26 5c6 6 12 14 14 18M20 14c4 4 10 10 13 14" stroke="${col}" stroke-width="3.2" fill="none" stroke-linecap="round"/>` +
    `<circle cx="27" cy="11" r="3" fill="#fff" opacity=".8"/></svg>`));
  const LETRAS = ['A', 'Ñ', '12', 'P', 'K', '/', '¡', 'S'];
  const rnd = ARTE.rnd;
  const BURST = {
    recorte: () => ({vx:rnd(-.72,.72),vy:-rnd(.75,1.36),g:.72,wob:.14,rot:rnd(-110,110),flip:rnd(120,310),s0:.65,s1:1}),
    miga: () => ({vx:rnd(-.95,.95),vy:-rnd(.68,1.46),g:1.55,wob:0,rot:rnd(-280,280),s0:.8,s1:1}),
    yerba: () => ({vx:rnd(-.74,.74),vy:-rnd(.88,1.32),g:.9,wob:.14,rot:rnd(-160,160),s0:.63,s1:1}),
    nota: () => ({ vx: rnd(-.7, .7), vy: -rnd(1.1, 1.7), g: .2, wob: .16, rot: rnd(-25, 25), s0: .5, s1: 1.1 }),
    papel: () => ({ vx: rnd(-1.2, 1.2), vy: -rnd(1.3, 2), g: 1.6, wob: .1, rot: rnd(-400, 400), flip: rnd(360, 900), s0: .7, s1: 1 }),
    burbuja: () => ({ vx: rnd(-.5, .5), vy: -rnd(1.2, 1.9), g: 0, wob: .16, rot: 0, s0: .3, s1: 1 }),
    vino: () => ({ vx: rnd(-1, 1), vy: -rnd(1, 1.7), g: 1.8, wob: 0, rot: 0, s0: .6, s1: 1 }),
    caramelo: () => ({ vx: rnd(-1.1, 1.1), vy: -rnd(1.3, 1.9), g: 1.8, wob: 0, rot: rnd(-500, 500), s0: .6, s1: 1 }),
    letra: () => ({ vx: rnd(-1, 1), vy: -rnd(1.2, 1.8), g: 1.4, wob: 0, rot: rnd(-200, 200), s0: .6, s1: 1 })
  };
  // primero un tiro con gravedad; después una curva que acelera hasta el destino
  function homing(p, a, b, o, u, dur, delay, fin) {
    const TB = .38, f = [], wf = rnd(2, 3.5), ph = rnd(0, 6);
    const at = t => ({ x: o.vx * u * t + (o.wob ? Math.sin(t * Math.PI * wf + ph) * o.wob * u : 0), y: o.vy * u * t + o.g * u * t * t });
    const tr = (x, y, r, fl, s) => `translate(-50%,-50%) translate(${x}px,${y}px) rotate(${r}deg)${fl ? ` rotateX(${fl}deg)` : ''} scale(${s})`;
    for (let k = 0; k <= 8; k++) {
      const t = k / 8, q = at(t);
      f.push({ transform: tr(q.x, q.y, o.rot * t, o.flip ? o.flip * t : 0, o.s0 + (o.s1 - o.s0) * Math.min(1, t * 2.5)), opacity: Math.min(1, t * 6 + .2), offset: TB * t });
    }
    const p1 = at(1), B = { x: b.x - a.x, y: b.y - a.y };
    const C = { x: p1.x - .35 * (B.x - p1.x), y: p1.y - .15 * (p1.y - B.y) }, sEnd = .5;
    for (let i = 1; i <= 20; i++) {
      const s = i / 20, e = Math.pow(s, 2.6), v = 1 - e;
      const x = v * v * p1.x + 2 * v * e * C.x + e * e * B.x, y = v * v * p1.y + 2 * v * e * C.y + e * e * B.y;
      f.push({ transform: tr(x, y, o.rot * (1 + e * .5), o.flip ? o.flip * (1 + e) : 0, o.s1 + (sEnd - o.s1) * e), opacity: i === 20 ? .3 : 1, offset: TB + (1 - TB) * s });
    }
    ARTE.animate(p, f, { duration: dur, delay, easing: 'linear', fill: 'both' }, cancelled => { p.remove(); if (!cancelled) fin(); });
  }
  function particulas(trio, chain, origenes, cajaDestino) {
    const g0 = G, u = G.geo ? G.geo.iw : 40, app = $('#app'), layer = ARTE.fxLayer();
    const dest = G.mode === 'av' ? (CAJA.visible() ? CAJA.el() : $('#hTimeBox')) : $('#hScoreBox');
    if (!dest || dest.hidden) return;
    const b = dest===CAJA.el() ? cajaDestino : ARTE.rel(dest, app), parts = [];
    const lote=document.createDocumentFragment();
    const cantidad = chain || layer.querySelector(".pp-vuela") ? 2 : 3;
    trio.forEach((it, j) => {
      const r=origenes[j], kind=PART[it.t]||'papel';
      if(!r) return;
      for (let k = 0; k < fxCount(cantidad); k++) {
        const p = document.createElement('div'); p.className = 'pp pp-' + kind;
        p.style.left = r.x + 'px'; p.style.top = (r.y - r.h * .08) + 'px';
        if (kind === 'recorte') { p.style.width=u*.31+'px'; p.style.height=u*.23+'px'; }
        else if (kind === 'miga' || kind === 'yerba') {
          const d=Math.max(4,u*rnd(.095,.16));
          p.style.width=d+'px'; p.style.height=d*(kind==='yerba'?1.68:.87)+'px';
          p.style.backgroundColor=(kind==='yerba'?['#597533','#a5aa46','#49725b']:['#733424','#e5aa59','#a5582c'])[(k+j)%3];
        }
        else if (kind === 'nota') { p.textContent = NOTAS[k % 4]; p.style.fontSize = u * rnd(.5, .72) + 'px'; p.style.color = NOTA_C[(k + j) % 4]; }
        else if (kind === 'papel') { p.style.width = u * rnd(.17, .26) + 'px'; p.style.height = u * rnd(.1, .15) + 'px'; p.style.background = PAPEL[(k + j * 2) % PAPEL.length]; }
        else if (kind === 'burbuja') { const s = u * rnd(.12, .3); p.style.width = p.style.height = s + 'px'; }
        else if (kind === 'vino') { const s = u * rnd(.09, .18); p.style.width = s + 'px'; p.style.height = s * 1.25 + 'px'; }
        else if (kind === 'caramelo') { const im = document.createElement('img'); im.src = CARAMELO[(k + j) % CARAMELO.length]; im.alt = ''; p.appendChild(im); p.style.width = u * rnd(.42, .56) + 'px'; }
        else { p.textContent = LETRAS[(k + j * 3) % LETRAS.length]; p.style.fontSize = u * rnd(.38, .52) + 'px'; }
        lote.appendChild(p);
        parts.push({ p, a: { x: r.x, y: r.y - r.h * .08 }, o: BURST[kind](), delay: j * 14 + rnd(0, 42) });
      }
    });
    layer.appendChild(lote);
    let left = parts.length;
    const tgt = G.mode === 'av' ? null : $('#hScore');
    parts.forEach(q => homing(q.p, q.a, b, q.o, u, chain ? 480 : 800, q.delay, () => {
      if (G !== g0) return;
      if (--left === 0) { if (tgt) bumpEl($('#hScoreBox')); }
      else if (tgt && left % 4 === 0) popNum(tgt);
    }));
  }
  // la llama resolveShelf cuando se vende un trío (antes de que los productos desaparezcan)
  ARTE.venta = (trio,sold,i,venta) => {
    if (!ARTE.on()) return;
    const mid = els.get(trio[1].id), img = mid && mid.querySelector('img');
    const racha=venta?.racha||1;
    // Tomar las cuatro medidas juntas. El producto y las partículas
    // usan exactamente el mismo origen y la misma caja, aun con zoom.
    if (!ARTE.rm()) {
      const app=$('#app'), cajaDestino=CAJA.visible()?ARTE.rel(CAJA.el(),app):null;
      const origenes=trio.map(it=>{
        const foto=els.get(it.id)?.querySelector('img');
        return foto ? ARTE.rel(foto,app) : null;
      });
      particulas(trio,racha>1,origenes,cajaDestino);
      CAJA.fly(img,sold,racha,origenes[1],cajaDestino);
      if(venta)frase(i,racha,venta.p);
    } else CAJA.fly(null,sold,racha);
    if (mid && CAJA.visible() && !ARTE.rm()) mid.style.visibility = 'hidden';
  };
  // Termina la apertura: en el nivel 1 de Aventura aparece la mano que muestra el primer movimiento.
  ARTE.listo = () => {
    const g0 = G;
    if (!g0 || g0.n !== 1 || g0.mode !== 'av') return;
    setTimeout(() => {
      if (G !== g0 || g0.used || g0.hintPending || g0.hintShown || g0.over || g0.resultHandled || g0.resumeReplay || g0.cuenta || !g0.geo || g0.lock?.size || document.hidden ||
          (typeof AD !== 'undefined' && AD.on)) return;
      const screen = $('#game'), dialog = $('#modal');
      if (!screen || screen.classList.contains('off') || screen.inert || !dialog || !dialog.classList.contains('off')) return;
      const mv = findHint(); if (!Array.isArray(mv)) return;
      const it = g0.sh[mv[0]]?.f[mv[1]], el = it && els.get(it.id);
      if (!el || !el.isConnected || !el.classList || el.it !== it || el.layer !== 0 || Number(el.shelf) !== mv[0] || Number(el.slot) !== mv[1]) return;
      showMove(mv);
    }, 300);
  };
  // La caja aterriza al terminar el rebote de la persiana. El cartel permanece visible antes del resultado.
  ARTE.ganar = async () => {
    if (!ARTE.on() || ARTE.rm()) return;
    const pc = CIERRE.bajar('win', '¡Vendido!', 'Góndola ordenada');
    await Promise.all([pc, CAJA.toCenter()]);
  };
})();
function compact() {
  return { m: G.m, g: G.g, goal: null, cols: G.L.cols, rows: G.L.rows,
    sh: G.sh.map(x => ({ f: x.f.map(i => i ? i.t : null), b: x.b.map(r => r.map(i => i ? i.t : null)), k: x.k })) };
}
function checkEnd() {
  if (!G || G.over || G.resultHandled || G.resumeReplay || G.lock.size) return;
  const s = compact();
  if (G.mode === 'tut') {
    if (KE.solved(s)) TUT.cards();
    return;
  }
  if (KE.solved(s)) return win();
  if (CLOCK.expired(G)) return lose('time');
  if (KE.stuck(s)) return lose('stuck');
}
function starsFor() {
  if (typeof DIAG !== 'undefined' && DIAG.active && Number.isInteger(DBG.forceStars) && DBG.forceStars >= 0 && DBG.forceStars <= 3) return DBG.forceStars;
  if (typeof DIAG !== 'undefined' && DIAG.active && DBG.stars) return DBG.stars;
  const lim = starLims(G.L.baseSeconds || G.L.seconds, G.L);
  const ms = G.elapsedMs || 0;
  return ms <= lim.s3 * 1000 ? 3 : ms <= lim.s2 * 1000 ? 2 : 1;
}
function resultCard(title, secondsLeft, score, extra, btns, won, earnedStars = 0) {
  if (G.mode === 'dia') return IMPRENTA.resultado({ titulo: title, dia: G.L.fecha || DIA.fecha(), puntos: won ? G.score : score, medalla: G.medal, extra: extra || '', btns, vivo: true,
    desglose: won ? `<div><span>Puntos por ventas</span><b>${IMPRENTA.miles(score)}</b></div>
      <div><span>Tiempo restante · ${secondsLeft} s × 2</span><b id="rBonus">+${secondsLeft * 2}</b></div>` +
      (G.pen ? `<div><span>Pistas: ${G.pen / 100} × −100</span><b>−${G.pen}</b></div>` : '') : '' });
  return `<div class="sign"><h1>${title}</h1><div class="sub">Nivel ${G.n}</div></div><div class="body">
    <div class="hud res${G.mode === 'av' ? ' one' : ''}" id="rRow" style="position:relative">
      <div class="stat timer${secondsLeft === 0 ? ' zero' : ''}" id="rTimeBox"><span class="k">Tiempo restante</span><span class="v" id="rTime">${CLOCK.format(secondsLeft)}</span></div>
      ${G.mode === 'av' ? '' : `<div class="stat"><span class="k">Puntos</span><span class="v" id="rScore">${won ? G.score : score}</span></div>`}</div>
    ${G.mode === 'dia' ? (G.medal ? DIA.medalHTML(G.medal, !!G.won) : '') : `<div class="stars" id="rStars" role="img" aria-label="${won ? earnedStars : 0} de 3 estrellas">${[1, 2, 3].map(k => STAR(!!won && k <= earnedStars)).join('')}</div>`}
    ${extra || ''}
    <div class="btns">${btns}</div></div>`;
}
function bumpEl(el) { el.classList.remove('bump'); el.offsetWidth; el.classList.add('bump'); }
function flyPlus(txt) {
  if (MOTION.reduced()) return;
  const row = $('#rRow'); if (!row) return;
  const a = $('#rTimeBox').getBoundingClientRect(), b = row.lastElementChild.getBoundingClientRect(), r = row.getBoundingClientRect();
  const f = document.createElement('div'); f.className = 'float'; f.style.fontSize = '16px'; f.textContent = txt;
  f.style.left = '0'; f.style.top = '0'; row.appendChild(f);
  const x0 = (a.left - r.left + a.width / 2) / Z, x1 = (b.left - r.left + b.width / 2) / Z, y = (a.top - r.top + a.height * .55) / Z;
  ARTE.animate(f, [{ transform: `translate(${x0}px,${y}px) translate(-50%,-50%) scale(.7)`, opacity: 0 },
             { transform: `translate(${x0}px,${y - 14}px) translate(-50%,-50%)`, opacity: 1, offset: .25 },
             { transform: `translate(${x1}px,${y - 14}px) translate(-50%,-50%)`, opacity: 1, offset: .8 },
             { transform: `translate(${x1}px,${y}px) translate(-50%,-50%) scale(.7)`, opacity: 0 }], { duration: 420, easing: 'ease-in-out' }, () => f.remove());
}

