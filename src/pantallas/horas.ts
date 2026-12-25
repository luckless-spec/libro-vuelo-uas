import { app } from '../app';
import { resumir, type Grupo } from '../horas';
import { duracion } from '../reglas';
import { boton, h } from '../ui';
import { aterrizajes, filtradas, filtroOperador, total } from './libro';

function tabla(titulo: string, grupos: Grupo[]): HTMLElement {
  const max = Math.max(1, ...grupos.map((g) => g.segundos));
  return h('section', { clase: 'mes' }, h('header', {}, h('h2', {}, titulo)), h('ul', { clase: 'renglones medidas' }, grupos.map((g) => {
    const barra = h('span', { clase: 'medida', 'aria-hidden': 'true' }, h('i'));
    (barra.firstChild as HTMLElement).style.width = `${(g.segundos / max) * 100}%`;
    return h('li', { clase: g.salidas ? '' : 'cero' }, h('span', { clase: 'lugar' }, g.nombre), h('b', {}, g.salidas ? duracion(g.segundos) : '0 h'),
      g.salidas > 0 && barra, g.salidas > 0 && h('small', {}, `${g.salidas} ${g.salidas === 1 ? 'salida' : 'salidas'}, ${aterrizajes(g.aterrizajes)}`));
  })));
}
export function horas(): HTMLElement {
  const m = h('main', {}, h('h1', {}, 'Horas de vuelo'));
  if (!app.datos.filas.length) { m.append(h('p', {}, 'Aquí verás tus horas por dron y por categoría cuando tengas salidas en el libro.'), boton('Ir al libro', () => app.ir('libro'))); return m; }
  const ver = filtradas(), r = resumir(ver);
  m.append(filtroOperador(), total(ver), tabla('Por modelo de dron', r.drones), tabla('Por categoría', r.categorias));
  if (r.categorias.some((c) => c.nombre.startsWith('Sin categoría') || c.nombre.endsWith('sin separar')))
    m.append(h('p', { clase: 'ayuda' }, 'Algunas salidas antiguas no indican una categoría única. Si quieres que cuenten en la suya, ábrelas en el libro y elígela en «Actividad y condiciones».'));
  return m;
}
