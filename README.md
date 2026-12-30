# El kiosco de Página/12 · 0.15.9

Versión oficial de trabajo del 30/12/2026. Aventura tiene 80 niveles en ocho barrios. El Diario propone un tablero común por fecha. Abrí [el HTML único](Kiosco-0.15.4.html) para jugar sin conexión.

**Jugar:** https://p12kiosco.vercel.app (producción) · https://mdpgames.github.io/el-kiosco-de-pagina12/ (prueba)

## Jugar

Arrastrá el producto a otro estante con lugar o tocá el producto y después el estante. Juntá tres iguales para venderlos. Vaciá la góndola antes de que se termine el tiempo.

El reloj se pone en marcha apenas se abre la persiana y se ve la góndola. Las explicaciones, la configuración y el tiempo en segundo plano quedan fuera de la cuenta. Deshacer devuelve el tablero a su estado anterior y conserva el tiempo transcurrido. Cada venta aceptada antes del vencimiento cuenta aunque la animación termine después. El tutorial no tiene límite.

En Aventura, los tiempos para ganar tres y dos estrellas se calculan según la dificultad de cada tablero. Consultá los [umbrales de los 80 niveles](../pruebas/ritmo/control.md). Al ganar después del segundo umbral se recibe una estrella. Las ayudas de tiempo no cambian esos umbrales. Cada cinco niveles hay diez segundos adicionales para el siguiente. Una derrota por tiempo habilita ayuda progresiva en Boedo y cada dos derrotas por tiempo en los demás barrios, con un máximo de dos aumentos. Abandonar un nivel de Aventura con el reloj en marcha cuesta una vida, aunque no haya jugadas, y no desbloquea ayuda. Salir durante la cuenta regresiva es gratis.

El Diario otorga dos puntos por segundo restante al ganar y descuenta cien puntos por pista. La medalla es de oro con tres estrellas, de plata con dos y de bronce en los demás resultados. El contrato de integración conserva el campo técnico `moves`. El número de acciones queda fuera del cálculo del límite, las estrellas y los puntos.

## Desarrollo

Usá Node 18 o posterior para el armado y Node 22 o posterior con Chrome para las pruebas de navegador. No hay dependencias para instalar.

```text
npm run build
npm run check
npm test
npm run dev
```

El servidor de revisión escucha en `http://127.0.0.1:8765/`. El manifiesto `src/manifest.json` ordena los módulos. Editá las fuentes de `src/` y reconstruí `index.html`. Los envoltorios históricos `../fuentes/build.js` y `build.py` delegan en el mismo armado.

## Elegir un nivel de prueba

Desde el mapa local elegí **Debug · Elegir nivel**. El [acceso directo](../HTML%20UNICO/Debug%20niveles.html) abre el mismo selector con `?debugMapa=1`. Tocar una ficha inicia el nivel. Al escribir su número, el selector muestra los estantes, los productos de todas las filas sin contar cajas y el reloj estándar.

El selector usa memoria temporal separada del progreso normal y del panel Debug persistente. Respeta el volumen del equipo. El tiempo base, los objetivos y las estrellas salen del catálogo 12. Se mantienen sin cambios al avanzar o reintentar. Los resultados se muestran sin guardarse. Entrar o salir recarga la página, así que exportá antes las mediciones pendientes. El selector se desactiva en la App, dentro de iframes, en los dominios de Página/12 y en sesiones de registro con `?prueba`.

## Medir tiempos en este equipo

Abrí [Medir tiempos](../HTML%20UNICO/Medir%20tiempos.html) o entrá al panel local desde Configuración → Debug → Medir tiempos. Para estimar la reacción visual, completá dos prácticas y diez respuestas. Para registrar partidas, pulsá Iniciar medición antes de entrar al nivel. Al terminar volvé al panel, detené la medición y exportá el JSON antes de recargar o cerrar. Se mantienen separados los dos tipos de prueba. No se envían muestras ni se ajusta la dificultad individual en segundo plano.

## Cambiar el balance

Reglas de los 80 niveles: cada nivel usa al menos uno de cada obstáculo ya presentado, la góndola tiene siempre 3 columnas y suma filas con la dificultad (de 4 a 8, contando la rotativa), y desde el 8 hay estantes con dos filas o más atrás (a la vista queda la primera, en sombra). Están en `debut`, `grid` y `deepShelves`, dentro de `scripts/timed-campaign.cjs`, y las controla `tests/timed-campaign.test.cjs`.

