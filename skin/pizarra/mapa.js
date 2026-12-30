import { hito } from './hitos.js';

// El mismo papel pintado se ilumina de la mañana a la noche a lo largo
// de las ocho cuadras. La silueta de cada barrio es estable entre visitas.
const horas=[
 ['#327b97','#9acdd6','#fce1a4','#547678','#345658'],
 ['#447f9b','#add2ce','#ffd28e','#668385','#385f61'],
 ['#3a728b','#b5b9a4','#ffd696','#777575','#445463'],
 ['#566f84','#e7a875','#ffd897','#945f49','#613d33'],
 ['#3b738a','#ffb15e','#ffe0a0','#70675e','#354e55'],
 ['#685973','#f79a67','#ffbb77','#864d45','#4b3642'],
 ['#354161','#956881','#f7aa78','#674c60','#363249'],
 ['#142c45','#345478','#c38868','#494961','#24293e']
];

function casitas(n,frente) {
  // Cada color es un solo trazo: el dibujo es el mismo con muchas menos piezas.
  let s=(n+1)*187+(frente?520:0), x=-2, casas='', cornisas='', prendidas='', apagadas='';
  const azar=()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296);
  while(x<1000){
    const w=22+Math.floor(azar()*49), alto=Math.floor((frente?20:32)+azar()*(frente?24:34));
    const y=130-alto, pico=azar()>.8;
    casas+='M'+x+' 130V'+y+(pico?'l'+w*.5+' -11 '+w*.5+' 11':'h'+w)+'v'+alto+'Z';
    cornisas+='M'+x+' '+(y+1)+'h'+w+'v2H'+x+'Z';
    if(!pico&&azar()>.65)casas+='M'+(x+6)+' '+(y-10)+'h11v12h-11Z';
    for(let j=0;j<Math.floor(w/12);j++){
      const encendida=azar()<.1+n*.083;
      const ventana='M'+(x+5+12*j)+' '+(y+7)+'h6v9h-6Z';
      if(encendida)prendidas+=ventana;else apagadas+=ventana;
    }
    x+=w-1;
  }
  return '<g fill="'+horas[n][frente?4:3]+'"><path d="'+casas+'"/><path fill="#ffd394" opacity=".43" d="'+cornisas+'"/>'+
    '<path fill="#231c24" opacity=".44" d="'+apagadas+'"/><path fill="#ffe399" opacity=".85" d="'+prendidas+'"/></g>';
}

function detalles(n){
  let fondo='';
  if(n>=6){
    let estrellas='';
    for(let i=1;i<=40;i++){
      const r=(i%3+1)*.66;
      estrellas+='M'+(i*167%992-r)+' '+(i*i*77%83)+'a'+r+' '+r+' 0 1 0 '+2*r+' 0a'+r+' '+r+' 0 1 0 '+-2*r+' 0Z';
    }
    fondo='<svg class="luceros" viewBox="0 0 1000 96" preserveAspectRatio="none"><path fill="#fff1b6" d="'+estrellas+'"/></svg>';
  }
  if(n===1||n===3)fondo+='<i class="ramas"></i>';
  if(n===6){
    let luces='';
    for(let j=1;j<11;j++){
      const t=j/11;
      luces+='<circle cx="'+t*223+'" cy="'+(8+158*t*(1-t))+'" r="5"/>';
    }
    fondo+='<svg class="faroles" viewBox="0 0 223 68"><path d="M0 0Q111 79 223 0" stroke="#302518" stroke-width="2.7" fill="none"/>'+luces+'</svg>';
  }
  return fondo;
}

