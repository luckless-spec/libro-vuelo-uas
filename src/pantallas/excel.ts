import { app } from '../app';
import { exportar, filtrar, type Filtro } from '../excel';
import { duracion } from '../reglas';
import { boton, campo, entregar, h, hoy, opciones } from '../ui';
import urlPlantilla from '../../plantilla/plantilla-vacia.xlsx?url';

const TIPO = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export function excel(): HTMLElement {
  const f: Filtro = { operador: 'todo' }, a = app.datos.ajustes;
  const desde = h('input', { type: 'date' }), hasta = h('input', { type: 'date' }), resumen = h('div', { role: 'status' }), salida = h('div');
  const actualizar = () => {
    f.desde = desde.value || undefined; f.hasta = hasta.value || undefined;
    const filas = filtrar(app.datos.filas, f), dudas = filas.filter((x) => x.duda).length;
    const falta = [!a.nombre && 'tu nombre', !a.licencia && 'tu licencia', f.operador !== 'servicio' && !a.numeros.personal && 'tu número de operador', (f.operador === 'servicio' || (f.operador === 'todo' && filas.some((x) => x.operador === 'servicio'))) && !a.numeros.servicio && `el número de operador de ${a.nombreServicio}`].filter(Boolean);
    salida.replaceChildren();
    resumen.replaceChildren(h('p', {}, filas.length ? `${filas.length} ${filas.length === 1 ? 'salida' : 'salidas'}, ${duracion(filas.reduce((s, x) => s + (x.segundos ?? 0), 0))}.` : 'No hay salidas con este filtro.'));
    const porRevisar = app.propuestas().filas.length;
    if (porRevisar) resumen.append(h('p', { clase: 'nota' }, `${porRevisar === 1 ? 'Hay 1 salida' : `Hay ${porRevisar} salidas`} por revisar que no saldrán en el Excel.`));
    if (dudas) resumen.append(h('p', { clase: 'nota' }, `${dudas} ${dudas === 1 ? 'tiene' : 'tienen'} algo que comprobar. Búscalas en el libro antes de presentarlo.`));
    if (falta.length) resumen.append(h('p', { clase: 'nota' }, `Falta ${falta.join(', ')}. Complétalo en Ajustes.`));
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
  return h('main', {}, h('h1', {}, 'Excel'), h('p', {}, 'Genera el libro en tu formato para presentarlo.'),
    h('div', { clase: 'hoja' }, opciones('Operador', [['todo', 'Todo'], ['personal', 'Personal'], ['servicio', `${a.nombreServicio} *`]], f.operador, (v) => { f.operador = v; actualizar(); }),
      h('div', { clase: 'dos' }, campo('Desde (opcional)', desde), campo('Hasta (opcional)', hasta))), resumen, preparar, salida);
}
