import { app } from '../app';
import { CATEGORIAS, categoriaDe, resumir, sinAclarar, type Grupo } from '../horas';
import { dron } from '../dibujo';
import { anosDe, drones, mirar, vistaVacia } from '../filtros';
import { duracion } from '../reglas';
import type { Fila } from '../tipos';
import { avisar, boton, h, pagina } from '../ui';
import { aterrizajes, filtroOperador, MESES, minutos, porOperador, reparto } from './libro';

/** Cuenta todo el grupo en una categoría. El texto de cada salida no cambia. */
function asignar(g: Grupo): HTMLElement {
  const s = h('select', { 'aria-label': `Contar en otra categoría: ${g.nombre}` }, h('option', { value: '' }, 'Contar estas horas en…'), CATEGORIAS.map((c) => h('option', { value: c.id }, c.texto)));
  s.addEventListener('change', async () => {
    const c = CATEGORIAS.find((x) => x.id === s.value);
    if (!c) return;
    const ids = new Set(mirar(app.datos.filas, app.filtro, vistaVacia()).filter((f) => categoriaDe(f) === g.id && (f.segundos || f.aterrizajes)).map((f) => f.id));
    s.value = '';
    if (!confirm(`${ids.size === 1 ? 'Se contará 1 salida' : `Se contarán ${ids.size} salidas`} en «${c.texto}». Su texto no cambia. ¿Continuar?`)) return;
    try {
      await app.cambiar((d) => { for (const f of d.filas) if (ids.has(f.id)) f.categoria = c.id; });
      app.pintar(); avisar('Categoría asignada');
    } catch (e) { if ((e as Error).name !== 'Bloqueado') avisar((e as Error).message, true); }
  });
  return s;
}
let por: 'dron' | 'categoria' | 'ano' = 'dron';
const fechaLarga = (f: string) => `${Number(f.slice(8))} de ${MESES[Number(f.slice(5, 7)) - 1]} de ${f.slice(0, 4)}`;
export function horas(): HTMLElement {
  if (!app.datos.filas.length) return pagina('Horas de vuelo', [], h('p', {}, 'Aquí verás tus horas por dron y por categoría cuando tengas salidas en el libro.'), boton('Ir al libro', () => app.ir('libro')));
  const op = app.filtro, ver = mirar(app.datos.filas, op, vistaVacia()), r = resumir(ver);
  const veDron = drones(app.datos.filas, op, vistaVacia());
  type Ficha = { nombre: string; filas: Fila[]; dron?: string; ver?: () => void; grupo?: Grupo };
  const fichas: Ficha[] = por === 'dron' ? veDron.map((d) => ({ nombre: d.nombre, dron: d.id, filas: mirar(app.datos.filas, op, { ...vistaVacia(), dron: d.id }), ver: () => { app.vista = { ...vistaVacia(), dron: d.id }; } }))
    : por === 'ano' ? anosDe(app.datos.filas).map((a) => ({ nombre: a, filas: mirar(app.datos.filas, op, { ...vistaVacia(), ano: a }), ver: () => { app.vista = { ...vistaVacia(), ano: a }; } }))
      : r.categorias.map((g) => ({ nombre: g.nombre, grupo: g, filas: ver.filter((f) => categoriaDe(f) === g.id) }));
  const suma = (x: Ficha) => x.filas.reduce((s, f) => s + (f.segundos ?? 0), 0);
  if (por !== 'ano') fichas.sort((a, b) => suma(b) - suma(a));
  const max = Math.max(1, ...fichas.map(suma)), con = fichas.filter((x) => x.filas.length), sin = fichas.filter((x) => !x.filas.length);
  const ficha = (x: Ficha) => {
    const t = resumir(x.filas).total, ultima = x.filas.map((f) => f.fecha).sort().at(-1);
    const dentro = [x.dron && dron(x.dron), h('span', { clase: 'grupo' }, h('span', { clase: 'nombre' }, x.dron ? x.nombre.replace(/^DJI /i, '') : x.nombre), h('span', { clase: 'suma' }, duracion(t.segundos)), reparto(...porOperador(x.filas), max),
      h('small', {}, `${t.salidas} ${t.salidas === 1 ? 'salida' : 'salidas'}, ${aterrizajes(t.aterrizajes)}`), ultima && h('small', {}, `Última: ${fechaLarga(ultima)}`))];
    const clase = x.dron ? 'medida' : 'medida sola';
    return x.ver ? h('button', { type: 'button', clase, onclick: () => { x.ver!(); app.ir('libro'); } }, dentro) : h('div', { clase }, dentro, x.grupo && sinAclarar(x.grupo) && asignar(x.grupo));
  };
  const pestana = (k: typeof por, t: string) => h('button', { type: 'button', 'aria-pressed': String(por === k), onclick: () => { por = k; app.pintar(); } }, t);
  return pagina('Horas de vuelo', [minutos(r.total.segundos), h('p', { clase: 'resumen' }, `en ${r.total.salidas} ${r.total.salidas === 1 ? 'salida' : 'salidas'}${r.total.aterrizajes ? `, ${aterrizajes(r.total.aterrizajes)}` : ''}`), filtroOperador()],
    h('div', { clase: 'pestanas', role: 'group', 'aria-label': 'Agrupar' }, pestana('dron', 'Por dron'), pestana('categoria', 'Por categoría'), pestana('ano', 'Por año')),
    con.map(ficha), sin.length > 0 && h('p', { clase: 'ayuda' }, `Sin horas: ${sin.map((x) => x.nombre).join('; ')}.`),
    h('p', { clase: 'leyenda' }, h('i'), 'Personal', h('i', { clase: 'servicio' }), `${app.datos.ajustes.nombreServicio} *`),
    por === 'categoria' && r.categorias.some(sinAclarar) && h('p', { clase: 'ayuda' }, 'Algunas salidas antiguas no indican una categoría única. Puedes contarlas todas en una desde aquí, o una a una corrigiéndolas en el libro.'),
    por !== 'categoria' && h('p', { clase: 'ayuda' }, 'Toca una ficha para ver sus salidas en el libro.'));
}