function cielo(n){
  const [cenit,medio,bajo]=horas[n];
  const cintas=['#bd4133','#f4c75e','#368a84','#fae2a7','#cb5631'];
  let banderas='';
  for(let j=0;j<12;j++){
    const t=(j+.5)/12, x=226*t, y=10+4*42*t*(1-t)-10*t;
    banderas+='<path fill="'+cintas[(j+n)%5]+'" transform="translate('+x+' '+y+') rotate('+(34-70*t)+')" d="M-8 0 8 0 -1 '+(j%2?23:19)+'Z"/>';
  }
  return `<div class="panorama" aria-hidden="true" style="--cenit:${cenit};--medio:${medio};--bajo:${bajo}">
    <i class="astro"></i><i class="nube"></i>
    <svg class="lejanos" viewBox="0 0 1000 130" preserveAspectRatio="none">${casitas(n,false)}${casitas(n,true)}</svg>
    <svg class="hito" viewBox="0 0 200 100" preserveAspectRatio="xMidYMax meet">
      ${n===3?'<path class="vapor" fill="#fff5dd" opacity=".59" d="M42 17Q37 9 50 9Q49 4 58 5C60 0 73 1 76 5Q91 4 91 10L65 11Q50 11 45 17Z"/>':''}
      ${hito(n)}
    </svg>
    ${detalles(n)}
    <svg class="tendido" viewBox="0 0 228 83">
      <path d="M0 10Q113 89 226 0" stroke="#342723" stroke-width="3" fill="none"/>
      <g stroke="#4c2b20" stroke-width=".85">${banderas}</g>
    </svg>
    <i class="vuelo"></i></div>`;
}

const mapa=document.getElementById('map'), box=document.getElementById('mapScroll');
const root=document.documentElement;
const quieto=()=>root.dataset.motion==='reduced'||root.dataset.effects==='light'||root.classList.contains('modesto')||document.hidden;
let seguimiento=null;

