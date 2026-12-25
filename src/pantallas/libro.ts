import { app } from '../app';
import { duracion, fechaCorta, leerLote, ordenar, proponer } from '../reglas';
import type { Fila } from '../tipos';
import { avisar, boton, h, hoy, opciones } from '../ui';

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
  const { filas, ajustes, pendientes, ignorados } = app.datos;
  const enEspera = pendientes.flatMap((p) => p.fila.vuelos);
  const recibidos = new Set(lote.vuelos.map((v) => v.id));
  const enLibro = new Set(filas.flatMap((f) => f.vuelos.map((v) => v.id)));
  const r = proponer([...lote.vuelos, ...enEspera.filter((v) => !recibidos.has(v.id) && !enLibro.has(v.id))], filas, ajustes, ignorados);
  await app.cambiar((d) => { d.pendientes = r.filas.map((fila) => ({ fila, avisos: r.avisos.filter((x) => x.filaId === fila.id).map((x) => x.texto) })); });
  try { await navigator.clipboard.writeText(''); } catch { /* el portapapeles no se deja vaciar */ }
  const partes = [r.filas.length ? '' : 'No hay vuelos nuevos.', lote.fallos.length ? `El botón no pudo leer: ${lote.fallos.join('; ')}.` : '', ...r.cambios].filter(Boolean);
  app.ir(r.filas.length ? 'revisar' : 'libro');
  if (partes.length) avisar(partes.join(' '), lote.fallos.length > 0 || r.cambios.length > 0);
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

export function libro(): HTMLElement {
  const d = app.datos, m = h('main');
  const ver = ordenar(d.filas).filter((f) => app.filtro === 'todo' || f.operador === app.filtro).reverse();
  const seg = ver.reduce((s, f) => s + (f.segundos ?? 0), 0);
  m.append(h('header', { clase: 'resumen' }, h('h1', {}, 'Libro de vuelo'),
    d.filas.length > 0 && h('p', {}, h('strong', {}, duracion(seg)), ` en ${ver.length} ${ver.length === 1 ? 'salida' : 'salidas'}`)));
  if (d.pendientes.length) m.append(h('div', { clase: 'llamada' }, h('p', {}, d.pendientes.length === 1 ? 'Tienes 1 salida por revisar.' : `Tienes ${d.pendientes.length} salidas por revisar.`), boton('Revisar', () => app.ir('revisar'), 'principal')));
  const dias = d.ultimaCopia ? (Date.parse(hoy()) - Date.parse(d.ultimaCopia)) / 86400000 : Infinity;
  if (d.filas.length && dias > 30) m.append(h('div', { clase: 'llamada suave' }, h('p', {}, d.ultimaCopia ? `Tu última copia de seguridad es del ${fechaCorta(d.ultimaCopia)}.` : 'Aún no tienes copia de seguridad.'), boton('Hacer copia', () => { app.seccion = 'copia'; app.ir('ajustes'); })));
  m.append(boton('Pegar vuelos', pegar, d.pendientes.length ? '' : 'principal'));
  if (!d.filas.length) {
    m.append(h('div', { clase: 'vacio' }, h('h2', {}, 'Tu libro está vacío'), h('p', {}, 'Empieza cargando el Excel que ya tienes. Después instala el botón de AirData para traer los vuelos nuevos.'),
      boton('Cargar mi Excel', () => { app.seccion = 'historico'; app.ir('ajustes'); }), boton('Instalar el botón de AirData', () => { app.seccion = 'boton'; app.ir('ajustes'); })));
    return m;
  }
  m.append(opciones('Operador', [['todo', 'Todo'], ['personal', 'Personal'], ['servicio', `${d.ajustes.nombreServicio} *`]], app.filtro, (v) => { app.filtro = v; app.pintar(); }));
  let ano = '';
  let lista = h('ul', { clase: 'renglones' });
  for (const f of ver) {
    const a = f.fecha.slice(0, 4) || ano || 'Sin fecha';
    if (a !== ano) { ano = a; lista = h('ul', { clase: 'renglones' }); m.append(h('h2', { clase: 'ano' }, a), lista); }
    lista.append(h('li', {}, h('button', { type: 'button', clase: 'renglon', onclick: () => app.ir('editar', f.id) },
      h('span', { clase: 'dia' }, f.fecha ? fechaCorta(f.fecha).slice(0, 5) : 'Sin fecha'),
      h('span', { clase: 'datos' }, h('span', { clase: 'lugar' }, f.lugar || 'Sin lugar', marca(f)), franja(f), f.duda && h('span', { clase: 'duda' }, f.duda)),
      h('span', { clase: 'tiempo' }, duracion(f.segundos), h('small', {}, aterrizajes(f.aterrizajes))))));
  }
  if (!ver.length) m.append(h('p', {}, 'No hay salidas con este operador.'));
  return m;
}
