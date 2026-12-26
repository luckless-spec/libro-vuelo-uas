import { app } from '../app';
import { dron } from '../dibujo';
import { anosDe, barras, drones, mirar, vistaVacia } from '../filtros';
import { categoriaDe, nombreDron, resumir } from '../horas';
import { duracion, fechaCorta, leerLote, proponer } from '../reglas';
import type { Fila } from '../tipos';
import { avisar, boton, h, hoy, opciones, pagina, reloj } from '../ui';

const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** Franja de la salida con cada vuelo en su sitio */
export function franja(f: Fila): HTMLElement | null {
  if (!f.salida || !f.llegada) return null;
  if (!f.vuelos.length) return h('p', { clase: 'horario' }, `${f.salida} a ${f.llegada}`);
  const ini = min(f.salida), total = Math.max(1, (min(f.llegada) - ini + 1440) % 1440);
  const barra = h('span', { clase: 'barra', 'aria-hidden': 'true' }, f.vuelos.map((v) => {
    const b = h('i');
    b.style.left = `${Math.min(98, (((min(v.salida.slice(11)) - ini + 1440) % 1440) / total) * 100)}%`;
    b.style.width = `${Math.max(2, (v.segundos / 60 / total) * 100)}%`;
    return b;
  }));
  return h('span', { clase: f.operador === 'servicio' ? 'franja servicio' : 'franja' }, f.salida, barra, f.llegada);
}
export const marca = (f: Fila) => (f.operador === 'servicio' ? h('b', { clase: 'marca' }, `${app.datos.ajustes.nombreServicio} *`) : null);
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
  app.ir(n ? 'traer' : 'libro');
  if (!n) avisar('No hay vuelos nuevos.');
}
export async function pegar() {
  let t: string;
  try { t = await navigator.clipboard.readText(); } catch { return app.ir('pegar'); }
  try { await recibir(t); } catch (e) { app.ir('pegar'); throw e; }
}
export function pantallaPegar(): HTMLElement {
  const t = h('textarea', { rows: 6, 'aria-label': 'Vuelos copiados', placeholder: 'Mantén pulsado aquí y elige Pegar' });
  return pagina('Pegar vuelos', [], h('p', {}, 'Pega aquí lo que copiaste con el botón «Pasar al libro» en AirData.'), t,
    boton('Continuar', () => recibir(t.value), 'principal'), boton('Volver', () => app.ir('traer')));
}

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const salidas = (n: number) => `${n} ${n === 1 ? 'salida' : 'salidas'}`;
export const minutos = (s: number) => reloj(s < 60 ? duracion(s) : duracion(s - (s % 60)));
/** Vuelve a pintar sin perder el sitio ni el foco */
async function repintar(foco: string): Promise<void> {
  const fichas = document.querySelector('.fichas')?.scrollLeft ?? 0;
  await app.pintar();
  const f = document.querySelector('.fichas'); if (f) f.scrollLeft = fichas;
  if (foco) document.querySelector<HTMLElement>(foco)?.focus({ preventScroll: true });
  // El año elegido, siempre a la vista
  const a = document.querySelector<HTMLElement>('.pestanas [aria-pressed=true]'); if (a) a.parentElement!.scrollLeft = a.offsetLeft - (a.parentElement!.clientWidth - a.offsetWidth) / 2;
}
export const filtroOperador = () => opciones('Operador', [['todo', 'Todo'], ['personal', 'Personal'], ['servicio', `${app.datos.ajustes.nombreServicio} *`]], app.filtro, (v) => { app.filtro = v; void repintar(`.cielo input[value=${v}]`); });
/** Barra con la parte de cada operador */
export function reparto(personal: number, servicio: number, max: number): HTMLElement {
  const parte = (n: number, clase: string) => { if (!n) return null; const e = h('i', { clase }); e.style.width = `${(n / Math.max(1, max)) * 100}%`; return e; };
  return h('span', { clase: 'reparto', 'aria-hidden': 'true' }, parte(personal, ''), parte(servicio, 'servicio'));
}
export const porOperador = (fs: Fila[]) => {
  const servicio = fs.reduce((s, f) => s + (f.operador === 'servicio' ? f.segundos ?? 0 : 0), 0);
  return [fs.reduce((s, f) => s + (f.segundos ?? 0), 0) - servicio, servicio] as const;
};

