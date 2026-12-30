/* Recorrido de Aventura. No modifica tableros, vidas ni niveles: resume progreso y
   compara tiempos únicamente para el mismo tablero, base y versión de reglas. */
const JOURNEY = (() => {
  const validKey = key => /^(?:[1-9]|[1-7]\d|80)@\d+$/.test(key);
  const own = (o,k) => Object.prototype.hasOwnProperty.call(o || {},k);
  const escape = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const versionOf = level => Number.isInteger(level?.campaignVersion) ? level.campaignVersion : 0;
  const baseOf = level => level?.baseSeconds || level?.seconds;
  function boardKey(level) {
    const text = JSON.stringify([level.cols,level.rows,level.belt || 0,level.goal || null,level.wrap || [],
      level.shelves.map(x=>[x.f,x.b,x.k || 0,!!x.belt])]);
    let a=2166136261,b=3335557771;
    for (let i=0;i<text.length;i++) { const c=text.charCodeAt(i); a=Math.imul(a^c,16777619); b=Math.imul(b^c,2246822519); }
    return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
  }
  const variantKey = record => `${record.rulesVersion}:${record.par}:${record.baseSeconds}:${record.boardKey}`;
  function validRecord(value) {
    if (!value || !Number.isInteger(value.bestMs) || value.bestMs<0 || !Number.isInteger(value.par) || value.par<0 ||
      !Number.isInteger(value.baseSeconds) || value.baseSeconds<=0 || !/^[a-f0-9]{16}$/.test(value.boardKey || '') ||
      typeof value.rulesVersion!=='string' || !/^[a-z0-9-]{1,50}$/i.test(value.rulesVersion)) return null;
    return { bestMs:value.bestMs,par:value.par,baseSeconds:value.baseSeconds,boardKey:value.boardKey,
      rulesVersion:value.rulesVersion,levelId:typeof value.levelId==='string' ? value.levelId.slice(0,100) : '' };
  }
  function records(input) {
    const out={};
    for (const [key,bucket] of Object.entries(input || {})) {
      if (!validKey(key) || !bucket || typeof bucket!=='object') continue;
      const variants={};
      for (const candidate of Object.values(bucket.variants || {legacy:bucket})) {
        const value=validRecord(candidate); if (!value) continue;
        const id=variantKey(value), previous=variants[id];
        if (!previous || value.bestMs<previous.bestMs) variants[id]=value;
      }
      if (Object.keys(variants).length) out[key]={variants};
    }
    return out;
  }
  function mergeRecords(left,right) {
    const out=records(left);
    for (const [key,bucket] of Object.entries(records(right))) {
      out[key] ||= {variants:{}};
      for (const [id,value] of Object.entries(bucket.variants)) {
        const previous=out[key].variants[id];
        if (!previous || value.bestMs<previous.bestMs) out[key].variants[id]=value;
      }
    }
    return out;
  }
  function attempt(level,used) {
    if (!level?.shelves || !Number.isInteger(used) || used<0 || used>level.seconds*1000) return null;
    return validRecord({bestMs:used,par:level.par || 0,baseSeconds:baseOf(level),boardKey:boardKey(level),
      rulesVersion:level.rulesVersion || 'time-v1',levelId:level.levelId || `av:v${versionOf(level)}:${level.n}`});
  }
  function recordAttempt(input,level,used) {
    const value=attempt(level,used); if (!value) return records(input);
    return mergeRecords(input,{[`${level.n}@${versionOf(level)}`]:{variants:{[variantKey(value)]:value}}});
  }
  const won = (state,n) => own(state.done,n) && [0,1,2,3].includes(state.done[n]) && !state.debugGranted?.[n];
  const knownStars = (state,n) => won(state,n) ? state.done[n] : null;
  function goal(state,n,level,limitsFor) {
    const version=level ? versionOf(level) : state.levelVersions?.[n] ?? 0, key=`${n}@${version}`;
    const recordStars=state.levelRecords?.[key], allRecords=records(state.bestAttempts), bucket=allRecords[key];
    const samePinnedVersion=(state.levelVersions?.[n] ?? 0)===version;
    let stars=[0,1,2,3].includes(recordStars) ? recordStars : samePinnedVersion ? knownStars(state,n) : null;
    const current=level && attempt(level,0), exact=current && bucket?.variants[variantKey(current)];
    if (level && bucket && !exact) stars=null; // Otra base o composición: conserva el pasado sin usarlo como meta de este tablero.
    const rules=level?.rulesVersion || 'time-v1';
    const limits=level && rules==='time-v1' && typeof limitsFor==='function' ? limitsFor(baseOf(level),level) : null;
    const bestMs=exact?.bestMs ?? null;
    if (bestMs!=null && limits) stars=bestMs<=limits.s3*1000 ? 3 : bestMs<=limits.s2*1000 ? 2 : 1;
    const nextStars=stars==null ? 1 : Math.min(3,stars+1);
    const targetMs=limits && stars!==3 ? (nextStars===1 ? level.seconds : limits['s'+nextStars])*1000 : null;
    const msToSave=bestMs!=null && targetMs!=null ? Math.max(0,bestMs-targetMs) : null;
    const seconds = ms => Math.ceil(ms/1000) + ' s';
    let text = bestMs==null ? '' : 'Tu mejor tiempo es de ' + seconds(bestMs) + '. ';
    if (stars===3) text+='Ya ganaste las 3 estrellas.';
    else if (targetMs==null) text+='Volvé a jugar para registrar tu tiempo.';
    else text+='Terminá en ' + seconds(targetMs) + ' o menos para ganar ' + nextStars + (nextStars===1?' estrella.':' estrellas.');
    const historicalStars=knownStars(state,n);
    if (historicalStars!=null && historicalStars!==stars) text=`Mejor histórico: ${historicalStars} ${historicalStars===1?'estrella':'estrellas'}. `+
      `${stars==null?'Este tablero todavía no tiene una marca comparable.':`Este tablero: ${stars} ${stars===1?'estrella':'estrellas'}.`} ${text}`;
    return {n,campaignVersion:version,stars,bestMs,nextStars:stars===3?null:nextStars,targetMs,msToSave,
      rulesVersion:rules,historicalStars,hasRecord:bestMs!=null,canImprove:stars!==3,text};
  }
  function summary(state,barrios,{allowed=()=>true,levelFor=()=>null,limitsFor,objective=()=>''}={}) {
    const levels=Array.from({length:80},(_,i)=>{
      const n=i+1,completed=won(state,n),unlocked=completed || n<=state.n;
      return {n,won:completed,stars:knownStars(state,n),state:completed?'won':n===state.n?'current':unlocked?'available':'closed',
        allowed:!!allowed(n),goal:completed ? goal(state,n,levelFor(n),limitsFor) : null};
    });
    const groups=barrios.map((b,i)=>{
      const list=levels.slice(i*10,i*10+10),wonCount=list.filter(x=>x.won).length;
      const candidates=list.filter(x=>x.won && x.allowed && x.goal.canImprove);
      candidates.sort((a,b)=>(b.goal.hasRecord-a.goal.hasRecord) || (a.stars-b.stars) || a.n-b.n);
      const current=state.n>=b.from && state.n<b.from+10 || state.n>80 && i===7;
      const next=(current && list.find(x=>x.n===state.n)) || list.find(x=>!x.won);
      return {name:b.name,from:b.from,to:b.from+9,index:i,levels:list,won:wonCount,stars:list.reduce((sum,x)=>sum+(x.stars || 0),0),
        current,complete:wonCount===10,nextN:next?.n || null,objective:next ? objective(next.n) : 'Barrio completo. Podés volver a mejorar tus estrellas.',improve:candidates[0] || null};
    });
    const completed=levels.filter(x=>x.won),pending=completed.filter(x=>x.stars<3);
    const candidate=groups.map(x=>x.improve).filter(Boolean).sort((a,b)=>(b.goal.hasRecord-a.goal.hasRecord) || (a.stars-b.stars) || a.n-b.n)[0] || null;
    return {levels,barrios:groups,won:completed.length,stars:completed.reduce((sum,x)=>sum+x.stars,0),
      complete:completed.length===80,current:state.n<=80?state.n:null,pending:pending.length,remaining:80-completed.length,improve:candidate};
  }
  function resultHTML(view,{n,milestone=null}={}) {
    if (n===80) return `<p class="journey-finish">${view.won}/80 niveles ganados.</p>`;
    return milestone ? `<p class="journey-celebrate" role="status">¡Completaste ${escape(milestone.name)}!</p>` : '';
  }
  return Object.freeze({versionOf,baseOf,boardKey,records,mergeRecords,recordAttempt,won,goal,summary,resultHTML,escape});
})();
if (typeof module!=='undefined' && module.exports) module.exports=JOURNEY;