function montar(evento){
  const regreso=evento?.detail;
  const seleccion=regreso && mapa.querySelector('.parada[aria-current]')?.textContent;
  seguimiento?.();
  seguimiento=null;
  const grupos=[...box.querySelectorAll('.journey-barrio[data-barrio]')];
  if(!grupos.length)return;
  const abortar=new AbortController(), signal=abortar.signal;
  const nav=document.createElement('nav');
  nav.className='recorrido';nav.setAttribute('aria-label','Ir a un barrio');
  const nombres=grupos.map(g=>g.querySelector('h2').textContent);
  const construir=(clase,etiqueta,i)=>{
    const b=document.createElement('button');
    b.type='button';b.className=clase;b.textContent=etiqueta;
    b.addEventListener('click',()=>ir(i??activo+(clase==='previa'?-1:1)));
    nav.append(b);
    return b;
  };
  const anterior=construir('previa','Anterior');
  const destinos=nombres.map((nombre,i)=>construir('parada',nombre,i));
  const siguiente=construir('proxima','Siguiente');
  mapa.insertBefore(nav,box);
  // Clases en vez de :has(): cambiar un cartel no obliga a recalcular los estilos de todo el mapa.
  mapa.classList.add('con-recorrido');box.classList.add('con-panorama');
  let activo=-1, pedido=null, frame=0, animacion=null, tocado=false;
  const abierto=performance.now();

  grupos.forEach((g,i)=>{
    if(g.querySelector('.panorama')){   // el mapa ya estaba armado: sólo se repite la entrada
      g.removeAttribute('data-entro');g.removeAttribute('data-animar');
      return;
    }
    g.insertAdjacentHTML('afterbegin',cielo(i));g.classList.add('con-panorama');
    g.querySelectorAll('.lvl').forEach((nivel,j)=>{
      nivel.style.setProperty('--orden',j);
      const punto=document.createElement('span');
      punto.className='estacion';
      punto.setAttribute('aria-hidden','true');
      if(nivel.hasAttribute('aria-current'))punto.innerHTML='<i class="colectivo"></i>';
      nivel.append(punto);
    });
  });
  function elegir(i){
    if(i===activo||!grupos[i])return;
    activo=i;
    destinos.forEach((b,j)=>{
      if(i===j)b.setAttribute('aria-current','location');
      else b.removeAttribute('aria-current');
    });
    for(const [boton,k,accion] of [[anterior,i-1,'Anterior'],[siguiente,i+1,'Siguiente']]){
      boton.disabled=!grupos[k];
      boton.firstChild.data=nombres[k]||accion;   // cambia el texto sin sacar ni poner nodos
      boton.setAttribute('aria-label',grupos[k]?'Ir a '+nombres[k]:'Barrio '+accion.toLowerCase());
    }
  }
  function medir(){
    frame=0;
    if(pedido!==null||mapa.classList.contains('off'))return;
    const r=box.getBoundingClientRect();
    const punto=r.top+r.height*.45;
    let mejor=0,dist=Infinity;
    grupos.forEach((g,i)=>{
      const p=g.getBoundingClientRect(),d=Math.abs(p.top+p.height/2-punto);
      if(d<dist){mejor=i;dist=d;}
    });
    if(box.scrollTop<2)mejor=0;
    else if(box.scrollHeight-box.scrollTop-box.clientHeight<2)mejor=grupos.length-1;
    elegir(mejor);
  }
  function leer(){if(!frame)frame=requestAnimationFrame(medir);}
  function parar(){
    if(animacion)cancelAnimationFrame(animacion);
    animacion=null;pedido=null;
  }
  function ir(i){
    if(!grupos[i])return;
    tocado=true;parar();
    elegir(i);pedido=i;
    const g=grupos[i], inicio=box.scrollTop, r=box.getBoundingClientRect(), p=g.getBoundingClientRect();
    const escala=r.height/box.offsetHeight;
    const destino=inicio+(p.top-r.top-Math.max(6,(r.height-p.height)*.42))/escala;
    // En horizontal la parada puede quedar en la segunda hilera de locales.
    const fila=g.querySelector('.lvl[aria-current]')?.closest('.row')?.getBoundingClientRect();
    const minimo=fila && fila.height+12*escala<=r.height ? inicio+(fila.bottom-r.bottom)/escala+8 : 0;
    const fin=Math.min(box.scrollHeight-box.clientHeight,Math.max(0,destino,minimo));
    const t0=performance.now(), dur=Math.min(520,245+.12*Math.abs(fin-inicio));
    function paso(t){
      const u=quieto()||Math.abs(inicio-fin)<2?1:Math.max(0,Math.min(1,(t-t0)/dur));
      box.scrollTop=inicio+(fin-inicio)*u*u*(3-2*u);
      if(u<1){animacion=requestAnimationFrame(paso);return;}
      animacion=null;
      grupos.forEach(b=>b.removeAttribute('data-destino'));
      g.setAttribute('data-destino','');
      if(!quieto())g.querySelector('.calle').animate(
        [{translate:'0 -5px'},{translate:'0 2px',offset:.6},{translate:'0 0'}],
        {duration:300,easing:'steps(4,end)',id:'llegada'});
    }
    paso(t0);
  }
  function soltar(){
    tocado=true;parar();grupos.forEach(g=>g.removeAttribute('data-destino'));leer();
  }
  box.addEventListener('scroll',leer,{passive:true,signal});
  for(const evento of ['pointerdown','touchstart','wheel','keydown']){
    box.addEventListener(evento,soltar,{passive:true,signal});
  }
  box.addEventListener('focusin',evento=>{
    const i=grupos.indexOf(evento.target.closest('.journey-barrio'));
    if(i<0)return;
    parar();elegir(i);pedido=i;
  },{signal});
  window.addEventListener('resize',soltar,{passive:true,signal});
  // Si el barrio actual es sólo para Asociados, el mapa abre en el primero, que es el que puede rejugar.
  const actual=grupos.findIndex(g=>g.hasAttribute('data-current')&&!g.querySelector('.aso'));
  const recordado=regreso?.barrio!=null ? grupos.findIndex(g=>g.dataset.barrio===regreso.barrio) : nombres.indexOf(seleccion);
  elegir(recordado>=0 ? recordado : Math.max(0,actual));
  pedido=activo;
  // Mientras el mapa se desliza no arranca ni sigue ninguna animación: se retoman al frenar.
  // La entrada de los locales es sólo para los barrios que se ven al abrir.
  const asomados=new Map();
  let frenado=null, deslizo=false;
  function mostrar(){
    for(const [g,visible] of asomados){
      g.toggleAttribute('data-visible',visible);
      if(visible&&!g.hasAttribute('data-entro')){
        g.setAttribute('data-entro','');
        if(!deslizo&&!quieto())g.setAttribute('data-animar','');
      }
    }
    asomados.clear();
  }
  function frenar(){
    frenado=null;
    box.removeAttribute('data-desliza');
    mostrar();
  }
  let ultimoTope=0;
  box.addEventListener('scroll',()=>{
    // Ubicar el mapa al abrirlo también avisa como un deslizamiento.
    if(mapa.classList.contains('off')||performance.now()-abierto<250&&!tocado){ultimoTope=box.scrollTop;return;}
    if(Math.abs(box.scrollTop-ultimoTope)<1)return;
    ultimoTope=box.scrollTop;deslizo=true;
    if(frenado===null)box.setAttribute('data-desliza','');
    clearTimeout(frenado);frenado=setTimeout(frenar,140);
  },{passive:true,signal});
  const visibles=new IntersectionObserver(entries=>{
    for(const e of entries)asomados.set(e.target,e.isIntersecting);
    if(frenado===null)mostrar();
  },{root:box,threshold:.025});
  grupos.forEach(g=>visibles.observe(g));
  const preferencias=new MutationObserver(()=>{
    if(quieto())for(const g of grupos){
      g.removeAttribute('data-animar');
      g.querySelector('.calle').getAnimations().forEach(a=>{if(a.id==='llegada')a.cancel();});
    }
  });
  preferencias.observe(root,{attributes:true,attributeFilter:['data-effects','data-motion']});
  seguimiento=()=>{
    preferencias.disconnect();
    abortar.abort();parar();cancelAnimationFrame(frame);clearTimeout(frenado);box.removeAttribute('data-desliza');visibles.disconnect();nav.remove();
  };
}
// Los barrios fuera de la vista no se calculan (content-visibility en barrios.css). Para que el recorrido mida lo
// mismo de entrada, reservan el alto de un barrio ya dibujado.
let anchoMedido=0;
function reservar(){
  const g=box.querySelector('.journey-barrio:not([data-current])');
  if(!g||!box.clientWidth)return;
  anchoMedido=box.clientWidth;
  g.style.contentVisibility='visible';
  const alto=g.offsetHeight;
  g.style.contentVisibility='';
  if(alto)box.style.setProperty('--alto-barrio',alto+'px');
}
new ResizeObserver(()=>{if(box.clientWidth!==anchoMedido)reservar();}).observe(box);
mapa.addEventListener('armar-cuadras',e=>{
  const nuevo=!box.querySelector('.panorama');
  montar(e);
  if(nuevo)reservar();
});
// Con el inicio quieto se deja armado el mapa, así abre enseguida.
const inicio=document.getElementById('home');
let armado=null, esperas=0;
function adelantar(){
  clearTimeout(armado);
  if(inicio.classList.contains('off'))return;
  // Después del tablero 3D, para no sumarse a su carga.
  armado=setTimeout(()=>{
    if(!window.__g3d&&++esperas<4){adelantar();return;}
    const armar=()=>{if(!inicio.classList.contains('off')&&!document.hidden)mapa.dispatchEvent(new Event('preparar'));};
    if(window.requestIdleCallback)requestIdleCallback(armar,{timeout:3000});else armar();
  },1800);
}
new MutationObserver(adelantar).observe(inicio,{attributes:true,attributeFilter:['class']});
adelantar();
if(box.querySelector('.journey-barrio[data-barrio]')){montar();reservar();}
