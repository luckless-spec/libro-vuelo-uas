import { app } from '../app';
import { nombreDron } from '../horas';
import { anotarClaras, aprender, claras, duracion, fechaCorta, puedeGuardar } from '../reglas';
import type { Fila } from '../tipos';
import { avisar, boton, h, pagina } from '../ui';
import { dronesConocidos } from './fila';
import { marca, pegar } from './libro';

/** Las que el piloto ha preferido dejar fuera, mientras la app siga abierta */
const fuera = new Set<string>();

/** Salidas recibidas de AirData: las listas se guardan juntas y las demás dicen qué les falta */
export function traer(): HTMLElement {
  const { filas, avisos, misma, desconocidos } = app.propuestas(), listas = new Map(claras(app.datos).map((c) => [c.fila.id, c]));
  const otras = [boton('Pegar vuelos', pegar, filas.length ? 'borde' : 'principal'), boton('Añadir a mano', () => app.ir('editar'), 'borde')];
  if (!filas.length) return pagina('Traer vuelos', [h('p', { clase: 'resumen' }, 'No queda nada por revisar')],
    h('p', {}, 'Copia tus vuelos en AirData con el favorito «Pasar al libro» y pégalos aquí.'), otras);

  const conocidos = dronesConocidos();
  const motivo = (f: Fila): string => {
    if (app.datos.borradores[f.id]) return 'Tienes cambios sin guardar.';
    if (misma[f.id]) return 'Ya está en tu libro, pero con algún dato distinto.';
    const a = avisos.find((x) => x.filaId === f.id)?.texto, falta = puedeGuardar(f);
    if (a) return a;
    if (falta.length) return `Falta: ${falta.join(', ')}.`;
    if (!f.actividad.trim()) return 'Falta la actividad.';
    return 'Hubo un aviso al leer los vuelos de ese día. Compruébala.';
  };
  const guardar = boton('', async () => {
    const elegidas = [...listas.values()].filter((c) => !fuera.has(c.fila.id));
    await app.cambiar((d) => anotarClaras(d, elegidas));
    app.ir(app.propuestas().filas.length ? 'traer' : 'libro'); avisar(elegidas.length === 1 ? '1 salida guardada' : `${elegidas.length} salidas guardadas`);
  }, 'principal');
  const contar = () => { const n = [...listas.keys()].filter((id) => !fuera.has(id)).length; guardar.hidden = !n; guardar.textContent = `Guardar ${n} ${n === 1 ? 'salida' : 'salidas'}`; };
  contar();

  const fila = (p: Fila) => {
    const lista = listas.get(p.id), f = lista?.misma ?? lista?.fila ?? p, dv = p.vuelos[0]?.dron, dx = !lista && desconocidos[p.id];
    // La app ha deducido qué dron es y solo falta que el piloto lo confirme
    const deducido = !lista && !dx && !misma[p.id] && !app.datos.borradores[p.id] && !!dv && !!p.dronTexto && !app.datos.ajustes.drones.some((x) => x.id === dv.id);
    const recordar = async (texto: string, registro: string) => { await app.cambiar((d) => aprender(d, p, texto, registro)); app.pintar(); avisar('Lo recordaré. Puedes cambiarlo en Ajustes, Drones.'); };
    const c = h('input', { type: 'checkbox', checked: !!lista && !fuera.has(p.id), disabled: !lista, 'aria-label': `Guardar ${f.lugar || 'salida sin lugar'}, ${fechaCorta(p.fecha)}` });
    c.addEventListener('change', () => { if (c.checked) fuera.delete(p.id); else fuera.add(p.id); contar(); });
    const quien = dx && conocidos.length > 0 && h('select', { 'aria-label': `Qué dron es «${dx.nombre || dx.modelo}»` }, h('option', { value: '' }, 'Elige el dron…'), conocidos.map((x, i) => h('option', { value: String(i) }, `${nombreDron(x.texto)} (${x.registro || 'sin registro'})`)));
    if (quien) quien.addEventListener('change', async () => {
      const x = conocidos[Number(quien.value)];
      if (!quien.value || !x) return;
      try { await recordar(x.texto, x.registro); } catch (e) { if ((e as Error).name !== 'Bloqueado') avisar((e as Error).message, true); }
    });
    return h('li', {}, c, h('span', { clase: 'datos' }, h('span', { clase: 'lugar' }, f.lugar || p.vuelos[0]?.carpeta || 'Sin lugar', marca(f)),
      h('small', {}, [fechaCorta(p.fecha), p.vuelos.length === 1 ? '1 vuelo' : `${p.vuelos.length} vuelos`, nombreDron(f.dronTexto)].filter(Boolean).join(', ')),
      lista?.misma && h('small', {}, 'Ya está en tu libro. Se enlaza sin cambiar nada.'), lista && !lista.misma && h('small', {}, f.actividad),
      dx ? h('span', { clase: 'pregunta' }, `AirData llama a este dron «${dx.nombre || dx.modelo}». ¿Cuál es?`) : !lista && h('span', { clase: 'pregunta' }, deducido ? `AirData llama a este dron «${dv.nombre || dv.modelo}». ¿Es tu ${nombreDron(p.dronTexto)}?` : motivo(p)), quien,
      deducido && boton('Sí, es ese', () => recordar(p.dronTexto, p.registro), 'enlace')),
      h('span', { clase: 'tiempo' }, h('b', {}, duracion(p.segundos)), boton('Revisar', () => app.ir('revisar', p.id), 'enlace')));
  };
  return pagina('Salidas nuevas', [h('p', { clase: 'resumen' }, `${listas.size} de ${filas.length} ${listas.size === 1 ? 'está lista' : 'están listas'} para guardar`)],
    h('ul', { clase: 'marcar nuevas' }, filas.map(fila)), guardar, otras);
}
