/* La búsqueda mantiene la velocidad de referencia de la edición 5 para que cada
   semilla conserve la distribución y la ruta, incluso en el Diario. El reloj
   jugable se calcula aparte con la distribución empírica de intervalos. */
function decisionSeconds(shelves) {
  return shelves <= 6 ? 1.85 : shelves <= 9 ? 1.85 + (shelves - 6) * .38 / 3 :
    shelves <= 15 ? 2.23 + (shelves - 9) * .66 / 6 : 2.89 + (shelves - 15) * .04;
}

// Cotas de paso de un pliego entero en un modelo de cinta de 9 segundos.
// El recorrido se prueba cada cuarto de segundo de fase inicial.
function rotationWindow(level, route, pace) {
  const round = x => +x.toFixed(2);
  const fixed = level.cols * level.rows;
  const start = 1 / (level.cols + 2), end = level.cols / (level.cols + 2);
  const raw = pace * (route.length - 1);
  if (!level.belt) return {baseline:round(raw), slowest:round(raw), secondsWaiting:0};
  let worst = 0;
  for (let phase=0; phase < 9; phase += .25) {
    let elapsed = 0;
    for (const [a,,b] of route) {
      const i = Math.max(a,b);
      if (i >= fixed) {
        const position = ((i - fixed)/level.belt + (phase+elapsed)/9) % 1;
        if (position < start || position > end) elapsed += 9 * ((1+start-position)%1);
      }
      elapsed += pace;
    }
    worst = Math.max(worst,elapsed-pace);
  }
  return { baseline:round(raw), slowest:round(worst), secondsWaiting:round(worst-raw) };
}

function layoutScore(level, route, sampleP80 = 0, n = 0, fastest = 0) {
  const pace = decisionSeconds(level.shelves.length);
  const beltVisits = route.filter(([a,,b]) => Math.max(a,b) >= level.rows * level.cols).length;
  const work = Math.max(0, route.length - 1) * pace + (sampleP80 ? Math.min(9, beltVisits) : beltVisits * 1.5)
    + (level.wrap?.length || 0) * 2;
  const worstPhase = beltVisits ? rotationWindow(level,route,pace).slowest : 0;
  const margin = n >= 78 ? 1.17 : n >= 71 ? 1.25 : 1.35;
  // El piso permite repetir una ruta conocida al ritmo medio y obtener 3 estrellas.
  return 5 * Math.ceil(Math.max(40, 8 + margin * sampleP80, (Math.max(work,fastest,worstPhase) + 3) / .65) / 5);
}

