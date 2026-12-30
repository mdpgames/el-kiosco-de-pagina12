**0.15.9 · 30/12/2026 · Más fluido en celulares modestos**

- Rendimiento: en un celular lento simulado (procesador 8 veces más lento), la Partida del día pasó de 41 a 59 cuadros por segundo quieta y de 22 a 37 arrastrando. No se probó en un celular real.
- En celulares modestos, la plaza, la calle y el mapa quedan quietos y el 3D se dibuja con un poco menos de definición.
- Arreglado: el arte de los botones de las tarjetas se estiraba a lo ancho.

**0.15.8 · 30/12/2026 · Carteles debajo del tablero**

- Arreglado: en ventanas angostas, el primer cartel de obstáculos tapaba el borde de abajo del tablero de Puntos y Tiempo.

**0.15.7 · 30/12/2026 · La App vuelve a registrar la partida**

- Arreglado: desde la 0.15.5 la App no registraba la Partida del día. Su ficha exige el campo `points`, que el juego había dejado de mandar. Vuelve a salir, con el mismo número que `score`: el puntaje final con el bonus por medalla (ticket #35).
- Quien jugó hoy y no quedó registrado puede recuperarlo: Partida del día → **Ver estadísticas**. Si toca antes de los 5 segundos que exige la App, el juego espera y lo manda después.
- El no Asociado que ganó los 10 niveles entra a Aventura y los rejuega. El cartel de Asociate sale al tocar un nivel del 11 en adelante.
- Se quitó el texto de abajo de Aventura en el inicio.
- Los carteles de obstáculos de la Partida del día tienen el mismo marco que el tablero de Puntos y Tiempo.
- Los botones del final son los mismos en la App y en el link directo, sin Inicio. En "Tu resultado", el botón se llama **Volver**.

**0.15.6 · 30/12/2026 · Menú principal y selección de niveles más fluidos**

- En un celular lento simulado (procesador 4 veces más lento), abrir el mapa pasó de unos 1.100 a 260 ms, y deslizarlo de 35 a 57 cuadros por segundo. Los primeros segundos del inicio pasaron de 31 a 46.
- Volver del mapa al inicio ya no carga la plaza otra vez.
- Mientras se desliza el mapa, las animaciones se pausan. Los locales se levantan sólo en los barrios que se ven al abrir.
- No cambian las reglas, los tableros, los tiempos, las estrellas ni lo que recibe la App.

**0.15.5 · 30/12/2026 · Un solo puntaje para la App, y más fluido**

- El juego manda un único puntaje, `score`: el final, con el bonus por medalla. Ya no manda `points` (ticket #35).
- El resultado se manda solo, una vez, al aparecer el panel final. **Ver estadísticas** manda únicamente `{ show: 'results' }`. Al reabrir una partida terminada no se reenvía.
- Dentro de la App, al terminar la Partida del día ya no está el botón Inicio. Sigue en "Tu resultado", para poder volver y entrar a Aventura.
- Se quitó "Tu mejor puntaje" del inicio.
- Configuración suma **Cómo jugar Aventura**, que repite sus cinco pantallas sin tocar el avance.
- En la Partida del día, cada obstáculo tiene su propio cartel.
- Rendimiento: en un celular lento simulado (procesador 4 veces más lento), la Partida del día pasó de 27 a 60 cuadros por segundo quieta y de 23 a 58 arrastrando. El reloj ya no hace recalcular toda la página, incluido el mapa escondido; la calle se renueva 15 veces por segundo mientras gira la rotativa, como en reposo; y las pinturas y materiales se preparan durante el inicio.
- No cambian las reglas, los tableros, los tiempos ni las estrellas.

**0.15.4 · 23/12/2026 · Aventura accesible después del diario, y Partida del día más difícil**

- Al volver a entrar con la Partida del día ya jugada, se ve el inicio. Antes el juego reenviaba el resultado solo, la App abría su pantalla de resultados encima y no se podía tocar Aventura.
- El resultado se manda a la App únicamente al tocar **Ver estadísticas**. Después se manda `{ show: 'results' }` para que la App muestre su pantalla.
- Un no Asociado que terminó los niveles gratis ve el cartel de Asociate al tocar Aventura. En ese caso no se manda el aviso `P12_ADVENTURE_ENTER`.
- Desde el 25/12/2026 la Partida del día usa el calendario v5: 26 estantes (3 × 7 más la rotativa), 28 ventas y los cinco obstáculos. Cada venta vale 100 puntos. Las fechas anteriores conservan su tablero.
- El paso 5 del tutorial ya no dice que los obstáculos aparecen algunos días.

**0.15.3 · 23/12/2026 · Fluido también sin placa de video**

- Si el navegador tiene apagada la aceleración por hardware, el 3D lo dibuja el procesador. En ese caso el juego guarda la calle como foto y sólo repinta lo que cambia. En 1920 × 950, el nivel 12 pasó de 5 a 60 cuadros por segundo en reposo y a unos 37 jugando.
- En esos equipos, los toldos, las nubes y la plaza del inicio quedan quietos. El dibujo es el mismo.
- Lo mismo se activa solo en un aparato con placa que no llega a 43 cuadros por segundo durante 3 segundos.
- No cambian las reglas, los tableros, los tiempos ni las estrellas.

**0.15.2 · 23/12/2026 · El arte en 3D, más liviano**

- El juego corre fluido con el mismo arte. En un celular lento simulado, el nivel 5 pasó de 26 a 59 cuadros por segundo, el 12 de 16 a 59, el 61 (con rotativa) de 19 a 54 y el mapa de 48 a 58.
- Cada estante quieto se dibuja en 3D una vez y se reutiliza como imagen. Sólo se vuelve a dibujar el que cambia.
- Los productos se hamacan de a tres y por momentos, no todos a la vez.
- Los modelos tienen menos triángulos y las piezas del inicio pesan 0,3 MB en lugar de 13,6 MB. La plaza del inicio libera la memoria de video mientras se juega.
- El contador de vidas sólo se reescribe cuando cambia. Antes obligaba a recalcular toda la página una vez por segundo.
- No cambian las reglas, los tableros, los tiempos ni las estrellas.

**0.15.1 · 23/12/2026 · Aviso a la App al abrir Aventura**

- Cada vez que Aventura se abre desde el inicio, el juego le avisa a la App de Página/12. Con ese aviso, la App puede dejar que un no asociado siga jugando los niveles gratis después de la Partida del día.
- El aviso no incluye progreso, vidas, estrellas ni datos de la persona.
- No cambian las reglas, los tableros, los tiempos ni las estrellas.

**0.15.0 · 23/12/2026 · Arte nuevo en 3D**

- El juego usa el arte hecho en cartón pintado: inicio, mapa, kiosco, productos, carteles, ventanas y hoja de resultados. El kiosco y los productos se dibujan en 3D.
- La boca del kiosco crece con la cantidad de filas. En los niveles de siete filas y rotativa los productos miden lo mismo o un poco más que antes.
- La barra de tiempo conserva las tres estrellas en su lugar y se vacía igual que antes.
- Si el navegador no puede dibujar en 3D, el juego sigue en 2D. Se puede forzar agregando `?2d` a la dirección.
- No cambian las reglas, los tableros, los tiempos, las estrellas, las vidas ni la Partida del día.

**0.14.5 · 23/12/2026 · Rotativa que gira desde el principio**

- La rotativa gira apenas sube la persiana. Antes se quedaba quieta hasta el primer toque.
- Los estantes de la rotativa van a la misma distancia que los fijos.
- Se quitan los dos sonidos de papel de la rotativa, que se repetían durante todo el nivel.
- No cambian los tableros, los tiempos ni las estrellas.

**0.14.4 · 23/12/2026 · Productos separados**

- Los productos ya no se tocan: entre dos vecinos quedan unos 2 px en el celular, y más en pantallas grandes.
- Cada dibujo se ajusta por su borde real, así todos usan el máximo ancho de su lugar.
- Lo de atrás queda dentro de su propio lugar y no tapa el aire entre dos productos.
- No cambian los tableros, los tiempos ni las estrellas.

**0.14.3 · 23/12/2026 · Productos más grandes**

- Los productos se dibujan entre 20 % y 35 % más anchos en el celular. Los apaisados (colectivo, bandoneón, empanada, casete, vinilo y máquina de escribir) son los que más crecen.
- Cada estante es un 10 % más bajo, así el producto ocupa casi todo el alto.
- La góndola llega casi al borde de la pantalla en vertical.
- No cambian los tableros, los tiempos ni las estrellas.

**0.14.2 · 23/12/2026 · Reloj intermedio**

- El tiempo de cada nivel queda a mitad de camino entre la 0.14.0 y la 0.14.1. El nivel 12 da 2:55 y pide 1:43 para tres estrellas. El 80 da 6:25.
- La Partida del día 3 × 5 usa el mismo criterio.
- Los tableros son los mismos. Aventura pasa al catálogo 12. Se conservan niveles desbloqueados y estrellas.

**0.14.1 · 23/12/2026 · El reloj aprieta**

- Aventura tiene entre 32 % y 47 % menos de tiempo desde el nivel 5. El nivel 12 pasa de 3:40 a 2:05 y sus tres estrellas, de 2:10 a 1:16. El 80 pasa de 8:05 a 4:40.
- El margen se achica con los niveles: holgado al principio y justo al final.
- La Partida del día 3 × 5, que empieza el 24/12/2026, usa el mismo ritmo.
- Los tableros son los mismos. Aventura pasa al catálogo 11 para no mezclar tiempos. Se conservan niveles desbloqueados y estrellas.

**0.14.0 · 23/12/2026 · La góndola llena la pantalla**

- Siempre hay 3 góndolas a lo ancho, también en los primeros niveles, en la práctica y en la Partida del día. La dificultad suma filas, de 4 a 8 contando la rotativa, y mecánicas.
- Se saca el cartel KIOSCO durante la partida. En vertical, Volver, las vidas, los contadores y Configuración van en una sola franja: la góndola pasa de 538 a 675 px de alto en un celular de 390 × 844.
- Ningún dibujo se estira. Los cubículos, las persianas, los contadores y los botones conservan su proporción; lo que no entra se recorta.
- Se vuelve a ver la fila de atrás, en sombra y siempre detrás del frente.
- Aventura estrena el catálogo 10, de 18 a 123 productos. El tiempo base va de 0:40 a 8:05.
- Desde el 24/12/2026 la Partida del día usa el calendario v4: góndola de 3 × 5 con 15 tríos. Las fechas anteriores conservan su tablero.
- En el celular, la caja de cartón se ve al jugar solo si queda lugar a la izquierda de los contadores. Al ganar aparece siempre.
- Se conservan niveles desbloqueados y estrellas.

**0.13.0 · 23/12/2026 · Filas bajas y más góndola**

- La góndola aprovecha el alto de la pantalla. Las filas son más bajas y van pegadas, y los productos mantienen su tamaño en un celular de 390 × 844.
- El máximo sigue en 3 columnas. La dificultad suma filas: 3 en el nivel 4, 5 en el 8, 6 en el 11, 7 en el 19 y 8 desde el 36, contando la rotativa.
- Aventura estrena el catálogo 9. El nivel 10 pasa de 36 a 51 productos, el 30 de 66 a 81 y el 80 de 102 a 117.
- El tiempo base va de 0:40 a 8:05.
- La Partida del día conserva sus tableros y sus segundos.
- Se conservan niveles desbloqueados y estrellas.

**0.12.0 · 23/12/2026 · Más productos, menos columnas**

- Los productos de atrás no se ven hasta que pasan adelante. El estante usa todo su alto para el frente.
- La góndola de Aventura tiene 3 columnas como máximo. Antes llegaba a 5.
- Aventura estrena el catálogo 8. El nivel 10 pasa de 24 a 36 productos, el 30 de 42 a 66 y el 80 de 93 a 102.
- Los obstáculos se presentan cada cinco niveles, del 6 al 26. Desde el 26 conviven los cinco. Antes eso pasaba en el 51.
- El tiempo base de Aventura deja más margen: va de 0:40 a 7:15.
- Al vender con un caramelo, el vuelto se calcula antes de que avance la fila de atrás del otro estante, como en el motor.
- La Partida del día conserva sus tableros y sus segundos.
- Se conservan niveles desbloqueados y estrellas.

**0.11.0 · 22/12/2026 · El reloj no espera**

- El reloj arranca apenas se abre la persiana. Salir de un nivel de Aventura desde ese momento cuesta 1 vida. Recargar la página conserva el tiempo gastado.
- Se sacan los pedidos. Todos los niveles se ganan vendiendo todos los productos.
- Aventura estrena el catálogo 7. Desde que un obstáculo se presenta, aparece en todos los niveles que siguen. Desde el nivel 14 hay estantes con dos filas de productos oscuros, cada vez más.
- La Partida del día conserva sus tableros. Cambian los segundos, porque la primera jugada también lleva tiempo.
- Se saca el cartel "Tu semana" que aparecía al abrir el juego.
- Se conservan niveles desbloqueados y estrellas. Una partida sin terminar con pedido se descarta sin cobrar una vida.

**0.10.2 · 22/12/2026 · Selector de niveles de prueba**

- El mapa de Aventura local ofrece Debug · Elegir nivel. Las 80 fichas indican su tiempo base. Ingresar un número permite consultar estantes, productos y tiempo antes de jugar.
- Cada prueba comienza con el reloj y las metas del catálogo, sin historial, bonificaciones ni gasto de vidas. Salir devuelve al mapa normal sin alterar la partida anterior.
- La campaña y la Partida del día conservan las composiciones y el balance de la 0.10.1.

**0.10.1 · 21/12/2026 · Dificultad y tiempos de juego**

- El reloj usa 868 intervalos observados para estimar cuánto cuesta buscar y colocar un producto según el tablero. Aventura va de 40 segundos a 5 minutos.
- Se redistribuyen los niveles 47, 71 y 79 en el catálogo 6. Cada tablero tiene metas de estrellas propias. El Diario conserva la composición por fecha y actualiza sus metas de tiempo.
- El panel de pruebas local permite medir reacción visual y tiempos durante una partida, con exportación voluntaria.
- Se corrige un posible desplazamiento negativo de la rotativa al arrancar que podía invalidar la continuación.

**0.10.0 · 21/12/2026 · Kiosco a contrarreloj**

- El reloj arranca con la primera jugada válida. Se puede observar el tablero antes de jugar. El tutorial queda sin límite.
- Aventura tiene 80 tableros del catálogo 5 con hasta 25 estantes y 93 productos. Los tiempos base aumentan de 40 segundos a 5 minutos y 20 segundos.
- Las estrellas y los récords nuevos se calculan con el tiempo activo. Cada quinto nivel ganado da 10 segundos para el siguiente y los reintentos por tiempo agotado tienen ayuda gradual.
- La Partida del día v3 usa el generador de tableros con reloj. Al ganar suma dos puntos por segundo restante.
- Se conservan desbloqueos y estrellas anteriores. Las partidas sin terminar con reglas anteriores se reinician sin cobrar un intento ni una vida.
- Se actualizaron el sitio, el HTML único, el tutorial para el CMS y las herramientas para reproducir y auditar los tableros.

**0.9.1 · 18/12/2026 · Revisión de Kiosco**

- El inicio deja de mostrar la racha. Se ajustaron el logo, los márgenes y el contraste de las vidas. El tutorial y los resultados tienen controles y textos adaptados a pantallas chicas.
- La góndola separa los productos de reserva para que se vean incluso detrás de productos altos. La vuelta completa de la rotativa dura nueve segundos y se omiten pliegos vacíos.
- Vuelven la cuenta regresiva, las ventas con partículas y el cierre con persiana. Retomar omite la cuenta. Durante una venta los botones mantienen su color aunque no aceptan acciones.
- Una derrota de Aventura descuenta una vida una sola vez. El resultado muestra las vidas restantes. Al completar los diez niveles gratuitos, la pantalla explica cómo continuar.
- Se modificaron 36 tableros, incluidos el 8, el 9 y el 41. Los obstáculos de barrios anteriores vuelven a aparecer y todos los niveles del 61 al 80 tienen pedidos. Se conservan los tableros guardados.
- Cada nivel de la edición 4 tiene una ruta comprobada para tres estrellas. El premio de dos movimientos cada cinco niveles se aplica al siguiente sin alterar esa meta. Se mantienen los usos de Deshacer y Reiniciar.

**0.9.0 · 18/12/2026 · Aventura**

- 31 tableros revisados y dos desafíos por barrio, incluido el cierre. Reaparecen obstáculos anteriores después de la presentación de la nueva regla.
- Avisos al descubrir la fila de atrás y el reverso de la rotativa. La tarjeta del caramelo explica el vuelto.
- Vuelven los controles y el menú de ajustes originales. Se retiraron prácticas adicionales, colección, metas opcionales, pasos manuales de la rotativa, ayudas duplicadas y el calendario alternativo del Diario.
- El selector sigue siendo continuo. Se mantienen el guardado por cuenta, el costo verificado de las pistas, los resultados automáticos y el cierre de los 80 niveles.

**0.8.10 · 17/12/2026 · Ajustes de Kiosco**

- Inicio muestra los dos modos sin leyendas debajo. Los botones siguen ofreciendo retomar partidas y consultar el resultado diario.
- Movimientos restantes y Puntos se ajustan a sus marcos. Las medallas muestran el metal detrás del número. Vidas tiene fondo propio y la recarga se muestra en horas y minutos.
- Deshacer y Pista recuperan la confirmación en el primer uso. Los botones conservan el texto al mover productos. En Aventura, Deshacer mantiene el movimiento gastado. En el Diario lo devuelve.
- Se recuperaron los consejos iniciales y las explicaciones de mecánicas. La caja se quita con una venta vecina. Al ganar se omite el aviso de guardado exitoso y se mantienen las alertas ante fallos reales.
- Los productos de atrás son más oscuros. Se quitaron las franjas de las persianas, se redistribuyó el espacio en los tableros de dos filas y se separaron los controles del borde inferior.
- La rotativa automática sigue avanzando al seleccionar o arrastrar. Una vuelta dura 12 segundos. Se mantienen el avance por pasos, la pausa y el movimiento reducido.

**0.8.9 · 17/12/2026 · Selector de niveles**

- Los ocho barrios muestran los niveles en orden, sin pestañas ni barra de Continuar. La ficha actual lleva la palabra «Jugar». Los estantes muestran cinco números por fila en celular vertical y diez en escritorio.
- Se puede elegir el nivel directamente, arrastrar desde las fichas y regresar a la posición de una repetición. La primera selección por teclado va al nivel actual.
- [Comparación con la versión 0.8.8](../documentos/2026-12-17_selector-de-niveles-0.8.9.html)

**0.8.8 · 17/12/2026 · Continuidad y entrega**

- Inicio reconoce la Aventura en pausa y el estado de la Partida del día. El mapa conserva la posición de las repeticiones y el reintento aclara si recibe dos movimientos.
- El Diario muestra el saldo provisional, los descuentos, la bonificación de movimientos y la marca que cuenta para la fecha.
- Los niveles 58 y 79 reutilizan las composiciones del generador cuando coinciden sus parámetros y edición. La rotativa descansa en pausa y con avance manual.
- Debug conserva el historial necesario para reproducir un Deshacer después de retomar y explica por qué se rechazó una pista.
- [Comparación con la versión 0.8.7](../documentos/2026-12-17_continuidad-y-entrega-0.8.8.html)

**0.8.7 · 17/12/2026 · Ventas y sonido**

- La madera separa las capas, los productos apoyan sobre la góndola y dos esquinas señalan el hueco elegido.
- El avance del Pedido se ve al vender. El vuelto se calcula antes de abrir cajas y sólo se marca en productos visibles. La cadena respeta los tiempos de la jugada.
- La barra conserva sus divisiones y diferencia los premios alcanzables. Cada barrio tiene un titular propio dentro del resultado.
- El sonido de caja y Pedido tiene prioridad y el reproductor recupera la música si falla la transición.
- [Comparación con la versión 0.8.6](../documentos/2026-12-17_ventas-y-sonido-0.8.7.html)

**0.8.6 · 17/12/2026 · Recorrido de Aventura**

La campaña conserva los 80 niveles. Se rediseñaron el 15, del 25 al 29, el 31, el 35, del 37 al 39, el 45, el 48, el 55, el 65, el 68, el 71 y el 80. Cambiaron la distribución de los productos, las aperturas, las capas, los pliegos de rotativa y los consejos de esos niveles. Cada presupuesto se calcula con la longitud de su nueva ruta de referencia y el mismo margen de movimientos que en la edición anterior. La fórmula de estrellas sigue igual.

Las partidas con una edición asignada, sus repeticiones y sus pistas siguen usando el tablero correspondiente. El calendario del Diario conserva su edición original. En pantallas horizontales estrechas, el contador del Pedido puede compartir la última línea del nombre del producto.

**0.8.5 · 17/12/2026 · Legibilidad, controles táctiles y comprensión**

La última fila de la rotativa se calcula con el espacio disponible después de ubicar el Pedido, los controles y el consejo. En horizontal el lateral indica el producto, el progreso y las ventas que faltan. Deshacer y Pista explican por qué están desactivados. Se ajustaron el contraste, el tamaño de letra y los consejos de Aventura y del Diario.

El toque, el arrastre y el teclado señalan un destino por vez. Si un toque cae justo entre estantes, se conserva la selección y el movimiento. Las cajas, los caramelos, la fila de atrás, los estantes llenos y las persianas explican qué hacer. El tablero conserva espacio para el aviso al tocar. El foco se mantiene al girar o avanzar la rotativa y vuelve al cerrar una tarjeta. La región de estado resume cada cadena de ventas.

Las tarjetas de mecánicas pendientes vuelven a aparecer al retomar. Si se agotan los 40 movimientos del tutorial, se detiene la mano y se indica cómo usar Saltar. Se mantienen las reglas, los niveles, el guardado y los materiales originales del tutorial.

**0.8.4 · 17/12/2026 · Guardado, vidas y recuperación de partidas**

El Diario conserva el intento y la jugada aceptada mientras termina la animación. Retomar liquida esa acción con el motor y conserva el historial de Deshacer, los puntos, la caja y las pistas. La reserva por fecha y cuenta evita que otra pestaña del mismo navegador cobre o cierre el mismo intento. Se verifican los guardados y el Diario conserva una copia local de recuperación.

Vidas y perfil recuperan registros parciales. Pintar el saldo y recibir una actualización de otra pestaña ya no genera otra escritura. Se mantienen la primera pérdida perdonada y la reposición diaria. Inicio y Configuración se pueden usar mientras se consulta el Diario. El resultado informa si se pudo guardar en el dispositivo, en la cuenta o sólo durante la sesión. La sincronización distingue cortes pasajeros de rechazos permanentes.

Aventura conserva la versión de los niveles al retomarlos o repetirlos. El calendario del Diario mantiene su catálogo. Se conservan las reglas, la dificultad, los controles y los tutoriales.

**0.8.3 · 17/12/2026 · Pistas con una ruta ganadora comprobada**

La búsqueda de pistas considera el objetivo, el costo y las jugadas restantes. Sólo cobra después de verificar la ruta en el motor y mostrar las dos posiciones jugables a la vez. La rotativa puede esperar el avance manual o traer el pliego automáticamente. Se conservan la repetición gratuita y los paquetes ocultos.

Las marcas fijas 1 y 2 indican producto y hueco, también con movimiento reducido. La indicación usa el consejo o la cabecera y el lector recibe las coordenadas. La búsqueda se puede cancelar y se descartan respuestas atrasadas. Se mantienen los 80 niveles, los tutoriales originales y el acceso a los dos modos.

Las pruebas y el detalle de la entrega local están en `../pruebas/2026-12-17-pistas/`. No se publicó.

**0.8.2 · 16/12/2026 · Tutoriales originales y desplazamiento sin barras**

Restaurados los textos, pasos, tarjetas, arte y cierre originales del tutorial, con 40 movimientos y puntos. Consultar Cómo jugar conserva la partida; arrastre, toque y teclado siguen funcionando. Los siete JPG y textos CMS se copian exactamente del material original.

Barras de desplazamiento ocultas sin bloquear dedo o rueda; arrastre del fondo de mapa, tarjetas y Debug con mouse, sin interceptar controles ni productos. Corregido el recorte de la última fila al cambiar el tamaño del tablero por el contador de vidas o el HUD. No se agregan botones ni niveles.

Validación actual: 487/487 pruebas, 18 comprobaciones de integración, 60 muestras del tutorial y 48 de geometría; rueda, touch y mouse mediante CDP, HTML único desde archivo y siete JPG CMS exactos. El inventario comparativo con capturas separa modificaciones, Añadidos y funciones retiradas. Fuentes, HTML, evidencia y límites de comprobación: `../documentos/2026-12-16_tutoriales-y-desplazamiento.md`. Sin control del escritorio ni publicación.

**0.8.1 · 16/12/2026 · Flujo automático sin controles de animación**

Retirados Mostrar resultado, Omitir animación y la cuenta3–2–1. Apertura breve; resultado automático con puntos, estrellas y medalla definitivos, sin conteos sucesivos. Configuración y ayuda conservan su diálogo mientras se leen. Movimiento reducido, cancelaciones y cobros únicos preservados.

El aprendizaje inicial pasa directo al nivel sin tarjeta final ni Listo; una demostración completada no repite la explicación de la mecánica. Ir al juego reemplaza Saltar. Retomar conserva sólo Continuar/Volver; el reinicio con costo queda en Configuración. Etiquetas del Diario más claras, sin cambiar puntos. No se agregan botones, niveles ni reglas.

Validación: **469/469 pruebas**, **80 victorias consecutivas en DOM**, recorridos con animaciones normales y reducidas, prácticas contextuales, resultados y guardado. La comparación con referencias del género y la validación completa se documentan en `../documentos/2026-12-16_marta-flujo-y-referencias.md`. HTML único actualizado. Original y0.8.0 preservados; sin publicación ni control del escritorio.

**0.8.0 · 16/12/2026 · Simplificación con las reglas de Marta**

Inicio con dos modos y Configuración; partida con Pista y Deshacer. Reiniciar pasa a Configuración y conserva costo y confirmación. Consejo y barra vuelven a ser información; se conservan las divisiones por movimiento. Configuración se reduce a sonido, música, texto y movimiento, con una sola ayuda contextual. Se retiran de la interfaz colección, stock, mostrador independiente, metas y comparaciones de marcas. Mapa y resultados priorizan avanzar o elegir nivel; Debug tiene acceso de desarrollo explícito.

Botones de48px y textos legibles; arrastre táctil tolerante a26px, con protección frente a otro dedo. Guardados, vidas, reglas, niveles y arte conservados. Compatibilidad con volúmenes antiguos y preferencias retiradas sin borrar progreso.

Validación: **461/461 pruebas**, **80 victorias consecutivas en DOM**, seis tamaños de interfaz normal/grande, seis prácticas contextuales, resultados, cuatro formas de entrada, diario con recargas y dos pestañas. HTML único actualizado y verificado desde archivo. Informe: `../documentos/2026-12-16_simplificacion-aplicada.md`. Sin control del escritorio ni publicación.

**0.7.1 · 16/12/2026 · Revisión integrada de las cinco tandas**

Corregidos movimientos con coordenadas DOM de texto, selecciones obsoletas, carreras al continuar una partida y restauración visual de la caja. El Diario conserva la pista pagada, historial y estado tras recargar; repetir una pista sigue siendo gratis y Deshacer conserva sus reglas. Las indicaciones atrasadas y el audio inicial se recuperan sin afectar otra partida.

La prueba completa detectó un traslado entre pliegos del nivel 38 sin ambos lugares visibles. La separación de la rotativa coincide ahora con la grilla y sus pasos se alinean al borde, sin achicar productos ni cambiar niveles. Stock y controles respetan esa geometría y la reconstrucción del guardado. Ajustados los singulares en metas y registros.

Validación: **445/445 pruebas**, **80/80 soluciones lógicas**, **80 victorias consecutivas en DOM** y **42 comprobaciones de integración**, sin excepciones JavaScript. Chrome headless con perfil temporal, sin control del escritorio. Incluye diario con recargas y continuación exclusiva entre dos pestañas locales. Entrega web/CMS/HTML único 0.7.1 y ZIP verificados. El original anterior a las mejoras queda separado en `../version sin mejoras/`, con sus 111 archivos intactos. Informe: `../documentos/2026-12-16_revision-final-cinco-tandas.md`. Sin publicación; las pruebas físicas y con personas siguen pendientes.

**0.7.0 · 16/12/2026 · Quinta tanda: expansión de la beta**

Colección de productos reconocidos, Stock conocido y resaltado opcional de iguales visibles. Las prácticas y las metas de ganar sin pistas o mejorar una marca conservan los recursos y las reglas de Aventura. No revelan contenido oculto ni alteran la dificultad o los premios.

Continuación local de Aventura por cuenta y navegador: checkpoint y secuencia de movimientos aceptados para retomar tras una interrupción, incluso durante una venta. Se conservan los costes ya pagados y se coordinan las pestañas; Reiniciar o Salir de forma intencional mantienen el coste de abandono.

Calendario diario v3c1 programado desde el **01/01/2027**: ciclo de catorce composiciones existentes con rutas comprobadas. No añade niveles ni generación adicional; conserva las fórmulas del diario, schema1 y los contratos de resultados. Fechas anteriores y tableros diarios ya guardados conservan su versión.

Validación:407/407 pruebas aprobadas y recorridos en Chrome headless con perfil temporal, sin control del escritorio. Se verificaron interrupciones durante ventas, costes, prácticas, colección/stock, cadenas y calendario futuro. Informe: `../documentos/2026-12-16_tanda-5-expansion-beta.md`. Sin publicación.

**0.6.0 · 16/12/2026 · Cuarta tanda: progreso y entrega**

Mapa de ocho barrios con resumen, Continuar y metas opcionales calculadas desde mejores movimientos del mismo tablero. Celebración de barrio completo y cierre propio del80 con estrellas/niveles pendientes. Las victorias reales sin estrellas cuentan; el avance sintético de Debug no acredita el recorrido.

Debug entra por recarga a datos aislados y exporta/verifica diagnósticos JSON de sólo datos, con0 estrellas y motivos de derrota. El diario distingue desglose, medalla del intento, mejor resultado de la fecha y récord local de puntos, conservando Diario v2 y contratos previos.

Fuentes originales locales con licencias OFL, audio bajo demanda y límites de superposición, pausa al ocultar y Efectos livianos. Tutorial interno/CMS comparte reglas y textos; entrega0.6.0 con web, HTML único, siete imágenes CMS, versiones, hashes y ZIP.

Validación: **331/331 pruebas**, recorridos de regresión y de la cuarta tanda en Chrome headless sin excepciones, con perfil temporal y sin controlar el escritorio. ZIP abierto por Windows y137 archivos/hashes verificados. Pendientes escucha en celular, Safari/iOS, lectores de pantalla y prueba con personas. Sin publicación ni quinta tanda. Informe: `../documentos/2026-12-16_tanda-4-progreso-y-entrega.md`.

**0.5.0 · 16/12/2026 · Tercera tanda: campaña y balance**

Se midieron los 80 niveles con las fuentes actuales y se ajustaron 42 composiciones: aprendizaje 1–10, tres primeras prácticas de cada mecánica, seis puentes, cierres de barrio y el 73 de generación lenta. Los otros 38 tableros se conservaron. La rotativa inicial requiere menos revisitas y el cierre 80 combina Pedido, caramelo y reverso de pliegos.

Catálogo versionado con rutas estáticas verificadas, reglas de estrellas consistentes y procedencia de mejores marcas. Tableros ya preparados/ganados y Diario v2 se conservan. Borrar progreso cancela generaciones y resultados anteriores. El bot histórico ahora delega a la auditoría vigente, que guarda snapshots, hashes e informes comparables. Pedido tiene un cartel compacto para mantener visibles consejo y rotativa en horizontal.

Validación local: **253/253 pruebas**, **80/80 rutas antes y después**, y los **42 curados ganados mediante teclado en el DOM real de Chrome headless**, con costos exactos y sin perder vidas. Sin controlar el escritorio ni publicar. El balance humano sigue pendiente de una muestra con jugadores. No se avanzó a la cuarta tanda. Informe: `../documentos/2026-12-16_tanda-3-niveles-y-balance.md`.

**0.4.3 · 16/12/2026 · Pendientes funcionales de la segunda tanda**

Se añadieron seis prácticas jugables con el motor real, índice de reglas, tablero por teclado y semántica/anuncios para lectores de pantalla. La rotativa puede avanzar por pasos sin costo y se pausa al elegir, con foco, durante diálogos y al terminar.

Una pista pagada se repite gratis hasta cambiar el tablero. Pedido muestra ventas y restantes; las derrotas explican qué faltó. La barra permite consultar umbrales y ganar sin estrellas conserva el avance. Consejos plegables, vecinos marcados y explicación de vuelto completan la ayuda contextual.

Se pueden omitir aperturas y festejos sin alterar resultados. Las presentaciones respetan cambios de partida, navegación, Configuración y movimiento reducido. Se ajustaron los consejos en horizontal y la pestaña Debug deja libre esa zona. Arte y sonidos conservados; sin balancear ni añadir niveles.

Validación: **172/172 pruebas y 20 recorridos/comprobaciones en Chrome headless**, ninguna excepción JavaScript, capturas en vertical/horizontal y árbol accesible real. HTML único regenerado, 12,3 MiB. Sin control del escritorio, cuentas reales ni publicación. Siguen pendientes las comprobaciones manuales con NVDA/VoiceOver, Safari/iOS y dispositivos físicos. No se avanzó a la tercera tanda. Informe: `../documentos/2026-12-16_tanda-2-cierre.md`.

**0.4.2 · 16/12/2026 · Interfaz, aprendizaje y preferencias**

La barra de estrellas y medallas tiene una unidad por movimiento disponible, siguiendo la escala del relleno y sin cambiar sus umbrales. Se ensanchó el contador y se muestran los costos de Pista, Deshacer y Reiniciar.

Bienvenida de dos tarjetas y práctica de cuatro pasos, sin contadores ajenos al objetivo. Instrucciones fuera de los productos, consulta de reglas, selección conservada frente a destinos inválidos y respuestas específicas al tocar obstáculos. Configuración incorpora Sistema/Reducido/Normal, texto grande y vibración independiente; el zoom vuelve a estar habilitado. Se conservan el arte y los sonidos existentes.

Validación local: **111/111 pruebas automatizadas y 12 comprobaciones en Chrome headless**, sin excepciones JavaScript. Capturas en vertical y horizontal; nivel 10 resuelto con movimientos reales y recarga sin cobrar vida. El navegador usa un perfil temporal y no controla el escritorio. La primera tanda también cerró su revisión local con nueve comprobaciones previas. No se publicó.

Esta entrega cubre parte de la segunda tanda del plan. Siguen pendientes, entre otros, tablero por teclado, anuncios completos para lectores de pantalla, demostraciones jugables de las seis mecánicas y revisión del balance de los 80 niveles. El informe detallado está en `../documentos/2026-12-16_tanda-2-interfaz-accesibilidad.md`.

**0.4.1 · 16/12/2026 · Primera tanda de la beta**

Se corrigieron reinicios que cambiaban de modo, cobros duplicados o posteriores a una victoria, ayudas que abandonaban la partida y callbacks de animación que actuaban sobre un nivel nuevo. El tutorial acepta toque; las reglas se consultan sobre el tablero; diálogos y pantallas gestionan foco y aislamiento.

El guardado separa cuenta y fecha, conserva pendientes y reconcilia avances locales con la nube. La generación tiene cancelación, timeout y errores recuperables. Se conservaron reglas, estilos, assets y tableros ya guardados.

Las fuentes vigentes están en `src/` y el HTML final se reconstruye con `npm run build`. Validación inicial: **73/73 pruebas**, sintaxis y equivalencia entre fuentes/entrega correctas. La revisión visual local se cerró posteriormente con Chrome headless, antes de avanzar a 0.4.2. No se publicó esta versión.

Límites: la API actual no garantiza escrituras atómicas entre dispositivos; almacenamiento bloqueado conserva datos solamente en memoria; navegadores que bloquean Workers muestran error recuperable sin fallback precalculado.