1. Ajustá en `scripts/timed-campaign.cjs` la cantidad de tríos, la grilla o los obstáculos. Después buscá semillas nuevas con `node scripts/find-seeds.cjs 4-80`, que las guarda en `scripts/campaign-seeds.json`. `src/generator.js` comparte las reglas de generación, simulación y tiempo con el Diario. `src/clock.js` mide el tiempo activo.
2. Ejecutá `node scripts/timed-campaign.cjs --write` para generar y validar `src/levels.js`. Después usá `npm run build`. Si cambiás un tablero publicado, actualizá la versión de campaña y revisá la migración de guardados.
3. Ejecutá las verificaciones desde esta carpeta.

```text
npm run audit:levels
node scripts/shortest.cjs
npm run audit:timing
node scripts/level-audit.cjs --phase after --fresh --levels 1-80
npm run test:browser
npm run test:final
node scripts/browser-check.cjs --phase=aventura --start
node scripts/browser-check.cjs --phase=aventura --map-debug
node scripts/browser-check.cjs --phase=aventura --map-debug --standalone
```

La auditoría reconstruye la campaña y verifica 365 fechas del Diario. La búsqueda exacta calcula los mínimos de los niveles 1 a 3. El control de tiempos comprueba las 16 distribuciones de intervalos con los registros originales, reproduce las rutas con cuatro escenarios y busca caminos alternativos. Los informes se guardan en [pruebas/ritmo](../pruebas/ritmo/). Para regenerar las tablas del motor de forma deliberada, ejecutá `node scripts/fit-timing.cjs --write` antes de regenerar la campaña.

Las [pruebas del selector](../pruebas/mapa-debug/) incluyen una partida real del perfil temporal en pausa, el acceso al nivel 80, la victoria en el 5 y el reintento del 6 sin ayudas. Chrome se inicia sin ventana y con un perfil temporal. Para indicar otra ruta definí `KIOSCO_TEST_CHROME`. El recorrido completo acelera las animaciones y adelanta la rotativa para verificar cada jugada, el progreso y el cierre de los ocho barrios. Los tiempos de esa ejecución no representan a un jugador.

## Guardado y versiones

Se conservan los desbloqueos y estrellas históricos. Los intentos nuevos usan la edición 9. Los niveles guardados de las ediciones 5, 6, 7 y 8 se cambian por el tablero actual y conservan el tiempo ganado. Una continuación con pedido se descarta sin cobrar una vida. Al reanudar un intento de la edición cronometrada se recuperan el tiempo, las ayudas y las acciones pendientes. Aventura usa una continuación local por cuenta y navegador. El Diario conserva el historial de Deshacer durante la sesión y hasta doce posiciones al reanudar. Las pruebas de sincronización usan cuentas simuladas.

## Entrega local

```text
node scripts/release.cjs --images "../PARA EL CMS/tutorial"
```

La salida en `../entregas/` incluye el sitio, el HTML único, los siete pasos del CMS y el ZIP con su comprobante SHA-256. Las ejecuciones adicionales usan otra carpeta para preservar las anteriores. Para comprobar el HTML único que está junto a este README usá `node scripts/browser-check.cjs --phase=aventura --standalone --smoke`.

Consultá el [informe de balance](../documentos/2026-12-21_dificultad-y-tiempos.md), la [integración de la App](../documentos/2026-12-30_entrega-cms-0.15.9.md) y la [guía de recuperación](../old/LEEME.md).

## Repo y publicación

- El repo oficial es `mdpgames/el-kiosco-de-pagina12` desde el 28/12/2026 (antes `luttejada/el-kiosco-de-pagina12`).
- Vercel (`p12kiosco`) publica desde este repo: **cada push a `main` sale a producción**. El repo que estaba conectado antes ya no publica.
- Antes de seguir trabajando en otra computadora: apuntar `origin` a este repo y bajar lo último (`git pull --rebase`).

## Registro de cambios

### 30/12/2026: celulares modestos y botones sin estirar (0.15.9)

- Con el 3D activo, el HTML oculto de la rotativa ya no se mueve en cada cuadro: se pone al día cuando se usa (`cintaAlDia` en `src/board.js`). Quien lea posiciones del DOM de la rotativa tiene que llamarla antes.
- Modo modesto (`g3d/placa.js`, clase `modesto` en `<html>`): se activa por el chip gráfico o si el juego anduvo lento ahí en los últimos 3 días.
- Los botones de las tarjetas usan `border-image`: las esquinas no se deforman.

### 30/12/2026: carteles debajo del tablero (0.15.8)

- En vertical, los carteles de obstáculos arrancan donde termina el tablero de Puntos y Tiempo (`--bajo-hud`, medido en `medirBoca`). Antes la posición era fija y en ventanas angostas el primero tapaba el borde.

### 30/12/2026: la App vuelve a registrar la partida (0.15.7)