/* MUESTRA INICIO */
const INTERVALS_MS = [
  [530,540,560,690,690,760,920,930,950,1010,1050,1070,1210,1220,1300,1380,1480,1520,1570,1570,1650,1660,1790,1810,1840,1950,2160,2260,2340,2370,3550,6850],
  [310,370,400,470,490,520,660,710,720,930,1110,1550,1620,1620,1740,1750,2020,2470,4740],
  [380,400,400,420,430,440,470,470,470,470,480,490,500,510,510,520,530,550,570,570,580,600,600,610,610,620,640,640,640,650,660,660,670,680,690,690,690,700,700,710,710,720,720,740,750,770,780,790,800,840,840,860,860,860,860,870,880,890,930,960,970,980,1050,1070,1080,1130,1230,1230,1240,1250,1260,1350,1360,1400,1400,1420,1530,1850,2070,2770],
  [360,420,470,500,510,550,560,580,630,670,700,790,820,830,840,880,1260,1290,1370,1440,1520,1840,1890],
  [490,640,670,730,740,760,850,890,900,950,960,1010,1050,1110,1140,1160,1210,1240,1250,1290,1300,1300,1340,1390,1490,1520,1530,1580,1610,1680,1740,1840,1900,1900,1910,1950,1980,2140,2150,2150,2210,2250,2300,2320,2460,2470,2540,2610,2640,2670,2800,3030,3230,3240,3290,3580,3640,3710,4030,4040,4100,4280,4390,4820,5330,5370,5420,5480,5750,5800,7300,7920,7990,15280,18140,19070],
  [420,420,440,440,460,470,480,480,500,510,520,530,550,560,650,660,660,700,710,710,730,740,780,820,840,980,1010,1020,1040,1850,1960,2250,2300,3020,3160,3170,4310,5190,9080,9140,10480,16630,22040,25130],
  [360,390,450,510,520,530,540,550,550,550,590,600,640,660,670,670,670,680,680,720,730,730,740,770,770,770,810,820,830,850,850,880,890,900,900,910,910,920,930,960,990,1000,1090,1090,1160,1160,1200,1220,1270,1270,1310,1380,1390,1450,1460,1470,1550,1590,1750,1760,1790,1830,1850,1880,1920,1970,2030,2090,2120,2160,2230,2280,2290,2440,2450,2750,3210,3350,3370,4180,6020],
  [310,360,460,460,470,470,480,480,490,500,610,620,620,630,630,630,670,690,700,770,780,810,820,860,1510,1530,1720,1770,1840,1900,1980,2190,2230,2230,2850,3280],
  [370,850,850,900,960,1060,1060,1100,1120,1150,1170,1200,1210,1240,1250,1270,1270,1280,1280,1290,1430,1430,1440,1450,1570,1650,1670,1770,1810,1870,1900,1930,1950,1950,1960,2010,2040,2100,2140,2160,2160,2200,2260,2280,2300,2320,2320,2370,2380,2480,2660,2730,2730,2750,2750,2970,3120,3170,3190,3250,3250,3560,3570,3630,3690,3750,3780,3890,3930,4050,4190,4220,4490,4770,4840,4850,5170,5210,5250,5310,5400,5420,5460,5650,5670,5800,6030,6100,6520,6790,6810,6870,6950,6970,7370,7520,7740,7860,8150,8200,8970,9000,9170,9310,9460,9970,12650,13360,16140,16700,17780,19330,45450],
  [300,310,350,360,370,370,370,390,390,420,430,450,460,510,510,550,550,580,620,620,620,670,670,680,750,840,850,860,860,910,940,940,1110,1150,1260,1300,1300,1350,1410,1660,1720,1910,1960,2210,2430,2500,2950,3650,3800,3810,3820,3850,4630,5510,7430,9280,18090],
  [430,520,570,570,590,610,640,650,650,670,680,680,700,710,730,740,740,740,770,770,770,840,860,870,870,880,930,930,930,960,1010,1020,1070,1080,1100,1140,1350,1390,1410,1430,1500,1520,1540,1560,1580,1650,1790,1810,1890,2010,2060,2090,2260,2470,2500,2600,2630,2920,3060,3120,3170,3420,3610,3690,4070,4100,4580,4840,4860,5060,5410,5690,6220,6410,6830,6930,7440,8160,10580,12610],
  [340,380,380,400,480,530,540,560,560,570,590,600,600,600,620,640,650,650,770,800,860,880,940,970,1140,1440,1650,1750,1880,2440,3320,4570,4620,7050],
  [510,620,630,700,710,790,800,810,810,830,940,1090,1110,1140,1230,1250,1250,1330,1410,1410,1420,1560,1620,1670,1670,1820,1930,1970,2190,2240,2510,2730,2850,2880,2910,2920,2940,2980,3020,3020,3100,3230,3230,3260,3260,3260,3260,3330,3340,3520,3530,3540,3630,3640,3670,3870,3910,4000,4110,4130,4180,4280,4570,4660,4730,4810,5030,5170,5170,5190,5300,5320,5380,5420,5550,5580,5680,5750,5780,5830,5880,6290,6560,6670,7110,7810,8000,8300,8320,9280,9320,9950,10420,10430,11050,11200,11550,11900,12320,12330,13090,15240,15800,17880,23140,24190,24720,30250,35020,47830],
  [400,420,440,480,530,610,810,810,900,970,1310,1540,1550,1780,2530,2970,3540,4070,4150,4350,5830,10620,15940,20590],
  [550,560,560,680,740,750,820,820,850,890,890,900,910,910,960,1060,1080,1080,1090,1150,1340,1390,1440,1460,1500,1510,1600,1610,1610,2670,2840,2960,3110,3430,3540,4120,4210,4550,5050,5090,7060,7770,16480],
  [330,400,470,540,590,590,660,660,700,830,870,950,1380,1550,1740,11840]
];
/* MUESTRA FIN */

