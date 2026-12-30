/* Nivel 1 de cuatro estantes (el de la edición 9), para los tests que juegan a mano una partida corta.
   El resto del catálogo es el vigente. */
'use strict';
const C = require('../../src/campaign.js');
const L = {"shelves":[{"f":["mate","mate",null],"b":[],"k":0},{"f":[null,"alfajor","alfajor"],"b":[],"k":0},{"f":[null,null,"mate"],"b":[],"k":0},{"f":["alfajor",null,null],"b":[],"k":0}],"cols":2,"rows":2,"par":2}, solution = [[3,0,1,0,"alfajor"],[2,2,0,2,"mate"]];
const copy = v => JSON.parse(JSON.stringify(v));
module.exports = { ...C, get: n => n === 1 ? { ...C.get(1), ...copy(L) } : C.get(n), solution: n => n === 1 ? copy(solution) : C.solution(n) };