- **Por qué:** la ficha de `p12kiosco` en el CMS marca `score`, `points` y `moves` como obligatorios. La 0.15.5 dejó de mandar `points` y la App dejó de registrar las partidas.
- **Qué se manda:** `{ medal, score, points, moves }`. `score` y `points` llevan el mismo número: el puntaje final, con el bonus por medalla. No sacar ningún campo sin mirar antes `metrics_schema` en `https://juegos.pagina12.com.ar/backend/v1/games/p12kiosco`.
- La App descarta los resultados que llegan en los primeros 5 segundos. Si **Ver estadísticas** tiene que mandar uno pendiente, espera hasta ahí.
- Los botones del final son los mismos en la App y en el link directo. "Tu resultado" tiene **Volver**. En el link directo, **Ver estadísticas** abre el Kiosco de la App.
- Aventura abre el mapa también para el no Asociado que ganó los 10 niveles. Al rejugar, **Siguiente nivel** lleva al que sigue del que jugó.
- Aventura ya no tiene texto abajo. Los carteles de obstáculos llevan el marco del tablero.

### 30/12/2026: menú principal y selección de niveles más fluidos (0.15.6)

- **Imágenes 3D:** `g3d/textura.js` las descomprime fuera del hilo principal. Salen con `flipY` en falso: para darlas vuelta se usan las coordenadas (ver `recorte` en `g3d/barrios.js`).
- **Plaza del inicio** (`g3d/inicio3d.js`): queda en memoria mientras se mira el mapa, dibuja 1 de cada 2 cuadros si está quieta y baja la resolución si la placa no llega.
- **Mapa** (`skin/pizarra/mapa.js`): se arma con el inicio quieto y se reusa si nada cambió. Los barrios fuera de la vista no se calculan. Al deslizar se pausan las animaciones.
- En los estilos del mapa usar `.con-recorrido` y `.con-panorama`, no `:has()`: recalculaba toda la pantalla.
- No cambian las reglas, los tableros, los puntajes ni lo que se manda a la App.

### 30/12/2026: un solo puntaje para la App (0.15.5)

- **Por qué:** la App recibía dos puntajes, `points` y `score`, y en el perfil el dato quedaba vacío (ticket #35).
- **Qué se manda:** `{ medal, score, moves }`. `score` es el puntaje final, con el bonus por medalla.
- **Cuándo:** una vez, al aparecer el panel final. **Ver estadísticas** manda sólo `{ show: 'results' }`. Al reabrir no se reenvía.
- Al terminar dentro de la App ya no está Inicio. Sigue en "Tu resultado".
- El inicio ya no muestra "Tu mejor puntaje". Configuración suma "Cómo jugar Aventura". Cada obstáculo del día tiene su propio cartel.
- Rendimiento: ver `skin/pizarra/barrios.css` (mapa escondido), `g3d/fachada.js` (`viva`) y `precalentar` en `g3d/g3d.js`.

### 29/12/2026: bonus por medalla en los resultados de la Partida del día

- **Por qué:** la App mostraba 13.236 y el juego 3236, sin explicar la diferencia. El envío estaba bien: `score` son los puntos más el bonus por medalla (plata +5000, oro +10000) y `points` son los puntos sin bonus. El bonus hace que los umbrales del Panel (0 / 5000 / 10000) den la misma medalla que el juego: no sacarlo.
- **Al terminar la partida:** el número grande es el total (el mismo `score` que recibe la App) y el desglose suma el renglón "Bonus por medalla". Con bronce no aparece.
- **Al volver a entrar ("Tu resultado"):** se muestra solo el total. Se sacó "Tu mejor puntaje", que era sin bonus.
- Los números de esa pantalla llevan punto de miles, y el grande es un poco más chico para que entre en celulares.
- No cambian el envío, las medallas ni el guardado. El botón "Partida del día" del inicio sigue mostrando "Tu mejor puntaje" sin bonus.
- **Dónde:** `IMPRENTA.resultado`, `resultCard`, `DIA.bonus` y `DIA.verResultado` en `index.html`; `.puntaje b` en `skin/pizarra/diario.css`.

### 28/12/2026: la App puede estar en dos webs

- El juego se puede abrir desde `https://juegos.pagina12.com.ar` además de `https://keen-alfajores-9c13b3.netlify.app`.
- Las webs autorizadas están en tres lugares y tienen que coincidir: `frame-ancestors` (`vercel.json`), `appOrigins` (`runtime-config.json`) y `APP.ORIGENES` (`index.html`).
- Los mensajes a la App se mandan con `P12.aLaApp(msg)`, solo a la web que abrió el juego. `APP.ORIGEN` ya no existe.
