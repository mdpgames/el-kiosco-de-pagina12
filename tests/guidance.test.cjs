'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const campaign = require('../src/campaign.js');
const copy = require('../src/tutorial-content.js');
const read = name => fs.readFileSync(path.join(__dirname,'../src',name),'utf8');
const setup = read('setup.js'), adventure = read('adventure.js');
const context = vm.createContext({TUTORIAL_COPY:copy});
const guide = vm.runInContext(
  setup.slice(setup.indexOf('const TIPS ='), setup.indexOf('const HEADS =')) +
  'const ' + adventure.slice(adventure.indexOf('POR_BARRIO ='), adventure.indexOf('const fresh =')) +
  'const PROC = { barrioOf, ESTRENOS };\n' + read('guidance.js') + '\nGAME_GUIDE', context);

test('Aventura enseña los tres primeros pasos y después sólo las reglas al estrenarlas', () => {
  assert.match(guide(campaign.get(1),'av'),/3 iguales/);
  assert.match(guide(campaign.get(2),'av'),/productos oscuros están atrás/);
  assert.match(guide(campaign.get(3),'av'),/tiempo/);
  for(let n=4;n<=80;n++) {
    if([6,11,16,21,26].includes(n)) continue;
    const level = campaign.get(n) || {n};
    assert.equal(guide(level,'av',level.tip),null,'Nivel '+n);
  }
});

test('La caja se quita y las demás mecánicas mantienen su explicación inicial', () => {
  const keys = ['persiana','envuelto','rotativa','caja','caramelo'];
  keys.forEach((key,i)=>{
    const board=campaign.get(6+5*i), tip=guide(board,'av',board.tip);
    assert.equal(tip,key==='caja'?'Vendé al lado de la caja para quitarla.':copy.mechanics[key]);
    assert.equal(guide({mechs:[key]},'dia'),tip);
    assert.equal(guide(board,'tut',null),null);
  });
  assert.equal(guide({n:41,mechs:[]},'av'),null);
  assert.equal(guide({mechs:[]},'dia'),null);
  const double = guide({mechs:['rotativa','envuelto']},'dia');
  assert.match(double,/rotativa.*paquete/);
  assert.ok(double.length < 80);
});
