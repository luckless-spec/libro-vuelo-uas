import { Almacen } from '../almacen';
import { app } from '../app';
import { fechaCorta } from '../reglas';
import { datosVacios, type Datos } from '../tipos';
import { boton, campo, elegirArchivo, h } from '../ui';

const clave = (auto: string, nombre: string) => h('input', { type: 'password', autocomplete: auto, name: nombre, autocapitalize: 'off', spellcheck: false });

export async function acceso(): Promise<HTMLElement> {
  const estado = await app.almacen.estado();
  const caja = h('main', { clase: 'acceso' }, h('div', { clase: 'tapa' }, h('img', { src: './icono-192.png', alt: '', width: 72, height: 72 }), h('h1', {}, 'Libro de vuelo'), h('p', {}, 'Piloto a distancia de UAS')));
  const cuerpo = h('div', { clase: 'hoja' });
  caja.append(cuerpo);
  const entrar = (d: Datos) => { app.entrar(d); app.ir(app.propuestas().filas.length ? 'revisar' : 'libro'); };

  const elegirCodigo = (d: Datos, texto: string) => {
    const a = clave('new-password', 'codigo'), b = clave('new-password', 'repetir');
    const f = h('form', {}, h('h2', {}, 'Elige un código de acceso'),
      h('p', {}, 'Cifra tus datos en este iPhone. Si lo olvidas y no tienes una copia de seguridad, no se pueden recuperar.'),
      campo('Código (mínimo 6 caracteres)', a), campo('Repite el código', b));
    const seguir = boton(texto, async () => {
      if (a.value !== b.value) throw new Error('Los dos códigos no coinciden.');
      // Solo se sustituye un libro si esta pantalla ya nació con uno y se ha confirmado
      if (estado === 'bloqueado') await app.enCola(() => app.almacen.reemplazar(a.value, d)); else await app.enCola(() => app.almacen.crear(a.value, d));
      entrar(d);
    }, 'principal');
    seguir.type = 'submit'; f.addEventListener('submit', (e) => e.preventDefault());
    f.append(seguir); cuerpo.replaceChildren(f);
  };
  const restaurar = async () => {
    const archivo = await elegirArchivo('.json,application/json');
    if (!archivo) return;
    const bytes = new Uint8Array(await archivo.arrayBuffer()), c = clave('off', 'copia');
    cuerpo.replaceChildren(h('h2', {}, 'Restaurar una copia'), h('p', {}, archivo.name), campo('Contraseña de la copia', c),
      boton('Abrir la copia', async () => {
        const d: Datos = { ...datosVacios(), ...(await Almacen.restaurar(bytes, c.value)) };
        const que = `La copia tiene ${d.filas.length} ${d.filas.length === 1 ? 'salida' : 'salidas'}${d.ultimaCopia ? ` y es del ${fechaCorta(d.ultimaCopia)}` : ''}.`;
        if (estado === 'bloqueado' && !confirm(`${que} Sustituirá por completo el libro que hay en este iPhone, y no se puede deshacer. ¿Continuar?`)) return;
        elegirCodigo(d, 'Restaurar');
        cuerpo.prepend(h('p', { clase: 'nota' }, que));
      }, 'principal'),
      boton('Volver', () => app.pintar()));
  };

  if (estado === 'bloqueado') {
    const c = clave('current-password', 'codigo');
    const abrir = boton('Abrir', async () => {
      try { entrar({ ...datosVacios(), ...(await app.enCola(() => app.almacen.abrir(c.value))) }); } catch (e) { c.value = ''; c.focus(); throw e; }
    }, 'principal');
    abrir.type = 'submit';
    const f = h('form', { onsubmit: (e: Event) => e.preventDefault() }, campo('Código de acceso', c), abrir);
    cuerpo.append(f, h('details', {}, h('summary', {}, 'He olvidado el código'),
      h('p', {}, 'Solo puedes recuperar el libro desde una copia de seguridad.'), boton('Restaurar una copia', restaurar),
      boton('Borrar todo y empezar de cero', () => {
        if (confirm('Se borrarán todas las salidas guardadas en este iPhone. No se puede deshacer. ¿Borrar todo?')) elegirCodigo(datosVacios(), 'Borrar y empezar');
      }, 'peligro')));
  } else if (estado === 'nuevo') {
    elegirCodigo(datosVacios(), 'Empezar');
    cuerpo.append(boton('Ya tengo una copia de seguridad', restaurar));
  } else if (estado === 'perdido') {
    cuerpo.append(h('h2', {}, 'No encuentro tus datos'), h('p', {}, 'Este iPhone tenía un libro guardado, pero el sistema lo ha borrado. Restaura tu última copia de seguridad.'),
      boton('Restaurar una copia', restaurar, 'principal'), boton('Empezar un libro nuevo', () => elegirCodigo(datosVacios(), 'Empezar')));
  } else {
    cuerpo.append(h('h2', {}, 'No puedo guardar datos'), h('p', {}, 'Safari no permite guardar aquí. Sal de la navegación privada o añade la app a la pantalla de inicio y ábrela desde su icono.'), boton('Reintentar', () => app.pintar(), 'principal'));
  }
  if (!window.matchMedia('(display-mode: standalone)').matches && !(navigator as { standalone?: boolean }).standalone)
    cuerpo.before(h('p', { clase: 'instalar' }, 'Para instalarla: en Safari, toca Compartir y «Añadir a pantalla de inicio». Hazlo antes de crear el libro, porque la app instalada guarda sus datos aparte.'));
  return caja;
}
