import { app } from '../app';
import { duracion, fechaCorta, leerLote, ordenar, proponer } from '../reglas';
import { categoriaDe, nombreDron, resumir } from '../horas';
import type { Fila } from '../tipos';
import { avisar, boton, h, hoy, opciones, reloj } from '../ui';

const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** Franja de la salida con cada vuelo en su sitio */
export function franja(f: Fila): HTMLElement | null {
  if (!f.salida || !f.llegada) return null;
  const ini = min(f.salida), total = Math.max(1, (min(f.llegada) - ini + 1440) % 1440);
  const barra = h('span', { clase: 'barra', 'aria-hidden': 'true' }, f.vuelos.map((v) => {
    const b = h('i');
    b.style.left = `${Math.min(98, (((min(v.salida.slice(11)) - ini + 1440) % 1440) / total) * 100)}%`;
    b.style.width = `${Math.max(2, (v.segundos / 60 / total) * 100)}%`;
    return b;
  }));
  return h('span', { clase: 'franja' }, f.salida, barra, f.llegada);
}
export const marca = (f: Fila) => (f.operador === 'servicio' ? h('b', { clase: 'marca', title: app.datos.ajustes.nombreServicio, 'aria-label': `(${app.datos.ajustes.nombreServicio})` }, '*') : null);
export const aterrizajes = (n: number | null) => (n === null ? '' : n === 1 ? '1 aterrizaje' : `${n} aterrizajes`);

/** Incorpora lo copiado por el botón a la lista de salidas por revisar */
export async function recibir(texto: string): Promise<void> {
  const lote = leerLote(texto);
  const recibidos = new Set(lote.vuelos.map((v) => v.id));
  await app.cambiar((d) => {
    d.pendientes = [...lote.vuelos, ...d.pendientes.filter((v) => !recibidos.has(v.id))];
    const { cambios } = proponer(d.pendientes, d.filas, d.ajustes, d.ignorados);
    d.avisos = [...lote.fallos.map((x) => `Al leer AirData: ${x}.`), ...cambios];
    const vistos = new Set([...d.ignorados, ...d.filas.flatMap((f) => f.vuelos.map((v) => v.id))]);
    d.pendientes = d.pendientes.filter((v) => !vistos.has(v.id));
  });
  const n = app.propuestas().filas.length;
  try { await navigator.clipboard.writeText(''); } catch { /* el portapapeles no se deja vaciar */ }
  app.ir(n ? 'revisar' : 'libro');
  if (!n) avisar('No hay vuelos nuevos.');
}
async function pegar() {
  let t: string;
  try { t = await navigator.clipboard.readText(); } catch { return app.ir('pegar'); }
  try { await recibir(t); } catch (e) { app.ir('pegar'); throw e; }
}
export function pantallaPegar(): HTMLElement {
  const t = h('textarea', { rows: 6, 'aria-label': 'Vuelos copiados', placeholder: 'Mantén pulsado aquí y elige Pegar' });
  return h('main', {}, h('h1', {}, 'Pegar vuelos'), h('p', {}, 'Pega aquí lo que copiaste con el botón «Pasar al libro» en AirData.'), t,
    boton('Continuar', () => recibir(t.value), 'principal'), boton('Volver al libro', () => app.ir('libro')));
}

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export const filtroOperador = () => opciones('Operador', [['todo', 'Todo'], ['personal', 'Personal'], ['servicio', `${app.datos.ajustes.nombreServicio} *`]], app.filtro, (v) => { app.filtro = v; app.pintar(); });
export const filtradas = () => ordenar(app.datos.filas).filter((f) => app.filtro === 'todo' || f.operador === app.filtro);
/** Total de horas del filtro actual */
export function total(ver: Fila[]): HTMLElement {
  const { total: t } = resumir(ver);
  return h('section', { clase: 'total' }, h('p', {}, 'Tiempo de vuelo'), reloj(t.segundos < 60 ? duracion(t.segundos) : duracion(t.segundos - (t.segundos % 60))),
    h('p', {}, `en ${t.salidas} ${t.salidas === 1 ? 'salida' : 'salidas'} y ${aterrizajes(t.aterrizajes)}`));
}
function renglon(f: Fila): HTMLElement {
  const d = f.fecha ? new Date(f.fecha + 'T12:00:00Z') : null, cat = categoriaDe(f);
  return h('li', {}, h('button', { type: 'button', clase: 'renglon', onclick: () => app.ir('editar', f.id) },
    h('span', { clase: 'dia' }, d ? [h('b', {}, f.fecha.slice(8)), h('small', {}, DIAS[d.getUTCDay()])] : h('small', {}, 'Sin fecha')),
    h('span', { clase: 'datos' },
      h('span', { clase: 'lugar' }, f.lugar || 'Sin lugar', marca(f)),
      h('span', { clase: 'dron' }, nombreDron(f.dronTexto) || 'Sin dron anotado'),
      f.vuelos.length > 0 ? franja(f) : f.salida && h('span', { clase: 'franja' }, `${f.salida} a ${f.llegada}`),
      f.duda && h('span', { clase: 'duda' }, f.duda)),
    h('span', { clase: 'tiempo' }, h('b', {}, duracion(f.segundos)), h('small', {}, aterrizajes(f.aterrizajes)), cat && h('span', { clase: 'categoria' }, cat === 'otro' ? 'Otro' : cat))));
}