let sitio = 50; // dónde estaba el dron del gráfico, para que se desplace
function grafico(): HTMLElement {
  const v = app.vista, bs = barras(app.datos.filas, app.filtro, v), max = Math.max(1, ...bs.map((b) => b.personal + b.servicio));
  const tramo = (n: number, clase: string) => { if (!n) return null; const e = h('i', { clase }); e.style.height = `${Math.max(2, Math.round((n / max) * 138))}px`; return e; };
  const elegida = v.mes ? bs.findIndex((b) => b.clave === v.mes) : bs.map((b) => b.personal + b.servicio > 0).lastIndexOf(true);
  const x = elegida < 0 ? 50 : ((elegida + 0.5) / bs.length) * 100, vuela = dron(v.dron || claveUsual()), poner = (n: number) => { vuela.style.left = `clamp(40px, ${n}%, calc(100% - 40px))`; };
  poner(sitio); requestAnimationFrame(() => requestAnimationFrame(() => poner(x))); sitio = x;
  return h('div', { clase: 'horizonte' }, h('div', { clase: 'vuela' }, vuela), h('div', { clase: 'grafico', role: 'group', 'aria-label': v.ano ? 'Horas por mes' : 'Horas por año' }, bs.map((b, i) => {
    const t = b.personal + b.servicio, horas = (t / 3600).toFixed(1).replace('.', ','), activa = !!v.ano && v.mes === b.clave;
    return h('button', { type: 'button', id: `b-${b.clave}`, disabled: !t && !activa, clase: v.mes && !activa ? 'apagada' : '', 'aria-pressed': v.ano ? String(activa) : null, 'aria-label': `${v.ano ? MESES[i] : b.clave}, ${duracion(t)}`,
      onclick: () => { if (v.ano) v.mes = activa ? '' : b.clave; else v.ano = b.clave; void repintar(v.mes ? `#b-${b.clave}` : v.ano ? `#a-${v.ano}` : ''); } },
      h('span', { clase: 'alto' }, tramo(b.servicio, 'servicio'), tramo(b.personal, '')), h('span', { clase: 'reflejo' }, tramo(b.personal, ''), tramo(b.servicio, 'servicio')),
      h('b', {}, t ? (v.ano ? horas : `${horas} h`) : ''), h('span', { clase: 'eje' }, v.ano ? MESES[i][0].toUpperCase() : b.clave));
  })));
}
const claveUsual = () => drones(app.datos.filas, app.filtro, app.vista)[0]?.id ?? '';

function cabecera(ver: Fila[]): HTMLElement {
  const v = app.vista, { total: t } = resumir(ver), anos = anosDe(app.datos.filas);
  const cuando = v.mes ? ` de ${MESES[Number(v.mes) - 1]} de ${v.ano}` : v.ano ? ` de ${v.ano}` : '';
  const ano = (a: string, texto: string) => h('button', { type: 'button', id: `a-${a || 'todos'}`, 'aria-pressed': String(v.ano === a), onclick: () => { v.ano = a; v.mes = ''; void repintar(`#a-${a || 'todos'}`); } }, texto);
  return h('header', { clase: 'cielo grande' }, h('h1', {}, 'Libro de vuelo'), minutos(t.segundos),
    h('p', { clase: 'resumen' }, `en ${salidas(t.salidas)}${cuando}${t.aterrizajes ? `, ${aterrizajes(t.aterrizajes)}` : ''}`),
    grafico(), filtroOperador(), h('div', { clase: 'pestanas', role: 'group', 'aria-label': 'Año' }, ano('', 'Todos los años'), anos.map((a) => ano(a, a))));
}