// Cada tramo corresponde al intervalo que termina en una colocación. Desde el
// 22/12/2026 el reloj corre apenas se ve la góndola: la primera también lleva
// un tramo, estimado con los mismos intervalos (no hay mediciones propias).
// El frente incluye los estantes ya abiertos. La cinta se evalúa según la fase del ensayo.
function routeProfile(KE, level, route) {
  const {cols,rows}=level, fixed=cols*rows, belt=level.belt||0;
  const s=KE.clone({cols,rows,sh:level.shelves,m:0,g:0});
  const steps=[];
  let last=-1, sold=false;
  for(const [a,k,b,j] of route) {
    const target=s.sh[b].f.slice();
    target[j]=s.sh[a].f[k];
    const sale=!!KE.sale(target), reuse=last>=0 && (a===last || b===last);
    {
      let front=0;
      const moving=[];
      for(let i=0;i<s.sh.length;i++) {
        const count=KE.isOpen(s,i)?KE.cnt(s.sh[i].f):0;
        if(i<fixed) front+=count; else moving.push(count);
      }
      steps.push({front,moving,cart:Math.max(a,b)-fixed,lock:sold&&reuse?720:0,kind:2*sale+Number(reuse)});
    }
    KE.move(s,a,k,b,j);
    last=b;sold=sale;
  }
  if(!KE.solved(s))throw Error('Trayecto incompleto');
  return {steps,belt,enter:1/(cols+2),exit:cols/(cols+2)};
}

// Remuestreo condicional de tiempos entre jugadas. No usa el reloj del equipo.
// Las demoras y el ritmo extra se reservan para los ensayos de sensibilidad.
function sampleClock(profile,seed,phase,scale=1,extraMs=0,perItemMs=0) {
  let ms=0;
  const {steps,belt,enter,exit}=profile;
  for(const step of steps) {
    let visible=step.front;
    for(let i=0;i<belt;i++) {
      const p=(i/belt+phase+ms/9000)%1;
      if(p>=enter && p<=exit)visible+=step.moving[i];
    }
    const band=Math.min(3,Math.max(0,Math.floor((visible-1)/10)));
    const pool=INTERVALS_MS[4*band+step.kind];
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const interval=pool[Math.floor(pool.length*(seed/4294967296))];
    ms+=Math.max(step.lock,interval*scale+extraMs+Math.max(0,visible-40)*perItemMs);
    if(step.cart>=0) {
      const p=(step.cart/belt+phase+ms/9000)%1;
      if(p<enter || p>exit)ms+=9000*((1+enter-p)%1);
    }
  }
  return Math.round(ms)/1000;
}

// Las metas se anclan a la base definitiva, nunca al tiempo de ayuda.
function rewardClock(timing,base) {
  const s3=Math.max(Math.floor(.55*base),Math.ceil(timing.p50),Math.ceil(timing.reference+1));
  const s2=Math.min(Math.floor(.90*base),Math.max(Math.floor(.78*base),Math.ceil(timing.p80),s3+1));
  return {base,s3,s2};
}

// Reloj ajustado (edición 11 y Diario v4). El 23/12/2026 una persona con práctica ganó el
// nivel 12 en 68 s: 0,55 de los intervalos históricos. La espera de la cinta no se acorta.
const BRISK_PACE=.55;
// Cuánto dura el reloj frente a esa partida: amplio al aprender y cada vez más justo.
function briskSlack(n) {
  const points=[[1,2.4],[5,2.2],[12,1.75],[30,1.6],[80,1.45]];
  const i=Math.max(1,points.findIndex(([to])=>n<=to)), [a,x]=points[i-1], [b,y]=points[i];
  return x+(y-x)*(n-a)/(b-a);
}
const briskOnly=(timing,slack)=>5*Math.ceil(Math.max(40,timing.quick*slack,timing.quickReference*1.25)/5);
// Edición 12: el punto medio entre el reloj de referencia (sobraba) y el de esa partida (no alcanzaba).
const briskSeconds=(timing,slack)=>5*Math.round((timing.seconds+briskOnly(timing,slack))/10);
// Tres estrellas: el punto medio entre la meta de referencia y el ritmo de esa partida. Siempre
// alcanza para la ruta comprobada con la peor espera de la cinta. Dos queda a mitad de camino.
function briskGoals(timing,base) {
  const near=Math.max(1.1*timing.quick,timing.quickReference);
  const s3=Math.min(Math.floor(.8*base),Math.max(Math.floor(.55*base),Math.ceil((near+rewardClock(timing,timing.seconds).s3)/2),Math.ceil(timing.quickReference)));
  return {base,s3,s2:Math.floor((s3+base)/2)};
}

