/* Reglas compartidas entre la interfaz y la entrega CMS. */
const TUTORIAL_COPY = (() => {
  const rules = {
    move: 'Tocá un producto y otro estante con lugar, o arrastralo.',
    sale: 'Juntá 3 productos iguales en un estante para venderlos.',
    goal: 'Vendé todos los productos para ganar.',
    back: 'Los productos oscuros están atrás y no se pueden mover. Vaciá el frente de su estante y pasan adelante.',
    timer: 'El reloj arranca apenas se ve la góndola.',
    timeLimit: 'Completá el objetivo antes de que el reloj llegue a cero.',
    dailyTimeBonus: 'Al ganar la Partida del día, cada segundo que te queda suma 2 puntos.',
    dailyHintCost: 'La pista cuesta 100 puntos.',
    adventureHintCost: 'La pista no descuenta tiempo.',
    stars: 'Ganá antes de que se apague la tercera estrella. Cuanto antes termines, más estrellas te llevás.',
    help: 'Cuando aparezca algo nuevo en Aventura, vas a ver una explicación. Podés repasar cómo jugar desde Configuración.',
    medals: 'Bronce por jugar. Ganá con 2 estrellas para obtener plata, o con 3 para obtener oro.',
    lives: 'Aventura: 3 vidas, o 10 si sos Asociado. Perdés una al perder o abandonar un nivel empezado. Una interrupción permite retomar en este navegador. Todas vuelven a las 00:00.'
  };
  const mechanics = {
    persiana: 'Hacé las ventas que pide el cartel de la persiana y se abre.',
    envuelto: 'Un paquete envuelto se abre con una venta en su estante o en un estante pegado.',
    rotativa: 'Usá los pliegos que se ven con claridad. Esperá a que pasen los productos que necesitás.',
    caja: 'La caja no se mueve. Desaparece con una venta en un estante pegado: arriba, abajo o al costado.',
    caramelo: 'El caramelo no se mueve. Llevá 2 productos iguales a su estante y se venden con él.'
  };
  const steps = [
    { n: 1, key: 'move', title: 'Mové los productos', text: 'Arrastrá un producto a otro estante que tenga lugar. También podés tocar el producto y después tocar el estante.', sceneTitle: 'Arrastrá o tocá', alt: 'Un alfajor pasa a otro estante con un lugar libre.' },
    { n: 2, key: 'sale', title: 'Juntá 3 iguales', text: 'Juntá 3 productos iguales en el mismo estante. Se venden y suman puntos. Vendé todos los productos para ganar.', sceneTitle: '3 iguales se venden', alt: 'Tres alfajores juntos en un mismo estante forman una venta.' },
    { n: 3, key: 'back', title: 'Los productos de atrás', text: 'Los productos oscuros están atrás. Cuando vaciás el frente de un estante, pasan adelante.', sceneTitle: 'Pasan adelante', alt: 'Los productos de atrás pasan al frente de un estante vacío.' },
    { n: 4, key: 'timer', title: 'Mirá el reloj', text: 'El reloj arranca apenas ves la góndola. Terminá antes de cero. Si ganás, cada segundo restante suma 2 puntos en la Partida del día.', sceneTitle: 'Tiempo restante', alt: 'El reloj marca un minuto y medio de tiempo restante.' },
    { n: 5, key: 'help', title: 'Algo nuevo', text: 'Hay obstáculos, como la caja o el paquete envuelto. La primera vez que aparece uno, una tarjeta te explica qué hace.', sceneTitle: 'Algo nuevo', alt: 'Una caja y un paquete envuelto entre productos del kiosco.' },
    { n: 6, key: 'medals', title: 'Competí por medallas', text: 'Por jugar ya ganás el bronce. Terminá con tiempo de sobra para llevarte la plata o el oro.', sceneTitle: 'Bronce, plata y oro', alt: 'Medallas de bronce, plata y oro para los resultados de la Partida del día.' },
    { n: 7, key: 'lives', title: 'Vidas en Aventura', text: 'Tenés 3 vidas. Perdés 1 si no ganás un nivel o si salís a medias. A las 00:00 recuperás todas.', sceneTitle: '3 vidas', alt: 'Tres corazones y la frase Todas a las 00:00.' }
  ];
  const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
  return freeze({ version: '0.15.9', rules, mechanics, steps });
})();
if (typeof module !== 'undefined' && module.exports) module.exports = TUTORIAL_COPY;
