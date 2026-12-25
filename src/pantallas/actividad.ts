import { CATEGORIAS, categoriaDe } from '../horas';
import type { Fila } from '../tipos';
import { campo, h } from '../ui';

/** Selector de «Actividad y condiciones». Un texto antiguo se queda como está mientras no se elija otra cosa. */
export function selectorActividad(f: Pick<Fila, 'actividad' | 'categoria' | 'origen'>) {
  const lista = CATEGORIAS.some((c) => c.texto === f.actividad), otro = f.categoria === 'otro', antiguo = !!f.actividad && !lista && !otro;
  const s = h('select', {},
    antiguo ? h('option', { value: 'igual' }, 'Dejar el texto actual') : h('option', { value: '' }, 'Elige una categoría…'),
    CATEGORIAS.map((c) => h('option', { value: c.id }, c.texto)), h('option', { value: 'otro' }, 'Otro'));
  s.value = antiguo ? 'igual' : otro ? 'otro' : lista ? CATEGORIAS.find((c) => c.texto === f.actividad)!.id : '';
  const escrito = h('textarea', { rows: 2, value: otro ? f.actividad : '' });
  const cajaEscrito = campo('Escribe la actividad', escrito), actual = h('p', { clase: 'ayuda' });
  const cat = categoriaDe(f);
  actual.textContent = `«${f.actividad}»${f.categoria ? `. Cuenta en ${cat}.` : cat ? '' : '. No indica ninguna categoría, así que sus horas salen como «Sin categoría anotada».'}`;
  const mostrar = () => { cajaEscrito.hidden = s.value !== 'otro'; actual.hidden = s.value !== 'igual'; };
  s.addEventListener('change', mostrar); mostrar();
  return {
    nodo: h('div', { clase: 'grupo' }, campo('Actividad y condiciones', s), actual, cajaEscrito),
    leer(): Pick<Fila, 'actividad' | 'categoria'> {
      if (s.value === 'igual') return { actividad: f.actividad, ...(f.categoria && { categoria: f.categoria }) };
      if (s.value === 'otro') return { actividad: escrito.value.trim(), categoria: 'otro' };
      const c = CATEGORIAS.find((x) => x.id === s.value);
      return c ? { actividad: c.texto, categoria: c.id } : { actividad: '' };
    },
  };
}