function estimateClock(KE,level,runs,seed) {
  const times=[],slower=[],brisk=[];
  for(let i=0;i<runs.length;i++) {
    const profile=routeProfile(KE,level,runs[i].path);
    for(let f=0;f<36;f++) {
      const draw=(seed ^ Math.imul(36*i+f+1,0x9e3779b1))>>>0;
      times.push(sampleClock(profile,draw,f/36));
      brisk.push(sampleClock(profile,draw,f/36,BRISK_PACE));
      // Escenario de sensibilidad. Un gesto adicional de duración mediana
      // y una pendiente explícita fuera del rango observado, sobre 40 piezas.
      slower.push(sampleClock(profile,draw,f/36,1,271,25));
    }
  }
  times.sort((a,b)=>a-b);slower.sort((a,b)=>a-b);brisk.sort((a,b)=>a-b);
  const q=p=>times[Math.ceil(times.length*p)-1];
  const p50=q(.5),p80=q(.8),p90=q(.9),p95=q(.95);
  // Margen de diseño sobre intentos completos. Proteger además la ruta
  // comprobada bajo los 36 desfases con los que se generó la composición.
  const n=level.n||0;
  // Con lo de atrás a la vista (edición 10) se busca menos: 1,3 alcanza y el reloj vuelve a pesar.
  // El Diario conserva su margen.
  const margin=n>0?1.3:1.12;
  const pace=decisionSeconds(level.shelves.length);
  const reference=+(rotationWindow(level,runs[0].path,pace).slowest+pace).toFixed(2);
  const slow80=slower[Math.ceil(.8*slower.length)-1];
  // Los niveles 16 a 18 son los tres primeros tableros para aprender la rotativa.
  // Se reserva una vuelta de observación, aparte de las esperas de cada ruta.
  const learning=level.belt && n>=16 && n<=18 ? 9 : 0;
  const seconds=5*Math.ceil((Math.max(40,p90*margin+3,slow80+3,(reference+2)/.65,Math.ceil(p50)/.72)+learning)/5);
  return {seconds,p50,p80,p90,p95,slow80,samples:times.length,reference,quick:brisk[Math.ceil(.5*brisk.length)-1],
    quickReference:rotationWindow(level,runs[0].path,pace*BRISK_PACE).slowest};
}

/* Autocontenida para usar también desde el Worker de pistas. La elección sólo
   consulta frentes visibles y la existencia de una reserva. La simulación del
   motor descubre las piezas cuando corresponde. Una búsqueda agotada es null,
   nunca una prueba de que el tablero sea imposible. */