export function libro(): HTMLElement {
  const d = app.datos, m = h('main'), ver = filtradas();
  m.append(h('h1', {}, 'Libro de vuelo'));
  if (d.avisos.length) m.append(h('div', { clase: 'nota' }, d.avisos.map((x) => h('p', {}, x)), boton('Entendido', async () => { await app.cambiar((e) => { e.avisos = []; }); app.pintar(); })));
  if (d.filas.length) m.append(filtroOperador(), total(ver));
  const porRevisar = app.propuestas().filas.length;
  if (porRevisar) m.append(h('div', { clase: 'llamada' }, h('p', {}, porRevisar === 1 ? 'Tienes 1 salida por revisar.' : `Tienes ${porRevisar} salidas por revisar.`), boton('Revisar', () => app.ir('revisar'), 'principal')));
  m.append(boton('Pegar vuelos', pegar, porRevisar ? '' : 'principal'));
  const dias = d.ultimaCopia ? (Date.parse(hoy()) - Date.parse(d.ultimaCopia)) / 86400000 : Infinity;
  if (d.filas.length && dias > 30) m.append(h('div', { clase: 'llamada suave' }, h('p', {}, d.ultimaCopia ? `Tu última copia de seguridad es del ${fechaCorta(d.ultimaCopia)}.` : 'Aún no tienes copia de seguridad.'), boton('Hacer copia', () => { app.seccion = 'copia'; app.ir('ajustes'); })));
  if (!d.filas.length) {
    m.append(h('div', { clase: 'hoja' }, h('h2', {}, 'Tu libro está vacío'), h('p', {}, 'Empieza cargando el Excel que ya tienes. Después instala el botón de AirData para traer los vuelos nuevos.'),
      boton('Cargar mi Excel', () => { app.seccion = 'historico'; app.ir('ajustes'); }), boton('Instalar el botón de AirData', () => { app.seccion = 'boton'; app.ir('ajustes'); })));
    return m;
  }
  // Una fila sin fecha acompaña a la anterior del libro
  const meses = new Map<string, Fila[]>();
  let mes = '';
  for (const f of ver) { mes = f.fecha.slice(0, 7) || mes; meses.set(mes, [...(meses.get(mes) ?? []), f]); }
  for (const [k, fs] of [...meses].reverse()) {
    m.append(h('section', { clase: 'mes' }, h('header', {}, h('h2', {}, k ? `${MESES[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}` : 'Sin fecha'), h('span', {}, duracion(resumir(fs).total.segundos))),
      h('ul', { clase: 'renglones' }, [...fs].reverse().map(renglon))));
  }
  if (!ver.length) m.append(h('p', {}, 'No hay salidas con este operador.'));
  return m;
}
