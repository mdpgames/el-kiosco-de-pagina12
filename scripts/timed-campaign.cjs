'use strict';
/* Fuente reproducible de los 80 tableros prearmados. No hay búsqueda de
   niveles de Aventura en el navegador. El Diario usa el mismo procGen. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const KE = require('../src/engine.js');
const { procGen, evaluateBoard, estimateClock, briskSlack, briskSeconds, briskGoals } = require('../src/generator.js');
const products = ['diario','radio','sifon','alfajor','mate','casete','bondi','pinguino','empanada','ancho',
  'damajuana','pava','chupetin','joystick','vinilo','balero','bombo','pelota','bandoneon','subte','maquina'];
const barrios = ['Boedo','Almagro','San Telmo','Barracas','La Boca','Abasto','Once','Mataderos'];
const roles = ['introducir','practicar','decidir','consolidar','aplicar','respiro','combinar','planificar','desafío','cierre'];
const mechanics = { P:'persiana', E:'envuelto', R:'rotativa', C:'caja', V:'caramelo' };
// Nivel en que se estrena cada mecánica. Desde ahí está en todos los niveles que
// siguen, y desde el 26 conviven las cinco (pedido del equipo, 23/12/2026). La fórmula
// de cada nivel dice cuáles tienen más peso. Las demás llevan la cantidad mínima.
const debut = { P:6, E:11, R:16, C:21, V:26 };
const learned = Object.keys(debut);
const tips = {
  P:'Vendé para abrir las persianas. El número indica cuántas ventas faltan.',
  E:'Vendé junto a los paquetes para abrirlos.',
  R:'Usá los productos de la rotativa cuando pasen por delante.',
  C:'Vendé al lado de las cajas para abrirlas.',
  V:'Llevá dos iguales al estante del caramelo.'
};
const trials = 18;
// Semilla de cada nivel que pasa los controles de timed-audit.cjs (al menos
// 21 de 24 partidas a tiempo y tres salidas alternativas). La busca find-seeds.cjs.
const selectedSeeds = require('./campaign-seeds.json');
// Cada fila indica tríos, obstáculos con más peso y los diez títulos.
const design = [
  [[6,7,8,11,12,14,15,16,17,18], ['','','','','','P','P','P','P','P'],
    'Abrió el kiosco|Detrás del frente|A tiempo|Hacé lugar|Primera tanda|Bajó la persiana|Otra fila|La hora del reparto|El último diario|Boedo en orden'],
  [[19,20,21,22,23,23,23,23,24,25], ['E','E','PE','E','PE','R','R','RP','RE','RPE'],
    'Llegó envuelto en diario|Apertura temprana|La primera llave|Dos por abrir|Una venta más|Arrancó la rotativa|Turno partido|El kiosco de enfrente|Todas arriba|Almagro abre'],
  [[25,25,26,26,27,27,27,28,28,29], ['C','CP','CE','CR','CPE','V','VP','VC','VE','VRP'],
    'Llegó el reparto|Noticias del barrio|Entre pliegues|La otra esquina|Tinta fresca|Vuelto en caramelos|Entre dos puestos|Un paquete más|Edición sorpresa|La feria de San Telmo'],
  [[29,29,30,30,30,30,31,31,31,32], ['P','EC','VP','CE','PEV','C','VE','CP','EPC','VCP'],
    'El mate de la tarde|La vuelta del doce|Primera edición|Cambio de turno|Un diario doblado|Pausa en el puente|La estación del sur|El suplemento|Edición especial|Barracas en marcha'],
  [[32,32,32,33,33,33,33,33,34,34], ['V','PC','CE','VE','CPV','E','VC','PE','ECV','PEC'],
    'Franco de domingo|Un vecino ayuda|En la vereda|Paquetes y cajas|Se abre el depósito|Viento del río|En tránsito|El camión de la tarde|Última descarga|El puerto de La Boca'],
  [[34,34,34,35,35,35,35,36,36,36], ['C','VP','EC','PV','VCE','P','EV','CP','VCP','PEV'],
    'Café en la plaza|Faltan monedas|De a dos|Doble vuelto|El cajón de dulces|Una yapa|Golosinas al paso|El papel de colores|Otra ronda|Abasto de fiesta'],
  [[36,36,37,37,37,37,38,38,38,38], ['P','EV','CP','VE','PEC','V','CE','PV','VCE','PEV'],
    'Depósito lleno|Tres en fondo|Venta por mayor|Mercadería temprana|El bolsón|Un cliente habitual|La vidriera del día|Cola en la vereda|Última llamada|La estación de Once'],
  [[38,38,39,39,39,39,40,40,40,41], ['E','CV','PE','ECP','VPE','C','EPV','VCP','CEP','VCEP'],
    'La feria del barrio|Yapa en caja|La vuelta entera|Se abre la feria|Todo sobre ruedas|El reparto del sábado|Edición limitada|Mercado lleno|La edición del domingo|Mataderos de punta a punta']
];
// Estantes con al menos dos filas atrás. Aparecen en el nivel 8 y crecen por barrio.
// El primer nivel y el respiro llevan uno menos.
function deepShelves(area, k) {
  if (!area) return k < 7 ? 0 : 1;
  return Math.max(1, [0,2,3,3,4,5,6,7][area] + (area === 1 ? k === 9 : k > 6) - (k === 0 || k === 5));
}
// Siempre 3 góndolas a lo ancho (24/12/2026): llenan el celular y cada producto entra bajo el dedo.
// La dificultad suma filas y mecánicas. La rotativa ocupa una fila más: con ella el tope es de 8.
function grid(n) {
  return [3, n <= 3 ? 4 : n <= 5 ? 5 : n <= 10 ? 6 : n <= 15 ? 7 : n <= 18 ? 6 : 7];
}
// Tiempo base buscado. Sube parejo, para que un tablero lento no agrande el reloj
// de todos los que siguen.
const clockTargets = [[1,60],[3,80],[5,130],[10,190],[15,260],[20,330],[30,390],[40,440],[60,490],[80,560]];
function clockRange(n) {
  const i = clockTargets.findIndex(([to]) => n <= to), [b,y] = clockTargets[i], [a,x] = clockTargets[Math.max(0,i-1)];
  const maxSeconds = 5 * Math.round((a === b ? y : x + (y - x) * (n - a) / (b - a)) / 5);
  return n <= 3 ? {} : { maxSeconds, minSeconds: 5 * Math.floor(.7 * maxSeconds / 5) };
}
function spec(n) {
  const area = Math.floor((n - 1) / 10), k = (n - 1) % 10;
  const [sizes, variants, names] = design[area], groups = sizes[k];
  const code = variants[k], known = learned.filter(c => n >= debut[c]), fresh = known.find(c => n === debut[c]);
  const has = c => known.includes(c), strong = c => code.includes(c);
  const belt = has('R') ? 5 : 0;
  const [cols,rows] = grid(n);
  const types = Math.min(products.length, groups);
  const pool = products.map((_,i) => products[(n * 11 + i * 5) % products.length]);
  const locks = !has('P') ? [] : fresh === 'P' ? [1] : !strong('P') || !area ? [2] : k < 7 ? [1,3] : [2,4 + Math.floor(area / 2)];
  const q = {
    n, seed: selectedSeeds[n] || 712000 + n * 100003, cols, rows, types, groups, pool, belt, beltBack: !!belt && fresh !== 'R',
    locks, wraps: !has('E') ? 0 : fresh === 'E' || !strong('E') ? 1 : area < 3 || k < 7 ? 2 : 3,
    wild: !has('V') ? 0 : fresh === 'V' || !strong('V') ? 1 : 2,
    boxes: !has('C') ? 0 : fresh === 'C' || !strong('C') ? 1 : 2,
    deep: deepShelves(area, k),
    free: Math.max(4, Math.round(cols * rows * (k === 0 || k === 5 || fresh ? .92 : .8))),
    layers: n < 6 ? 2 : n < 31 ? 3 : 4, minSteps: Math.floor(groups * 1.59), audit: true, attempts: 300, trials,
    ...clockRange(n)
  };
  const mechs = known.map(c => mechanics[c]);
  const tip = tips[fresh || code[0]] || (n === 1 ? 'Juntá tres productos iguales en un estante.' :
    'Vaciá un frente para descubrir los productos de atrás.');
  const title = names.split('|')[k], role = roles[k];
  const volanta = k === 9 ? 'Cierre de barrio' : k === 0 ? barrios[area] : '';
  return { q, title, role, volanta, tip, mechs };
}
// Las tres primeras composiciones tienen una venta visible en cada lado.
// Se introduce una reserva, luego dos. La validación es la misma del generador.
function firstBoard(n, q) {
  const [A,B,C,D,E,F,G,H] = ['mate','alfajor','sifon','diario','radio','empanada','pelota','chupetin'], _ = null;
  const shelf = (f, rear) => ({f,b:rear?[rear]:[],k:0});
  const sh = [
    [shelf([A,A,_]),shelf([_,B,B]),shelf([C,_,_]), shelf([_,_,A]),shelf([B,_,D]),shelf([_,C,C]),
      shelf([D,_,D]),shelf([_,E,_]),shelf([F,_,_]), shelf([E,_,E]),shelf([_,F,_]),shelf([_,_,F])],
    [shelf([A,A,_],[C,_,C]),shelf([_,B,B]),shelf([D,_,_]), shelf([_,_,A],[E,E,_]),shelf([B,_,D]),shelf([_,F,F]),
      shelf([C,_,_]),shelf([G,_,G]),shelf([_,D,_]), shelf([F,_,_]),shelf([_,G,_]),shelf([E,_,_])],
    [shelf([A,A,_],[C,D,_]),shelf([_,B,B],[_,D,C]),shelf([A,_,_]), shelf([D,_,_],[F,_,F]),shelf([_,C,_]),shelf([B,_,G]),
      shelf([E,E,_],[G,_,G]),shelf([_,H,_]),shelf([F,_,_]), shelf([H,_,_]),shelf([_,_,H]),shelf([_,_,E])]
  ][n-1];
  const audit = evaluateBoard(KE,{sh,cols:q.cols,rows:q.rows,m:0},[],q.seed,trials);
  if (!audit) throw Error('Revisar el nivel '+n);
  return {sh,seed:q.seed,belt:0,wrap:[],goal:null,solution:audit.solution,audit,par:audit.solution.length,p80:audit.p80};
}
function make(n) {
  const { q, ...meta } = spec(n);
  const g = n <= 3 ? firstBoard(n,q) : procGen(KE,q);
  if (!g) throw Error('Sin candidato válido para '+n);
  const level = { n, cols:q.cols, rows:q.rows, ...meta, seed:g.seed,
    shelves:g.sh, goal:g.goal, belt:g.belt, wrap:g.wrap, par:g.par,
    levelId:'av:v12:'+n, campaignVersion:12, rulesVersion:'time-v1', generatorVersion:3, av:12,
    D:+(n / 80).toFixed(3), ...(n <= 10 ? {cal:true,fijo:3} : {}) };
  const timing = g.timing || estimateClock(KE,level,g.audit.successes,q.seed);
  level.seconds = briskSeconds(timing, briskSlack(n));
  level.timingVersion = 2;
  g.audit.timing = timing;
  return {level,solution:g.solution,audit:g.audit};
}
function generate() {
  const all = [];
  for (let n = 1; n <= 80; n++) {
    const record = make(n), {level} = record;
    if (all.length) level.seconds = Math.max(level.seconds, all.at(-1).level.seconds);
    level.rewardClock=briskGoals(record.audit.timing, level.seconds);
    all.push(record);
  }
  return all;
}
function compile(all) {
  const declaration = (name, key) => 'const '+name+' = [\n  '+
    all.map(record => JSON.stringify(record[key])).join(',\n  ')+'\n];\n';
  return '/* Generado con node scripts/timed-campaign.cjs --write. Editar el diseño y regenerar. */\n'+
    declaration('LEVELS','level')+declaration('TIMED_SOLUTIONS','solution')+
    "if (typeof module !== 'undefined' && module.exports) module.exports = { levels: LEVELS, solutions: TIMED_SOLUTIONS };\n";
}
async function main() {
  const all = generate(), source = compile(all), dest = path.join(__dirname,'..','src','levels.js');
  const write = process.argv.includes('--write');
  if (!write) assert.ok(fs.readFileSync(dest,'utf8').replace(/\r\n/g,'\n') === source,
    'Los tableros o rutas difieren de las fuentes. Regenerá con --write.');
  await require('./timed-report.cjs').report(all,trials,barrios);
  if (write) fs.writeFileSync(dest,source);
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { make, spec, generate };
