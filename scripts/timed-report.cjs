'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { check, replay } = require('./timed-audit.cjs');
const { runCalendar } = require('./timed-daily.cjs');

const round = n => +n.toFixed(2);
const sum = (rows,key) => rows.reduce((a,r)=>a+r[key],0);
const number = n => String(n).replace('.',',');
const clock = s => Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const range = (rows,key) => {
  const values=rows.map(r=>r[key]), a=Math.min(...values), b=Math.max(...values);
  return a === b ? String(a) : a+'–'+b;
};

function auditCampaign(all,trials) {
  return all.map(({level,solution,audit}, i) => {
    const { n,seconds } = level;
    assert.equal(n,i+1);
    for (const run of audit.successes) replay(level,run.path);
    const row = check(level,solution), expected = level.rewardClock.s3;
    assert.ok(audit.openings >= 2 && audit.firstSales >= 2 && audit.successes.length >= trials*.8);
    assert.ok(!i || seconds >= all[i-1].level.seconds,'Reloj decreciente en '+n);
    assert.ok(row.time.slowest <= expected,'Revisar las estrellas del nivel '+n);
    assert.equal(row.alt,row.probes.length,'Falta una continuación alternativa en '+n);
    assert.ok(row.inTime >= row.checkTrials*.7,'Poco margen de control en '+n);
    return { ...row, seed:level.seed, mechanics:level.mechs, title:level.title, goal:level.goal,
      ...audit.timing, seconds, p80:round(audit.timing.p80), clockShare:round(audit.timing.p80/seconds*100), witness:solution,
      designTrials:trials, designSolved:audit.successes.length, openings:audit.openings,
      firstSales:audit.firstSales, threeStars:expected, twoStars:level.rewardClock.s2 };
  });
}

function summarize(rows,barrios) {
  return barrios.map((name,i) => {
    const levels=rows.slice(10*i,10*i+10), secs=sum(levels,'seconds'), model=sum(levels,'p80');
    return {name, levels:range(levels,'n'), shelves:range(levels,'shelves'),
      pieces:range(levels,'pieces'), clock:clock(levels[0].seconds)+'–'+clock(levels.at(-1).seconds),
      meanP80:round(model/levels.length), clockShare:round(100*model/secs),
      inTime:sum(levels,'inTime'), simulations:sum(levels,'checkTrials')};
  });
}

