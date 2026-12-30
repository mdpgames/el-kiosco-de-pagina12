/* Ejercita la función de producción y su Worker en un contexto aislado.
   El ensayo registra la solución que envió el generador, sin añadirla al nivel. */
'use strict';
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.resolve(__dirname, '../../src', name + '.js'), 'utf8');
const setup = read('setup');
const catalog = setup.slice(setup.indexOf('const NAMES ='),setup.indexOf('const TITLES ='));
const limits = setup.slice(setup.indexOf('function starLims('),setup.indexOf('const STAR ='));
const sources = { '#engsrc':read('engine'), '#gensrc':read('generator') };
function calendar({ seen = {}, profile = {}, narrow = false } = {}) {
  let generated;
  class LocalWorker {
    constructor(script) {
      this.worker = vm.createContext({postMessage: msg => {
        const data = structuredClone(msg);
        generated = structuredClone(data.r);
        this.onmessage({data});
      }});
      vm.runInContext(script,this.worker);
    }
    postMessage(data) { this.worker.onmessage({data:structuredClone(data)}); }
    terminate() {}
  }
  const storage = new Map([['kiosco-proc',JSON.stringify(profile)]]);
  const c = vm.createContext({
    TEST:null, PROC:null, APP:{app:false}, P:{vistas:seen}, CAMPAIGN:require('../../src/campaign'),
    TUTORIAL_COPY:require('../../src/tutorial-content'), KE:require('../../src/engine'),
    Math:Object.create(Math), matchMedia:()=>({matches:narrow}), navigator:{hardwareConcurrency:narrow?1:8},
    innerWidth:narrow?320:1200, innerHeight:narrow?568:900,
    localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
    document:{addEventListener(){}},addEventListener(){},setTimeout,clearTimeout,
    $:id=>({textContent:sources[id]}),Worker:LocalWorker,Blob:class { constructor(parts){this.src=parts.join('');} },
    URL:{createObjectURL:blob=>blob.src,revokeObjectURL(){}},avLibre:()=>true
  });
  vm.runInContext([catalog,limits,read('state'),read('journey'),read('adventure'),read('daily-save'),
    'globalThis.save=DAILY_SAVE;globalThis.limits=starLims;'].join('\n'),c);
  c.Math.random=()=>{throw Error('El Diario fijo no debe usar azar global.');};
  return {
    async make(date) {
      const level = await c.PROC.makeFija(date);
      return {level:structuredClone(level), generated};
    },
    save:c.save, limits:c.limits, close:()=>c.PROC.cancelGeneration()
  };
}
module.exports={calendar};