function visibleRoute(KE, state, wrapped, seed, options = {}) {
  const s = KE.clone(state), fixed = s.rows * s.cols, belt = s.sh.length - fixed;
  const mask = s.sh.map((_, i) => wrapped?.[i]?.slice() || [false,false,false]);
  const path = [], sales = [], strategy = seed % 3, pace = options.pace || 2.5;
  const rand = () => {
    seed = seed + 0x6D2B79F5 | 0;
    let v = Math.imul(seed ^ seed >>> 15, 1 | seed);
    v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v;
    return ((v ^ v >>> 14) >>> 0) / 4294967296;
  };
  const phase = rand(), recent = [];
  let wait = 0, seconds = 0, skipped = 0;
  s.onSale = (i, t) => {
    sales.push(t + '@' + i);
    for (const j of KE.near(s,i)) mask[j].fill(false);
  };
  // Modelo conservador de una vuelta de 9 s. Nunca exige que coincidan dos pliegos.
  function onScreen(i) {
    if (!path.length && options.visible) return options.visible[i]?.some(Boolean);
    if (i < fixed) return true;
    if (!path.length && !options.resume) return false;
    const pos = ((i - fixed) / belt + phase + seconds / 9) % 1;
    return pos >= 1 / (s.cols + 2) && pos <= s.cols / (s.cols + 2);
  }
  // Un tope de trabajo protege el Worker ante ciclos en una política concreta.
  const limit = 10 + 3 * KE.itemsLeft(s);
  while (!KE.solved(s) && path.length < limit) {
    const opening = !path.length && options.visible;
    const available = [], counts = Object.create(null);
    for (let i = 0; i < s.sh.length; i++) {
      if (!KE.isOpen(s,i) || !onScreen(i)) continue;
      const x = s.sh[i], row = x.f.map((t,k) => mask[i][k] || (opening && !opening[i]?.[k]) ? '?' : t);
      const n = KE.cnt(row), free = row.indexOf(null);
      for (const t of row) if (t && t !== '?') counts[t] = (counts[t] || 0) + 1;
      available.push({ i, row, n, free, back: !!x.b.length, wrapped: row.includes('?'), near: 0 });
    }
    if (wrapped || options.boxes) for (const b of available) {
      for (const i of KE.near(s,b.i)) if (KE.isOpen(s,i) && onScreen(i) &&
          (mask[i].some(Boolean) || s.sh[i].f.includes(KE.BOX))) b.near++;
    }
    let best = null, high = -Infinity;
    for (const from of available) {
      const a = from.i;
      for (let k = 0; k < 3; k++) {
        const t = from.row[k];
        if (!t || t === '?' || t === KE.BOX || t === KE.WILD || from.row.indexOf(t) !== k) continue;
        const [u,v] = [from.row[(k+1)%3],from.row[(k+2)%3]];
        const pairBehind = u && v && u !== '?' && v !== '?' && u !== KE.BOX && v !== KE.BOX &&
          (u === v || u === KE.WILD || v === KE.WILD);
        let base = (pairBehind ? 46 : 0) + (from.back ? (strategy === 1 ? 12 : 6) : 0);
        if (from.n === 1 && from.back) base += 24;
        if (u === t || v === t || u === KE.WILD || v === KE.WILD) base -= 48;
        for (const to of available) {
          const b = to.i;
          if (a === b || to.free < 0 || to.wrapped || (a >= fixed && b >= fixed)) continue;
          // Para medir cuellos de botella se puede vetar una decisión completa
          // (producto, origen y destino), incluyendo sus huecos equivalentes.
          if (!path.length && options.avoid && a === options.avoid[0] &&
              b === options.avoid[2] && t === options.avoid[4]) continue;
          let matches = 0, wild = 0;
          for (const item of to.row) { if (item === t) matches++; if (item === KE.WILD) wild++; }
          const sale = matches + wild === 2, pair = matches + wild === 1 && to.n === 1;
          let score = base;
          if (sale) score += 200 + to.near * 48;
          else if (pair) score += 56 + (counts[t] >= 3 ? 20 : 0) + to.near * 15;
          else if (!to.n) score += from.n === 1 && !from.back ? -60 : 5;
          else if (to.n === 2) score -= matches ? 16 : 38;
          if (wild && counts[t] >= 3) score -= 24;
          if (b >= fixed) score -= sale ? 2 : 16;
          if (a >= fixed) score += 5;
          // Evitar ir y volver en vacío. Las tres políticas difieren también en el
          // peso de la proximidad y en cuánto se apartan de la acción más obvia.
          if (recent.some(([item,i]) => t === item && b === i)) score -= 83;
          if (strategy === 2 && a < fixed && b < fixed)
            score -= 2 * (Math.abs(a % s.cols - b % s.cols) + Math.abs(Math.floor(a / s.cols) - Math.floor(b / s.cols)));
          score += rand() * [18, 26, 35][strategy];
          if (score > high) { best = [a,k,b,to.free,t]; high = score; }
        }
      }
    }
    if (belt && (path.length || options.resume) && skipped < 9 && (!best || high < 32)) {
      wait += .5; skipped += .5; seconds += .5; continue;
    }
    if (!best) return null;
    skipped = 0;
    const [a,k,b,slot,t] = best, previous = sales.length;
    KE.move(s,a,k,b,slot);
    if (sales.length > previous) recent.length = 0;
    else { recent.push([t,a]); if (recent.length > 5) recent.shift(); }
    path.push(best);
    if (!KE.solved(s)) seconds += pace;
  }
  return KE.solved(s) && path.length ? { path, seconds, wait, firstSale: sales[0], strategy } : null;
}