function detalle(f: Fila): HTMLElement {
  const dato = (k: string, x: string | false | null | undefined) => (x ? [h('dt', {}, k), h('dd', {}, x)] : []);
  const cat = categoriaDe(f);
  return h('div', { clase: 'detalle' }, franja(f), f.duda && h('p', { clase: 'duda' }, f.duda), h('dl', {},
    dato(f.vuelos.length === 1 ? 'Vuelo' : 'Vuelos', f.vuelos.length > 0 && [...f.vuelos].sort((a, b) => a.salida.localeCompare(b.salida)).map((v) => duracion(v.segundos)).join(', ')),
    dato('Aterrizajes', f.aterrizajes === null ? '' : String(f.aterrizajes)), dato('Operador', f.operador === 'servicio' ? app.datos.ajustes.nombreServicio : 'Personal'),
    dato('Actividad', f.actividad), dato('Categoría', !f.actividad.includes(cat) && cat !== 'otro' && cat), dato('Registro', f.registro), dato('Notas', f.observaciones)),
    boton('Corregir esta salida', () => { app.volverA = f.id; app.ir('editar', f.id); }, 'borde'));
}
function renglon(f: Fila, max: number): HTMLElement {
  const d = f.fecha ? new Date(f.fecha + 'T12:00:00Z') : null, cat = categoriaDe(f), abierta = app.abierta === f.id;
  return h('li', { id: `f-${f.id}` }, h('button', { type: 'button', clase: 'renglon', 'aria-expanded': String(abierta), onclick: () => { app.abierta = abierta ? '' : f.id; pintarLista(); (document.getElementById(`f-${f.id}`)?.firstChild as HTMLElement | null)?.focus({ preventScroll: true }); } },
    h('span', { clase: 'dia' }, d ? [h('b', {}, String(Number(f.fecha.slice(8)))), h('small', {}, DIAS[d.getUTCDay()])] : h('small', {}, 'Sin fecha')),
    h('span', { clase: 'datos' }, h('span', { clase: 'lugar' }, f.lugar || 'Sin lugar', marca(f)), h('small', {}, nombreDron(f.dronTexto) || 'Sin dron anotado'), f.duda && !abierta && h('span', { clase: 'duda' }, 'Tiene algo que comprobar')),
    h('span', { clase: 'tiempo' }, h('b', {}, duracion(f.segundos)), cat && h('small', {}, cat === 'otro' ? 'Otro' : cat)),
    reparto(f.operador === 'servicio' ? 0 : f.segundos ?? 0, f.operador === 'servicio' ? f.segundos ?? 0 : 0, max)), abierta && detalle(f));
}
function lista(ver: Fila[]): HTMLElement {
  const caja = h('div', { id: 'lista' }), max = Math.max(1, ...app.datos.filas.map((f) => f.segundos ?? 0));
  if (!ver.length) {
    caja.append(h('p', { clase: 'vacio' }, 'No hay salidas con estos filtros.'), boton('Quitar los filtros', () => { app.vista = vistaVacia(); app.filtro = 'todo'; return repintar(''); }, 'borde'));
    return caja;
  }
  // Una fila sin fecha acompaña a la anterior del libro
  const meses = new Map<string, Fila[]>();
  let mes = '';
  for (const f of ver) { mes = f.fecha.slice(0, 7) || mes; meses.set(mes, [...(meses.get(mes) ?? []), f]); }
  for (const [k, fs] of [...meses].reverse()) {
    const m = MESES[Number(k.slice(5)) - 1];
    caja.append(h('section', { clase: 'mes' }, h('header', {}, h('h2', {}, k ? `${m[0].toUpperCase()}${m.slice(1)} ${k.slice(0, 4)}` : 'Sin fecha'), h('span', {}, duracion(resumir(fs).total.segundos))),
      h('ul', {}, [...fs].reverse().map((f) => renglon(f, max)))));
  }
  return caja;
}
const viendo = () => mirar(app.datos.filas, app.filtro, app.vista);
const pintarLista = () => document.getElementById('lista')?.replaceWith(lista(viendo()));

