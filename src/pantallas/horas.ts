import { app } from '../app';
import { CATEGORIAS, categoriaDe, resumir, sinAclarar, type Grupo } from '../horas';
import { duracion } from '../reglas';
import { avisar, boton, h } from '../ui';
import { aterrizajes, filtradas, filtroOperador, total } from './libro';

/** Cuenta todo el grupo en una categoría. El texto de cada salida no cambia. */
function asignar(g: Grupo): HTMLElement {
  const s = h('select', { 'aria-label': `Contar en otra categoría: ${g.nombre}` }, h('option', { value: '' }, 'Contar estas horas en…'), CATEGORIAS.map((c) => h('option', { value: c.id }, c.texto)));
  s.addEventListener('change', async () => {
    const c = CATEGORIAS.find((x) => x.id === s.value);
    if (!c) return;
    const ids = new Set(filtradas().filter((f) => categoriaDe(f) === g.id && (f.segundos || f.aterrizajes)).map((f) => f.id));
    s.value = '';
    if (!confirm(`${ids.size === 1 ? 'Se contará 1 salida' : `Se contarán ${ids.size} salidas`} en «${c.texto}». Su texto no cambia. ¿Continuar?`)) return;
    try {
      await app.cambiar((d) => { for (const f of d.filas) if (ids.has(f.id)) f.categoria = c.id; });
      app.pintar(); avisar('Categoría asignada');
    } catch (e) { if ((e as Error).name !== 'Bloqueado') avisar((e as Error).message, true); }
  });
  return s;
}
function tabla(titulo: string, grupos: Grupo[], conAsignar = false): HTMLElement {
  const max = Math.max(1, ...grupos.map((g) => g.segundos));
  return h('section', { clase: 'mes' }, h('header', {}, h('h2', {}, titulo)), h('ul', { clase: 'renglones medidas' }, grupos.map((g) => {
    const barra = h('span', { clase: 'medida', 'aria-hidden': 'true' }, h('i'));
    (barra.firstChild as HTMLElement).style.width = `${(g.segundos / max) * 100}%`;
    return h('li', { clase: g.salidas ? '' : 'cero' }, h('span', { clase: 'lugar' }, g.nombre), h('b', {}, g.salidas ? duracion(g.segundos) : '0 h'),
      g.salidas > 0 && barra, g.salidas > 0 && h('small', {}, `${g.salidas} ${g.salidas === 1 ? 'salida' : 'salidas'}, ${aterrizajes(g.aterrizajes)}`),
      conAsignar && sinAclarar(g) && asignar(g));
  })));
}
export function horas(): HTMLElement {
  const m = h('main', {}, h('h1', {}, 'Horas de vuelo'));
  if (!app.datos.filas.length) { m.append(h('p', {}, 'Aquí verás tus horas por dron y por categoría cuando tengas salidas en el libro.'), boton('Ir al libro', () => app.ir('libro'))); return m; }
  const ver = filtradas(), r = resumir(ver);
  m.append(filtroOperador(), total(ver), tabla('Por modelo de dron', r.drones), tabla('Por categoría', r.categorias, true));
  if (r.categorias.some(sinAclarar))
    m.append(h('p', { clase: 'ayuda' }, 'Algunas salidas antiguas no indican una categoría única. Puedes contarlas todas en una desde aquí, o una a una abriéndolas en el libro.'));
  return m;
}