// Múltiples políticas deben poder vender primero en lugares o con productos distintos.
function evaluateBoard(KE, state, wrap, seed, trials) {
  const mask = state.sh.map(() => [false,false,false]), successes = [];
  for (const [i,layer,slot] of wrap) {
    if (layer !== 0) throw Error('Los paquetes del generador deben empezar a la vista.');
    mask[i][slot] = true;
  }
  const pace = decisionSeconds(state.sh.length), openings = new Set(), sales = new Set();
  const required = Math.ceil(trials * .8);
  for (let j = 0; j < trials; j++) {
    const run = visibleRoute(KE, state, mask, (seed + j * 7919) >>> 0, {pace});
    if (run) {
      const [a,,b,,t] = run.path[0];
      openings.add(a + '/' + t + '/' + b); sales.add(run.firstSale);
      successes.push(run);
    }
    if (successes.length + trials - 1 - j < required) return null;
  }
  if (openings.size < 2 || sales.size < 2) return null;
  successes.sort((a,b) => a.seconds - b.seconds);
  const p80 = successes[Math.ceil(successes.length * .8)-1].seconds;
  return { solution: successes[0].path, successes, p80, openings: openings.size, firstSales: sales.size };
}

/* q.groups permite más tríos que tipos de producto. q.types sigue designando
   el tamaño del surtido. q.deep pide estantes con dos filas de productos atrás. */