/** Fichas de cada dron, que sirven de filtro */
function fichas(): HTMLElement | null {
  const v = app.vista, ds = drones(app.datos.filas, app.filtro, v);
  if (ds.length < 2) return null;
  const elegir = (id: string) => () => { v.dron = v.dron === id ? '' : id; void repintar(`.fichas [data-dron="${CSS.escape(id)}"]`); };
  return h('section', { clase: 'elegir' }, h('h2', {}, ds.find((d) => d.id === v.dron)?.nombre ?? 'Elige un dron'),
    h('div', { clase: 'fichas', role: 'group', 'aria-label': 'Dron' }, ds.map((d) => h('button', { type: 'button', 'data-dron': d.id, 'aria-pressed': String(v.dron === d.id), onclick: elegir(d.id) }, h('b', {}, d.nombre.replace(/^DJI /i, '')), h('small', {}, d.segundos ? duracion(d.segundos - (d.segundos >= 60 ? d.segundos % 60 : 0)) : '0 min'), dron(d.id)))),
    v.dron && boton('Ver todos los drones', elegir(v.dron), 'borde'));
}

export function libro(): HTMLElement {
  const d = app.datos, n = app.propuestas().filas.length;
  const avisos = d.avisos.length > 0 && h('div', { clase: 'nota' }, d.avisos.map((x) => h('p', {}, x)), boton('Entendido', async () => { await app.cambiar((e) => { e.avisos = []; }); app.pintar(); }));
  const tira = h('div', { clase: 'tira' }, h('p', {}, n ? (n === 1 ? '1 salida nueva por revisar' : `${n} salidas nuevas por revisar`) : '¿Has volado?'),
    n ? boton('Revisar', () => app.ir('traer'), 'principal') : boton('Pegar vuelos', pegar, 'principal'));
  if (!d.filas.length) return h('main', {}, h('header', { clase: 'cielo' }, h('h1', {}, 'Libro de vuelo')), tira, h('div', { clase: 'cuerpo' }, avisos,
    h('div', { clase: 'hoja' }, h('h2', {}, 'Tu libro está vacío'), h('p', {}, 'Empieza cargando el Excel que ya tienes. Después instala el botón de AirData para traer los vuelos nuevos.'),
      boton('Cargar mi Excel', () => { app.seccion = 'historico'; app.ir('ajustes'); }), boton('Instalar el botón de AirData', () => { app.seccion = 'boton'; app.ir('ajustes'); }))));
  // Un año o un dron que ya no está en el libro no puede seguir filtrando
  const v = app.vista;
  if (v.ano && !anosDe(d.filas).includes(v.ano)) v.ano = v.mes = '';
  if (v.dron && !drones(d.filas, 'todo', vistaVacia()).some((x) => x.id === v.dron)) v.dron = '';
  const buscar = h('input', { type: 'search', value: v.texto, placeholder: 'Buscar lugar, dron o nota', 'aria-label': 'Buscar lugar, dron o nota', autocomplete: 'off', enterKeyHint: 'search' });
  buscar.addEventListener('input', () => {
    v.texto = buscar.value;
    document.querySelector('.cielo')!.replaceWith(cabecera(viendo())); pintarLista();
    const f = document.querySelector('.elegir'), nuevas = fichas(); if (f && nuevas) f.replaceWith(nuevas);
  });
  const dias = d.ultimaCopia ? (Date.parse(hoy()) - Date.parse(d.ultimaCopia)) / 86400000 : Infinity;
  return h('main', {}, cabecera(viendo()), tira, h('div', { clase: 'cuerpo' }, avisos, fichas(), buscar, lista(viendo()),
    dias > 30 && h('div', { clase: 'nota' }, h('p', {}, d.ultimaCopia ? `Tu última copia de seguridad es del ${fechaCorta(d.ultimaCopia)}.` : 'Aún no tienes copia de seguridad.'), boton('Hacer copia', () => { app.seccion = 'copia'; app.ir('ajustes'); }))));
}
