'use strict';
// Verificación sin azar para Boedo. No usar la poda heurística del generador
// ni asumir que la ruta guardada o el valor par son óptimos.
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const KE = require('../src/engine.js');

function initial(level) {
  if (!level || level.goal || level.wrap?.length || level.belt || level.mech || level.mechs?.length ||
      !Array.isArray(level.shelves) || level.shelves.length < 1 || level.shelves.length > 12 ||
      level.cols * level.rows !== level.shelves.length) return null;
  const counts = new Map();
  for (const shelf of level.shelves) {
    if (!shelf || shelf.k || shelf.belt || !Array.isArray(shelf.b) || shelf.b.length > 2) return null;
    for (const row of [shelf.f, ...shelf.b]) {
      if (!Array.isArray(row) || row.length !== 3) return null;
      for (const t of row) {
        if (t === null) continue;
        if (typeof t !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(t) || t === KE.BOX || t === KE.WILD) return null;
        counts.set(t,(counts.get(t)||0)+1);
      }
    }
    if (KE.sale(shelf.f) || (!KE.cnt(shelf.f) && shelf.b.length)) return null;
  }
  // El certificado cubre sólo el caso de un trío por tipo.
  if ([...counts.values()].some(n => n !== 3)) return null;
  return {m:0, g:0, cols:level.cols, rows:level.rows, sh:level.shelves};
}

// Con tres copias, las que no se tocan al resolver deben estar juntas en
// alguna fila actual. Vaciar el frente trae otra fila entera, sin fusionarla.
// Cada acción sólo traslada un tipo, por lo que las cotas se pueden sumar.
function lowerBound(s) {
  const best = new Map();
  for (const shelf of s.sh) {
    const layers = [shelf.f,...shelf.b];
    for (let i=0;i<layers.length;i++) {
      const row = layers[i];
      for (const t of row) if (t !== null) {
        const n = (row[0]===t)+(row[1]===t)+(row[2]===t);
        // Si el par tapa su tercera copia, para poder liberarla se deben
        // trasladar ambas piezas. Sólo la copia de atrás puede quedarse.
        if (n===2 && layers.slice(i+1).some(back=>back.includes(t))) continue;
        if (n > (best.get(t)||0)) best.set(t,n);
      }
    }
  }
  let h = 0;
  for (const n of best.values()) h += 3-n;
  return h;
}

// Los huecos de un mismo estante son intercambiables. La posición de las
// reservas se conserva. Sólo sin cajas ni pliegos se pueden permutar estantes.
const rowKey = row => row.filter(Boolean).sort().join(',');
const key = s => s.sh.map(x => [x.f,...x.b].map(rowKey).join('/')).sort().join(';');

function choices(s) {
  const list = [];
  s.sh.forEach(({f},a) => f.forEach((t,sa) => {
    if (t === null || f.indexOf(t)!==sa) return;
    s.sh.forEach(({f:dest},b) => {
      if (a===b) return;
      const sb = dest.indexOf(null);
      if (sb<0) return;
      const matches = (dest[0]===t)+(dest[1]===t)+(dest[2]===t);
      list.push({t,mv:[a,sa,b,sb],matches});
    });
  }));
  // Ordenar para encontrar testigos antes. También se prueban los traslados
  // sin coincidencia cuando el margen permite hacerlos.
  return list.sort((a,b)=>b.matches-a.matches);
}

