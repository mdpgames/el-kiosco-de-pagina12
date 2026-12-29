# El kiosco de Página/12 — prototipo jugable

Juego de ordenar productos en estantes (triple match sort) para celular, en vertical.
Sitio estático: `index.html` + `sprites/`.

**Jugar:** https://p12kiosco.vercel.app (producción) · https://mdpgames.github.io/el-kiosco-de-pagina12/ (prueba)

En el mapa de niveles, "Abrir todos (prueba)" habilita los 40 niveles.

## Repo y publicación

- El repo oficial es `mdpgames/el-kiosco-de-pagina12` desde el 28/12/2026 (antes `luttejada/el-kiosco-de-pagina12`).
- Vercel (`p12kiosco`) publica desde este repo: **cada push a `main` sale a producción**. El repo que estaba conectado antes ya no publica.
- Antes de seguir trabajando en otra computadora: apuntar `origin` a este repo y bajar lo último (`git pull --rebase`).

## Registro de cambios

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
