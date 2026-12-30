/* Una Aventura en curso por cuenta/dispositivo. El reloj se guarda junto al
   último tablero estable, incluso si hay acciones pendientes de animación. */
const RESUME = (() => {
  const KEY = STATE.key('kiosco-av-continuar'), LEASE = 15000, SCHEMA = 2;
  const token = () => typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
  const owner = token(), tabKey = STATE.key('kiosco-av-tab');
  let requestId = 0, continuation = null;
  let tab = token(); try { tab = sessionStorage.getItem(tabKey) || tab; sessionStorage.setItem(tabKey, tab); } catch (e) {}
  const reload = (() => { try { return performance.getEntriesByType('navigation')[0]?.type === 'reload'; } catch (e) { return false; } })();
  const clone = x => JSON.parse(JSON.stringify(x));
  const integer = (n,max=100000) => Number.isSafeInteger(n) && n>=0 && n<=max;
  const product = t => typeof t === 'string' && (Object.hasOwn(NAMES,t) || t===KE.BOX || t===KE.WILD);
  const item = it => it===null || (it && integer(it.id) && product(it.t) && typeof it.w==='boolean');
  const row = r => Array.isArray(r) && r.length===3 && r.every(item);
  const state = g => ({m:g.m,g:g.g||0,goal:null,cols:g.L.cols,rows:g.L.rows,sh:g.sh.map(s=>({f:s.f.map(i=>i?.t??null),b:s.b.map(r=>r.map(i=>i?.t??null)),k:s.k||0}))});
  function legal(s,mv) {
    if (!Array.isArray(mv)||mv.length!==4||!mv.every(n=>integer(n,100))) return false;
    const [a,sa,b,sb]=mv,source=s.sh[a],dest=s.sh[b],t=source?.f[sa];
    return a!==b && sa<3 && sb<3 && source && dest && t && t!==KE.BOX && t!==KE.WILD && dest.f[sb]===null && source.k<=s.m && dest.k<=s.m;
  }
  function valid(e) {
    if (!e || e.schema!==SCHEMA || typeof e.id!=='string' || !e.id.length || e.id.length>100 || !integer(e.n,80) || e.n<1 || !integer(e.resetAt,1e15) || !e.L || !e.snap) return false;
    if (typeof e.owner!=='string'||e.owner.length>100||typeof e.tab!=='string'||e.tab.length>100||!Number.isFinite(e.until)||e.until<0||(e.lifeId!==null&&(typeof e.lifeId!=='string'||e.lifeId.length>250)))return false;
    const L=e.L,s=e.snap;
    if (!integer(L.cols,5)||!L.cols||!integer(L.rows,8)||!L.rows||!integer(L.belt??0,20)||!integer(L.par,1000)||!Array.isArray(L.shelves)||L.shelves.length>26||L.shelves.length!==L.cols*L.rows+(L.belt||0)) return false;
    if (!integer(L.seconds,3600)||!L.seconds||!integer(s.elapsedMs,L.seconds*1000)||(s.cont!=null&&typeof s.cont!=='boolean')) return false;
    if (L.baseSeconds!=null&&(!integer(L.baseSeconds,3600)||!L.baseSeconds)) return false;
    if (L.n!=null && L.n!==e.n) return false;
    for(const key of ['title','tip','volanta','levelId','rulesVersion'])if(L[key]!=null&&(typeof L[key]!=='string'||L[key].length>2000||/[<>]/.test(L[key])))return false;
    if(L.mechs!=null&&(!Array.isArray(L.mechs)||L.mechs.length>5||L.mechs.some(m=>!['persiana','envuelto','rotativa','caja','caramelo'].includes(m))))return false;
    if (L.goal!=null) return false;
    let original=0, originalBoxes=0;
    for(const shelf of L.shelves) {
      if(!shelf||!integer(shelf.k??0)||!Array.isArray(shelf.f)||shelf.f.length!==3||!shelf.f.every(t=>t===null||product(t))||!Array.isArray(shelf.b)||shelf.b.length>30||!shelf.b.every(r=>Array.isArray(r)&&r.length===3&&r.every(t=>t===null||product(t))))return false;
      for(const t of [shelf.f,...shelf.b].flat())if(t){original++;if(t===KE.BOX)originalBoxes++;}
    }
    if(original>1500)return false;
    if(L.wrap!=null) {
      if(!Array.isArray(L.wrap)||L.wrap.length>original)return false;
      const seen=new Set();
      for(const p of L.wrap) {
        if(!Array.isArray(p)||p.length!==3||!p.every(n=>integer(n,100))||p[0]>=L.shelves.length||p[2]>=3)return false;
        const shelf=L.shelves[p[0]],front=p[1]===0?shelf.f:shelf.b[p[1]-1],id=p.join(':');
        if(!front||front[p[2]]===null||seen.has(id))return false;seen.add(id);
      }
    }
    function checkpoint(c) {
      if(!c||!Array.isArray(c.sh)||c.sh.length!==L.shelves.length||!integer(c.used,Number.MAX_SAFE_INTEGER)||!integer(c.score,1e6)||!integer(c.m,Math.floor(original/3))||(c.g??0)!==0)return false;
      let pieces=0,boxes=0;const ids=new Set();
      for(const [i,shelf] of c.sh.entries()) {
        if(!shelf||!row(shelf.f)||!Array.isArray(shelf.b)||shelf.b.length>30||!shelf.b.every(row)||shelf.k!==(L.shelves[i].k??0)||!!shelf.belt!==!!L.shelves[i].belt)return false;
        for(const it of [shelf.f,...shelf.b].flat())if(it){if(ids.has(it.id)||it.id>=original)return false;ids.add(it.id);pieces++;if(it.t===KE.BOX)boxes++;}
      }
      return boxes<=originalBoxes && original-pieces===3*c.m+originalBoxes-boxes;
    }
    if(!checkpoint(s)||!integer(s.hints,100)||!integer(s.undos,100)||!integer(s.pen??0,1e6)||!Number.isFinite(s.off)||s.off<0||s.off>1e7)return false;
    if(s.boardRevision!=null&&!integer(s.boardRevision))return false;
    if(s.paidHint!=null&&(!Array.isArray(s.paidHint.mv)||s.paidHint.mv.length!==4||!s.paidHint.mv.every((n,i)=>integer(n,i%2?2:L.shelves.length-1))||typeof s.paidHint.key!=='string'||s.paidHint.key.length>100000||!integer(s.paidHint.revision)))return false;
    if(!Array.isArray(e.pending)||e.pending.length>1000||!Array.isArray(s.hist)||s.hist.length>s.used||!Array.isArray(s.box)||s.box.length>original||!s.box.every(product))return false;
    for(const h of s.hist)if(!checkpoint(h)||h.used>s.used||(h.box!=null&&!integer(h.box,original)))return false;
    try { const projected=state({...s,L}); for(const mv of e.pending){if(!legal(projected,mv))return false;KE.move(projected,...mv);} } catch(e){return false;}
    return s.used>0||s.elapsedMs>0||e.pending.length>0;
  }
  const raw = () => STATE.json(KEY);
  function data() { const e=raw(); return valid(e)?e:null; }
  const locked = e => !!(e?.owner && e.owner!==owner && e.until>Date.now() && !(reload && e.tab===tab));
  const alive = g => !!g && g.mode==='av' && !g.over && !g.resultHandled;
  function snap(g) {
    return {sh:g.sh,used:g.used,elapsedMs:g.elapsedMs,cont:!!g.cont,score:g.score,m:g.m,g:g.g||0,
      hints:g.hints,undos:g.undos,pen:g.pen||0,hintOk:!!g.hintOk,undoOk:!!g.undoOk,boardRevision:g.boardRevision||0,
      hist:g.hist||[],box:g.box||[],off:g.off||0,mastery:g.mastery||null,paidHint:g.paidHint||null};
  }
  // persist serializa de inmediato. Almacenar el tiempo por separado del
  // historial evita que Deshacer o repetir una animación retrasen el reloj.
  function updateTime(e,g) {
    CLOCK.sync(g);
    e.snap.elapsedMs=g.elapsedMs;
    e.L.seconds=g.L.seconds;
  }
  function record(g) {
    return {schema:SCHEMA,id:g.resumeId||token(),n:g.n,L:g.L,resetAt:PROC?.S.resetAt||0,snap:snap(g),pending:[],lifeId:g.vidaId||null,owner,tab,until:Date.now()+LEASE};
  }
  function persist(e) {e.updatedAt=Date.now();STATE.write(KEY,JSON.stringify(e));return e;}
  function usable(e) {return e && e.resetAt===(PROC?.S.resetAt||0) && avLibre(e.n);}
  function owns(g) {const e=data();return !e ? !g?.resumeId : usable(e) && e.id===g?.resumeId && (!e.owner||e.owner===owner);}
  function capture(g) {
    if(!alive(g)||g.resumeReplay||g.lock.size||g.hintPending||!CLOCK.started(g))return false;
    const previous=data(); if((!previous&&g.resumeId)||(previous && (!usable(previous)||previous.id!==g.resumeId || previous.owner!==owner)))return false;
    CLOCK.sync(g);
    const e=record(g);
    g.resumeId=e.id;persist(e);return true;
  }
  function beforeMove(g,mv) {
    if(!alive(g))return true;
    if(g.resumeReplay)return true;
    let e=data();
    if(!e && g.resumeId) { displaced(g);return false; }
    if(e && !usable(e)) { displaced(g);return false; }
    if(e && (e.id!==g.resumeId || (e.owner && e.owner!==owner))) { displaced(g);return false; }
    if(!e) e=record(g);
    const projected=state({...e.snap,L:e.L});for(const m of e.pending)KE.move(projected,...m);
    if(!legal(projected,mv)||projected.sh[mv[0]].f[mv[1]]!==g.sh[mv[0]].f[mv[1]]?.t) return false;
    updateTime(e,g);
    g.resumeId=e.id;
    if(typeof VIDAS!=='undefined')VIDAS.enCurso();
    e.pending.push(mv.slice());e.lifeId=g.vidaId||e.lifeId;e.until=Date.now()+LEASE;persist(e);return true;
  }
  function clear(g) {const e=data();if(!g || !e || (e.id===g.resumeId && (!e.owner||e.owner===owner)))STATE.remove(KEY);}
  function displaced(g) {
    if(!alive(g))return;
    g.over=true;clearTimeout(g.endT);VIDAS.sinCobro();
    modal('<div class="sign"><h1>Partida en otra pestaña</h1></div><div class="body"><p>La Aventura se continuó en otra pestaña. Seguí jugando allí.</p><div class="btns"><button class="tag red" data-a="home">Inicio</button></div></div>');
  }
  function park(g) {
    if(!alive(g))return false;
    clearTimeout(g.endT);
    const captured=capture(g),e=data();if(!e || e.id!==g.resumeId || e.owner!==owner)return false;
    if(!captured)updateTime(e,g);
    e.owner='';e.until=0;e.lifeId=g.vidaId||e.lifeId;persist(e);VIDAS.sinCobro();return true;
  }
  function releaseClaim(request) {
    const e=data();
    if(request?.record && e?.id===request.record.id && e.owner===owner) { e.owner='';e.until=0;persist(e); }
  }
  function cancelPending(pause=false) {
    requestId++;
    const request=continuation; continuation=null;
    if(!request)return;
    if(request.game && typeof G!=='undefined' && G===request.game && alive(G)) {
      park(G);
      if(!pause) { G.resumeReplay=false;G.over=true; }
    } else releaseClaim(request);
  }
  function continueGame() {
    if(continuation)return continuation.promise;
    if(document.hidden)return Promise.resolve(false);
    // Navegar cancela solicitudes anteriores. Este llamado precede nuestra propia solicitud.
    cancelPendingGeneration();
    const request={id:++requestId,origin:typeof G==='undefined'?null:G,resetAt:PROC?.S.resetAt||0,record:null,game:null,promise:null};
    continuation=request;
    const waiting=()=>continuation===request && request.id===requestId && !document.hidden && (PROC?.S.resetAt||0)===request.resetAt;
    request.promise=(async()=>{
      try {
        const acquire=()=>{
          if(!waiting() || G!==request.origin)return null;
          const e=data();if(!usable(e)||locked(e))return null;
          e.owner=owner;e.tab=tab;e.until=Date.now()+LEASE;persist(e);request.record=e;return e;
        };
        let claimed;
        try { claimed=typeof navigator!=='undefined'&&navigator.locks?.request ? await navigator.locks.request(KEY,acquire) : await Promise.resolve(acquire()); }
        catch(error) { if(!waiting())return false;claimed=acquire(); }
        if(!waiting() || G!==request.origin)return false;
        const e=data();
        if(!claimed || !usable(e) || e.id!==claimed.id || e.owner!==owner) { offer(()=>PROC.map());return false; }
        if(!VIDAS.hay()) { VIDAS.sinVidas();return false; }
        VIDAS.cancelAttempt(e.lifeId);
        startLevel(e.n,true,e.L,'av',true);const g=G;request.game=g;
        Object.assign(g,clone(e.snap),{resumeId:e.id,lock:new Set(),hist:clone(e.snap.hist||[]),resumeReplay:true,mastery:e.snap.mastery||null});
        if(document.querySelectorAll)document.querySelectorAll('#board>.it, #board>.pt, #board>.float').forEach(el=>el.remove());
        if(typeof els!=='undefined')els.clear();
        VIDAS.enCurso();e.lifeId=g.vidaId;persist(e);
        await new Promise(resolve=>requestAnimationFrame(resolve));
        const active=()=>waiting() && G===g && !g.over && owns(g);
        if(!active())return false;
        // El RAF de startLevel termina de armar el mostrador y reinicia su caja visual.
        // Reponer lo vendido después de ese RAF conserva también el límite de Deshacer.
        g.box=clone(e.snap.box||[]);
        if(typeof CAJA!=='undefined')CAJA.items?.();
        for(const mv of e.pending) {
          const until=Date.now()+LEASE;
          while(active() && (g.lock.size||g.cuenta) && Date.now()<until)await wait(20);
          if(!active() || g.lock.size || g.cuenta)return false;
          const before=g.used;doMove(...mv,'resume');
          if(g.used!==before+1)return false;
          while(active() && g.lock.size && Date.now()<until)await wait(20);
          if(!active() || g.lock.size)return false;
        }
        if(!active())return false;
        g.resumeReplay=false;capture(g);if(typeof DIAG!=='undefined')DIAG.begin(g,true);render(true);scheduleEnd();return true;
      } catch(error) { return false; }
      finally {
        if(continuation===request) {
          continuation=null;
          if(request.game && G===request.game && request.game.resumeReplay && alive(request.game)) {
            park(request.game);
            if(!document.hidden) { request.game.resumeReplay=false;request.game.over=true;offer(()=>PROC.map()); }
          }
          else if(!request.game)releaseClaim(request);
        }
      }
    })();
    return request.promise;
  }
  function offer(next, requested) {
    const e=data();if(!usable(e))return false;
    const busy=locked(e);
    if (!busy && requested === e.n) { void continueGame(); return true; }
    const left=CLOCK.format(Math.ceil(e.L.seconds-e.snap.elapsedMs/1000));
    modal(`<div class="sign"><h1>${busy?'Aventura abierta':'Aventura en pausa'}</h1></div><div class="body"><p>Nivel ${e.n} · ${left} de tiempo restante.</p><p>${busy?'Esta partida está abierta en otra pestaña. Podés continuar allí o volver a comprobar en unos segundos.':'Conservás el tablero, el tiempo y las ayudas. Retomar no cuesta vidas.'}</p><div class="btns"><button class="tag" data-a="close">Volver</button>${busy?'<button class="tag red" id="avResumeAgain">Comprobar</button>':'<button class="tag red" id="avResumeContinue">Continuar</button>'}</div></div>`);
    const c=$('#avResumeContinue');if(c)c.onclick=()=>continueGame();
    const a=$('#avResumeAgain');if(a)a.onclick=()=>offer(next,requested);
    return true;
  }
  function keepLife(id) {
    const e=raw(),p=STATE.json(STATE.key('kiosco-proc'),{});
    if(!e||e.lifeId!==id||e.resetAt!==(p?.resetAt||0))return false;
    // El juego anterior no medía segundos y hasta la edición 6 había pedidos.
    // Liberar ese intento sin cobrar una vida al recargar y dejar que Aventura
    // abra el nivel actualizado.
    if((e.schema===1&&e.L?.moves>0&&e.L.seconds==null)||e.L?.goal) {
      Promise.resolve().then(()=>{if(typeof VIDAS!=='undefined')VIDAS.cancelAttempt(id);});
      return true;
    }
    return valid(e);
  }
  function guard(g) {
    if(!alive(g)||!g.resumeId)return true;
    const e=data();if(!e||!usable(e)){displaced(g);return false;}
    if(e.id!==g.resumeId){displaced(g);return false;}
    if(e.owner&&e.owner!==owner){displaced(g);return false;}
    if(!e.owner){e.owner=owner;e.until=Date.now()+LEASE;g.vidaId=null;g.vidaTerminada=false;if(CLOCK.started(g))VIDAS.enCurso();e.lifeId=g.vidaId||null;persist(e);}
    return true;
  }
  addEventListener('pagehide',()=>{if(typeof G!=='undefined')park(G);});
  document.addEventListener('visibilitychange',()=>{if(typeof G==='undefined')return;if(document.hidden){const replay=continuation?.game===G;cancelPending(true);if(!replay)park(G);}else if(G?.resumeReplay)void continueGame();else if(alive(G)&&G.resumeId&&guard(G))scheduleEnd();});
  addEventListener('storage',ev=>{if(ev.key===KEY&&typeof G!=='undefined'&&alive(G)&&G.resumeId&&!owns(G))displaced(G);});
  setInterval(()=>{
    if(typeof G==='undefined'||!alive(G)||!G.resumeId||document.hidden||G.resumeReplay)return;
    const e=data();
    if(!usable(e)||e.id!==G.resumeId||e.owner!==owner)return;
    updateTime(e,G);
    e.until=Date.now()+LEASE;e.lifeId=G.vidaId||e.lifeId;persist(e);
  },5000);
  return {data,valid,legal,capture,beforeMove,clear,park,continue:continueGame,cancelPending,offer,keepLife,owns,guard,key:KEY};
})();