function verify(level, {maxStates=50000, maxMs=2500, maxDepth=40}={}) {
  const s0 = initial(level), n = level?.n ?? null;
  if (!s0) return {n,estado:'sin certificar',motivo:'fuera del caso simple de Boedo'};
  const stop = Symbol('límite'), deadline = performance.now()+maxMs;
  const cache = new Map();
  const h0 = lowerBound(s0), first = choices(s0);
  const base = {n,cotaInferior:h0,aperturasLegales:first.length};
  if (!first.length && !KE.solved(s0))
    return {...base,estado:'imposible',motivo:'tablero no resuelto sin ninguna acción legal'};

  // Factibilidad con profundidad acotada. Guardamos sólo pruebas completas.
  // Un fracaso con d acciones descarta cualquier presupuesto menor. Un éxito
  // garantiza también cualquier presupuesto mayor. Un ciclo consume profundidad.
  const path = [];
  function can(s, remaining) {
    if (performance.now() >= deadline) throw stop;
    if (KE.solved(s)) return true;
    if (remaining<=0) return false;
    const k = key(s);
    let entry = cache.get(k);
    if (!entry) {
      if (cache.size >= maxStates) throw stop;
      const h = lowerBound(s);
      entry = {h, failed:h-1, possible:Infinity};
      cache.set(k,entry);
    }
    if (entry.failed >= remaining) return false;
    if (entry.possible <= remaining) return true;
    for (const {mv,matches} of choices(s)) {
      // Sin margen, cada paso debe reducir la cota. Mover a una fila sin
      // copias del producto jamás aumenta su mayor grupo.
      if (remaining===entry.h && !matches) continue;
      path.push(mv);
      if (can(KE.move(KE.clone(s),...mv),remaining-1)) {
        entry.possible = Math.min(entry.possible,remaining);
        return true;
      }
      path.pop();
    }
    entry.failed = Math.max(entry.failed,remaining);
    return false;
  }

  try {
    let minimo = h0;
    while (minimo <= maxDepth && !can(s0,minimo)) minimo++;
    if (minimo>maxDepth) throw stop;
    // Antes de este primer éxito nunca se leyó una ruta ganadora de la caché.
    const ruta = path.slice();
    if (ruta.length!==minimo || !KE.solved(ruta.reduce((s,mv)=>KE.move(s,...mv), KE.clone(s0))))
      throw Error('El testigo no coincide con el motor en el nivel '+n);
    const aperturas = first.map(({mv,t}) => {
      const next = KE.move(KE.clone(s0),...mv);
      path.length=0;
      const extra = can(next,minimo-1) ? 0 : can(next,minimo) ? 1 : null;
      return {producto:t,origen:mv[0],destino:mv[2],extra};
    });
    const optimas = aperturas.filter(a=>a.extra===0).length;
    const unaExtra = aperturas.filter(a=>a.extra===1).length;
    return {...base,estado:'certificado',minimo,aperturasOptimas:optimas,aperturasUnaExtra:unaExtra,
      aperturasConMargen:optimas+unaExtra, estados:cache.size,ruta,aperturas};
  } catch (err) {
    if (err!==stop) throw err;
    return {...base,estado:'sin certificar',estados:cache.size,motivo:'límite de tiempo, profundidad o estados'};
  }
}

if (require.main===module) {
  const campaign = require('../src/campaign.js');
  const niveles = Array.from({length:3},(_,i)=>verify(campaign.get(i+1),{maxMs:20000,maxStates:400000}));
  const report = {
    barrio:'Boedo, niveles 1 a 3',campaña:campaign.version,
    metodo:'Búsqueda exacta por profundidad creciente. La cota inicial suma por producto tres menos su mayor grupo en una misma fila que no tape su tercera copia. Se usa el motor real para cada transición.',
    alcance:'Las acciones miden traslados, sin estimar segundos de una persona. Solo se declararon imposibles los tableros sin aperturas legales y sin resolver.',
    lectura:'Índices desde cero. Ruta en orden de estante y casilla de origen, estante y casilla de destino. Una apertura cuenta una vez por producto, origen y destino. Extra 0 es óptima, 1 necesita una acción más y null queda fuera del margen sin afirmar imposibilidad.',
    niveles
  };
  const out = path.resolve(__dirname,'../../pruebas/ritmo/minimos.json');
  fs.mkdirSync(path.dirname(out),{recursive:true});
  fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  console.table(niveles.map(({ruta,aperturas,...row})=>row));
}
module.exports = {verify};
