// ¿Hay placa de video? Con la aceleración por hardware apagada, el navegador dibuja el 3D con el procesador.
// Ahí redibujar la calle entera cuesta más de 100 ms: se guarda como foto y sólo se dibuja lo que cambia.
const nombre = (() => {
  const c = document.createElement('canvas'), gl = c.getContext('webgl2', { powerPreference: 'high-performance' });
  if (!gl) return '';
  const x = gl.getExtension('WEBGL_debug_renderer_info');
  const n = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return n;
})();
export const sinPlaca = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(nombre);

// Celulares modestos (Samsung A12 y parecidos): arrancan con la calle y la plaza quietas y con menos puntos, sin esperar a
// trabarse. Se reconocen por el chip gráfico, o porque el juego ya anduvo lento en ese aparato hace poco.
const CLAVE = 'kiosco-liviano', DIAS = 3 * 864e5;
const recordado = () => { try { return Date.now() - (+localStorage.getItem(CLAVE) || 0) < DIAS; } catch { return false; } };
const chip = /PowerVR|Mali-(?:4|T\d|G31|G51|G52|G57)|Adreno[^\d]{0,8}[3-5]\d\d\b/i.test(nombre);
export const modesto = !sinPlaca && (chip || recordado());
export function recordarLento() { try { localStorage.setItem(CLAVE, String(Date.now())); } catch {} }
if (modesto) document.documentElement.classList.add('modesto');