function procGen(KE, q) {
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const S = q.cols * q.rows, NB = q.belt || 0, ALL = S + NB;
  if (!Number.isInteger(S) || q.cols < 1 || q.cols > 3 || q.rows < 1 || q.rows + !!NB > 8 ||
      ALL > 26 || !q.types || q.types > q.pool.length) return null;
  function build(r) {
    // mercadería: 3 de cada tipo
    let pool = q.pool.slice(0, q.types).flatMap(t => [t, t, t]);
    const repeats = q.pool.slice(0,q.types);
    for (let j = 0; repeats.length && pool.length < 3 * q.groups; j++)
      pool.push(...Array(3).fill(repeats[j % repeats.length]));
    // caramelos: reemplazan 1 de 3 productos de otros tipos
    const wildT = shuffle(q.pool.slice(0, q.types), r).slice(0, q.wild || 0);
    wildT.forEach(t => { pool.splice(pool.indexOf(t), 1, KE.WILD); });
    pool = shuffle(pool, r);
    const boxes = q.boxes || 0;
    const sh = Array.from({ length: ALL }, (_, i) => ({ f: [null, null, null], b: [], k: 0 }));
    // pliegos: hasta 2 productos cada uno. Desde el 11/12/2026 (feedback: la rotativa era un estante "gratis" para descargar)
    // algunos pliegos traen productos oscuros atrás, como los estantes: un pliego con algo atrás tiene 1 o 2 adelante.
    let p = 0;
    const conAtras = q.beltBack ? Math.min(NB, Math.floor(pool.length / 9)) : 0;
    for (let i = S; i < ALL; i++) {
      const atras = i - S < conAtras, n = 1 + Math.floor(r() * 2);
      for (let s = 0; s < n && p < pool.length; s++) sh[i].f[s] = pool[p++];
      if (atras && pool.length - p >= 2) { const row = [null, null, null]; shuffle([0, 1, 2], r).slice(0, 2).forEach(k => { row[k] = pool[p++]; }); sh[i].b.push(row); }
    }
    const frontN = Math.min(pool.length - p, 3 * S - q.free - boxes);
    if (frontN < 0) return null;
    for (const sl of shuffle([...Array(3 * S).keys()], r).slice(0, frontN)) sh[Math.floor(sl / 3)].f[sl % 3] = pool[p++];
    const rest = pool.slice(p);
    let guard = 0;
    // El Diario no pide q.deep. Sin él no se consume azar y sus tableros no cambian.
    if (q.deep) {
      const chosen = shuffle(sh.slice(0, S).filter(x => KE.cnt(x.f) > 0), r).slice(0, q.deep);
      if (chosen.length < q.deep || rest.length < 4 * q.deep) return null;
      for (let layer = 0; layer < 2; layer++) for (const x of chosen) {
        const row = [null, null, null];
        shuffle([0, 1, 2], r).slice(0, 2).forEach(i => { row[i] = rest.shift(); });
        x.b.push(row);
      }
    }
    while (rest.length && guard++ < 500) {
      const cand = sh.slice(0, S).filter(x => KE.cnt(x.f) > 0 && x.b.length < q.layers - 1);
      if (!cand.length) return null;
      const x = cand[Math.floor(r() * cand.length)], k = Math.min(rest.length, r() < .6 ? 3 : 2), row = [null, null, null];
      shuffle([0, 1, 2], r).slice(0, k).forEach(i => { row[i] = rest.shift(); });
      x.b.push(row);
    }
    if (rest.length || sh.some(x => KE.sale(x.f) || x.b.some(KE.sale))) return null;
    // persianas: en estantes con mercadería
    const withStuff = shuffle([...Array(S).keys()].filter(i => KE.cnt(sh[i].f) > 0), r);
    (q.locks || []).forEach((k, j) => { if (withStuff[j] != null) sh[withStuff[j]].k = k; });
    // cajas: en lugares libres del frente, primero en estantes con mercadería atrás (así tapan lo de atrás)
    if (boxes) {
      const spots = shuffle([...Array(S).keys()].filter(i => !sh[i].k && sh[i].f.includes(null)), r)
        .sort((a, b) => (sh[b].b.length > 0) - (sh[a].b.length > 0));
      let put = 0;
      for (const i of spots) { if (put >= boxes) break; sh[i].f[sh[i].f.indexOf(null)] = KE.BOX; put++; }
      if (put < boxes) return null;
    }
    // Sólo se envuelven productos a la vista. Nunca hace falta adivinar su contenido.
    const wrap = [];
    if (q.wraps) {
      const cand = [];
      for (let i = 0; i < S; i++) {
        sh[i].f.forEach((t, s) => t && t !== KE.BOX && t !== KE.WILD && cand.push([i, 0, s]));
      }
      wrap.push(...shuffle(cand, r).slice(0, q.wraps));
      if (wrap.length !== q.wraps) return null;
    }
    const s = { m: 0, g: 0, cols: q.cols, rows: q.rows, goal: null, sh };
    if (KE.stuck(s)) return null;
    return { s, wrap };
  }
  for (let at = 0; at < (q.attempts || 48); at++) {
    const seed = (q.seed + at * 7919) >>> 0;
    const b = build(rng(seed)); if (!b) continue;
    const result = evaluateBoard(KE,b.s,b.wrap,seed,q.trials || 9);
    if (!result || result.solution.length < Math.max(q.minSteps || 0, q.types * (q.minRatio || 0))) continue;
    const fastest = result.successes[0].seconds;
    const layout = layoutScore({shelves:b.s.sh, rows:q.rows, cols:q.cols, wrap:b.wrap, belt:NB},
      result.solution,result.p80,q.n,fastest);
    if (q.maxClock && layout > q.maxClock) continue;
    const timing = estimateClock(KE,{n:q.n,cols:q.cols,rows:q.rows,shelves:b.s.sh,goal:b.s.goal,belt:NB,wrap:b.wrap},
      result.successes,seed);
    if (timing.seconds > (q.maxSeconds || Infinity) || timing.seconds < (q.minSeconds || 0)) continue;
    // El reloj de referencia de arriba elige el tablero. Con q.brisk se juega con el ajustado.
    const seconds = q.brisk ? briskSeconds(timing,q.brisk) : timing.seconds;
    const sh = b.s.sh.map((x, i) => i >= S ? Object.assign(x, { belt: true }) : x);
    return { sh, par: result.solution.length, wrap: b.wrap, belt: NB, goal: b.s.goal,
      seed, seconds, timing, rewardClock:q.brisk ? briskGoals(timing,seconds) : rewardClock(timing,seconds), solution: result.solution, p80:timing.p80, ...(q.audit ? { audit: result } : {}) };
  }
  return null;
}

if (typeof module !== 'undefined' && module.exports)
  module.exports = { procGen, evaluateBoard, visibleRoute, estimateClock, decisionSeconds, rotationWindow, routeProfile, sampleClock, rewardClock, BRISK_PACE, briskSlack, briskSeconds, briskGoals, bands:INTERVALS_MS };