function markdown({rows,summary,daily}) {
  const probes=sum(rows,'alt'), exact=rows.filter(r=>r.minimumProven).map(r=>r.n);
  const end=rows.at(-1), start=rows[0];
  const out = [
    '# Aventura y Partida del día a contrarreloj',
    '',
    'La campaña empieza con '+start.shelves+' estantes, '+start.pieces+' productos y '+start.seconds+' segundos. Termina con '+end.shelves+' estantes, '+end.pieces+' productos, '+end.boxes+' cajas y '+clock(end.seconds)+' minutos. El reloj base nunca disminuye.',
    '',
    'El motor validó 80 rutas completas. En '+probes+' puntos de esas rutas se vetó la elección recomendada y se encontró otra continuación que llegó a tiempo. El control a velocidad fija completó '+sum(rows,'inTime')+' de '+sum(rows,'checkTrials')+' simulaciones a tiempo. El nivel con menos éxitos en ese control tuvo '+Math.min(...rows.map(r=>r.inTime))+' de 24. Son resultados del simulador. Falta medir cómo juega la gente esta nueva campaña.',
    '',
    '## Tiempo y carga por barrio',
    '',
    'P80 es el tiempo en que termina el 80 % de las reproducciones de las rutas de diseño resueltas, remuestreando intervalos históricos. La columna Control corresponde al ensayo previo a velocidad fija. Para ver el control con tiempos variables y 48 semillas nuevas por nivel, consultá [control.md](control.md). El uso divide la suma de los P80 por la suma de los segundos disponibles en el barrio. Una proporción alta indica menos margen.',
    '',
    '| Barrio | Niveles | Estantes | Productos | Reloj | P80 medio (s) | Uso | Control a tiempo |',
    '|---|---:|---:|---:|---:|---:|---:|---:|',
    ...summary.map(x=>'| '+[x.name,x.levels,x.shelves,x.pieces,x.clock,number(x.meanP80),number(x.clockShare)+' %',x.inTime+' de '+x.simulations].join(' | ')+' |'),
    '',
    'El total de estantes incluye los cinco pliegos cuando hay rotativa. Los productos incluyen caramelos y reservas. Las cajas se cuentan aparte. Al cambiar de mecánica puede haber un estante menos. La cantidad de mercadería se mantiene o aumenta.',
    '',
    'El último nivel usa '+number(end.p80)+' de '+end.seconds+' segundos en P80. Quedan '+number(round(end.seconds-end.p80))+' segundos de margen. La ruta de referencia tarda unos '+number(end.time.slowest)+' segundos con la velocidad de referencia usada para verificar la rotativa. El límite de tres estrellas es '+end.threeStars+' segundos.',
    '',
    '## Qué se mide',
    '',
    '1. Se prueban 18 combinaciones de semillas y estilos por tablero. El simulador favorece cerrar tríos, liberar reservas o reducir distancias según el estilo. Evita elegir productos envueltos, leer detrás de persianas y usar dos pliegos a la vez. La ruta de referencia es la más rápida entre los intentos de diseño resueltos.',
    '2. Se exigen al menos 15 soluciones de 18 y dos aperturas distintas que conduzcan a una victoria. También se exigen dos primeras ventas diferentes por producto o estante. Cerca de 25 %, 50 % y 75 % de la ruta se prohíbe el próximo gesto por producto, origen y destino, sin aceptar un simple cambio de hueco. Se prueban hasta nueve alternativas cuando aún quedan más de tres piezas. La ruta puede volver al plan original. Además se prueba cada paso de las rutas de referencia mientras quedan más de tres piezas. Los resultados completos están en [alternativas.json](alternativas.json).',
    '3. Se usan otras 24 semillas por nivel para controlar la curva. Desde la edición 8 se presenta un obstáculo cada cinco niveles, del 6 al 26, y cada nivel lleva todos los ya presentados. Desde el 8 hay estantes con dos filas o más atrás, con la primera a la vista. En la edición 10 la góndola tiene siempre 3 columnas y suma filas con la dificultad, de 4 a 8 con la rotativa. La semilla de cada nivel es la primera que gana a tiempo al menos 17 de las 24 partidas de control. Agotar la búsqueda cuenta como fallo del simulador y deja la viabilidad sin determinar.',
    '4. Los [868 intervalos entre entregas](observaciones.json) de los niveles históricos 1 a 28 se agrupan según la ocupación del frente abierto, la venta inmediata y el uso del estante de destino anterior. Se descuentan solo los segundos que exceden 8 s seguidos sin eventos. Cada recorrido usa un intervalo por acción. El reloj corre apenas se ve la góndola, así que la primera acción también lleva uno, estimado con los mismos datos porque no hay mediciones de esa espera.',
    '5. Se toman 36 muestras de tiempos por ruta, una por fase de cinta. El tiempo base cubre el P90 más 3 segundos y un margen de 30 % en Aventura y de 12 % en el Diario. Ese reloj de referencia elige los tableros. Desde la edición 11 se juega con el reloj ajustado: la mediana simulada a 0,55 de los intervalos históricos (el ritmo de una partida real del nivel 12, ganada en 68 s) por un factor que baja de 2,4 en el nivel 1 a 1,45 en el 80. La edición 12 usa el punto medio entre los dos relojes. También cubre el P80 de una prueba de precisión más lenta, la ruta de referencia con margen para tres estrellas y un piso de 40 s. Los primeros tres niveles con rotativa dan una vuelta extra para aprender. Se redondea hacia arriba a múltiplos de cinco y se mantiene el reloj anterior si era superior.',
    '6. El umbral de tres estrellas es el punto medio entre la meta de referencia y la mediana ajustada más 10 %. Cubre el 55 % de la base y la ruta comprobada con la peor espera de la cinta. El de dos estrellas queda a mitad de camino hasta la base. Se conservan las metas al recibir segundos de ayuda.',
    '',
    '## Mínimos y límites de la prueba',
    '',
    'Sin caramelos, para cada producto con V ventas necesarias y P pares iniciales hay que trasladar al menos 2 × V − mín(V, P) piezas. Una venta puede aprovechar una pieza quieta o dos si ya formaban un par en la misma fila. Dos filas distintas de un estante nunca se fusionan por sí solas. Se suman las cotas por producto. Con caramelos se omite la cota porque el vuelto puede provocar ventas automáticas.',
    '',
    'La longitud de la ruta coincide con la cota en '+exact.length+' niveles ('+exact.join(', ')+'). En esos niveles se alcanza el mínimo de traslados. Para los niveles 1 a 3 hay también una [búsqueda exacta independiente](minimos.json). En los demás, la ruta prueba que se puede ganar. El tiempo humano mínimo sigue siendo desconocido. Las longitudes aparecen en este informe técnico y no limitan al jugador.',
    '',
    '## Partida del día',
    '',
    'Se ejecutó makeFija de adventure.js en '+daily.length+' fechas, del '+daily[0].date+' al '+daily.at(-1).date+'. Se repitió la solución con el motor y se verificaron dos aperturas y dos primeras ventas distintas por fecha. En todas, la ruta alcanzó el límite de tres estrellas incluso con el peor de los desfases de cinta probados. Los relojes van de '+range(daily,'seconds')+' segundos.',
    '',
    '## Detalle de Aventura',
    '',
    '| Nivel | Título | Estantes | Productos | Atrás | Reloj | P80 (s) | Uso | Primeras ventas | Control a tiempo |',
    '|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...rows.map(r=>'| '+[r.n,r.title,r.shelves,r.pieces,r.reserve,clock(r.seconds),number(r.p80),number(r.clockShare)+' %',r.firstSales,r.inTime+' de '+r.checkTrials].join(' | ')+' |'),
    '',
    'El archivo [aventura.json](aventura.json) incluye las rutas, las semillas de control, los puntos de prueba y las fechas del Diario. Para reproducir el informe desde la carpeta juego, ejecutá node scripts/timed-campaign.cjs --check.',
    ''
  ];
  return out.join('\n');
}

async function report(all,trials,barrios) {
  const rows = auditCampaign(all,trials);
  const daily = await runCalendar();
  assert.ok(daily.every(d=>d.atThreeStars),'Revisar la ventana temporal del Diario');
  const result = {rows,summary:summarize(rows,barrios),daily};
  const dir = path.join(__dirname,'..','..','pruebas','ritmo');
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'aventura.json'),JSON.stringify(result,null,2)+'\n');
  fs.writeFileSync(path.join(dir,'aventura.md'),markdown(result));
  console.log(rows.length+' niveles, '+sum(rows,'checkTrials')+' simulaciones de control y '+daily.length+' fechas verificados.');
}
module.exports = { report };
