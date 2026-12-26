import { app } from '../app';
import { exportar, filtrar, type Filtro } from '../excel';
import { anosDe } from '../filtros';
import { duracion, fechaCorta } from '../reglas';
import { boton, campo, entregar, h, hoy, opciones, pagina } from '../ui';
import urlPlantilla from '../../plantilla/plantilla-vacia.xlsx?url';

const TIPO = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export function excel(): HTMLElement {
  const f: Filtro = { operador: 'todo' }, a = app.datos.ajustes;
  const desde = h('input', { type: 'date' }), hasta = h('input', { type: 'date' }), resumen = h('div', { clase: 'grupo', role: 'status' }), muestra = h('ul', { clase: 'muestra' }), salida = h('div');
  const anos = h('div', { clase: 'pestanas', role: 'group', 'aria-label': 'Año' }, ['', ...anosDe(app.datos.filas)].map((x) => h('button', { type: 'button', 'data-ano': x, onclick: () => { desde.value = x && `${x}-01-01`; hasta.value = x && `${x}-12-31`; actualizar(); } }, x || 'Todos los años')));
  const actualizar = () => {
    f.desde = desde.value || undefined; f.hasta = hasta.value || undefined;
    const filas = filtrar(app.datos.filas, f), dudas = filas.filter((x) => x.duda).length;
    const falta = [!a.nombre && 'tu nombre', !a.licencia && 'tu licencia', f.operador !== 'servicio' && !a.numeros.personal && 'tu número de operador', (f.operador === 'servicio' || (f.operador === 'todo' && filas.some((x) => x.operador === 'servicio'))) && !a.numeros.servicio && `el número de operador de ${a.nombreServicio}`].filter(Boolean);
    salida.replaceChildren();
    resumen.replaceChildren(h('h2', {}, filas.length ? `${filas.length} ${filas.length === 1 ? 'salida' : 'salidas'}, ${duracion(filas.reduce((s, x) => s + (x.segundos ?? 0), 0))}` : 'No hay salidas con este filtro.'));
    const porRevisar = app.propuestas().filas.length;
    if (porRevisar) resumen.append(h('p', { clase: 'nota' }, `${porRevisar === 1 ? 'Hay 1 salida' : `Hay ${porRevisar} salidas`} por revisar que no saldrán en el Excel.`));
    if (dudas) resumen.append(h('p', { clase: 'nota' }, `${dudas} ${dudas === 1 ? 'tiene' : 'tienen'} algo que comprobar. Búscalas en el libro antes de presentarlo.`));
    if (falta.length) resumen.append(h('p', { clase: 'nota' }, `Falta ${falta.join(', ')}. Complétalo en Ajustes.`));
    const ultimas = filas.slice(-5).reverse();
    muestra.replaceChildren(...ultimas.map((x) => h('li', {}, h('span', {}, x.fecha ? fechaCorta(x.fecha) : 'Sin fecha'), h('span', {}, `${x.lugar || 'Sin lugar'}${x.operador === 'servicio' && f.operador === 'todo' ? ' *' : ''}`), h('b', {}, duracion(x.segundos)))), ...(filas.length > 5 ? [h('li', {}, `y ${filas.length - 5} más`)] : []));
    for (const b of anos.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.ano === (desde.value === '' && hasta.value === '' ? '' : desde.value.endsWith('-01-01') && hasta.value === `${desde.value.slice(0, 4)}-12-31` ? desde.value.slice(0, 4) : '-')));
    preparar.hidden = !filas.length;
  };
  const preparar = boton('Preparar Excel', async () => {
    const r = await fetch(urlPlantilla);
    if (!r.ok) throw new Error('La app se ha actualizado. Ciérrala, vuelve a abrirla e inténtalo otra vez.');
    const plantilla = new Uint8Array(await r.arrayBuffer());
    const b = await exportar(plantilla, app.datos.filas, a, f);
    const nombre = `Libro_de_vuelos${f.operador === 'todo' ? '' : '_' + f.operador}_${hoy()}.xlsx`;
    salida.replaceChildren(h('p', {}, `${nombre} está listo.`), entregar(new File([b as Uint8Array<ArrayBuffer>], nombre, { type: TIPO }), 'Compartir Excel'));
    preparar.hidden = true;
  }, 'principal');
  desde.addEventListener('change', actualizar); hasta.addEventListener('change', actualizar);
  actualizar();
  return pagina('Preparar Excel', [h('p', { clase: 'resumen' }, 'Elige qué entra y mira el resultado'),
    opciones('Operador', [['todo', 'Todo'], ['personal', 'Personal'], ['servicio', `${a.nombreServicio} *`]], f.operador, (v) => { f.operador = v; actualizar(); }), anos],
    resumen, muestra, preparar, salida, h('details', { clase: 'fechas' }, h('summary', {}, 'Elegir otras fechas'), h('div', { clase: 'dos' }, campo('Desde', desde), campo('Hasta', hasta))));
}
