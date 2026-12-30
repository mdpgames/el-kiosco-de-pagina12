// Imágenes de los modelos, descomprimidas fuera del hilo que mueve la pantalla.
// Con una imagen común, el navegador la descomprime recién al subirla a la placa y frena todo mientras tanto.
// La textura sale siempre con flipY en falso: WebGL no puede dar vuelta un ImageBitmap al subirlo.
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
// Los navegadores que ignoran estas opciones cambian los colores o los bordes transparentes: siguen con la imagen común.
const opciones = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
const ua = navigator.userAgent, safari = /^((?!chrome|android).)*safari/i.test(ua);
const viejo = safari && +(ua.match(/Version\/(\d+)/)?.[1] || 0) < 17 || +(ua.match(/Firefox\/(\d+)/)?.[1] || 99) < 98;

export async function cargarTextura(url) {
  let t = null;
  if (typeof createImageBitmap === 'function' && !viejo) {
    try {
      const r = await fetch(url);
      if (r.ok) t = new THREE.Texture(await createImageBitmap(await r.blob(), opciones));
    } catch (e) { t = null; }
  }
  t ||= await loader.loadAsync(url);
  t.flipY = false; t.needsUpdate = true;
  return t;
}

// Dejar que la pantalla dibuje un cuadro entre dos trabajos pesados. En una pestaña oculta no hay cuadros: sigue igual.
export const ceder = () => new Promise((r) => {
  const plazo = setTimeout(r, 120);
  requestAnimationFrame(() => { clearTimeout(plazo); setTimeout(r); });
});
