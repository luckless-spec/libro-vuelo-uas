import type { Ajustes, Fila, Lote, Operador, Vuelo } from './tipos';

export function leerCarpeta(nombre: string | null): { lugar: string; operador: Operador | null } {
  if (nombre === null || !nombre.trim()) return { lugar: '', operador: null };
  const n = nombre.trim();
  const lugar = n.replace(/\*+$/, '').replace(/^\d{8}(-\d{1,8})?(\s*-\s*|\s+|$)/, '').trim();
  return { lugar, operador: n.endsWith('*') ? 'servicio' : 'personal' };
}

const esVuelo = (v: any): v is Vuelo =>
  v && typeof v.id === 'string' && v.id !== '' && (v.carpeta === null || typeof v.carpeta === 'string') &&
  typeof v.salida === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v.salida) && !Number.isNaN(Date.parse(v.salida)) &&
  Number.isFinite(v.segundos) && v.segundos >= 0 &&
  v.dron && ['id', 'nombre', 'modelo'].every((k) => typeof v.dron[k] === 'string');

export function leerLote(texto: string): Lote {
  let l: any;
  try { l = JSON.parse(texto.trim()); } catch { /* se trata abajo */ }
  if (l?.formato !== 'libro-vuelo' || l.version !== 1 || !Array.isArray(l.vuelos) || !l.vuelos.every(esVuelo) || !Array.isArray(l.fallos))
    throw new Error('Esto no son vuelos copiados con el botón de AirData. Vuelve a AirData, toca el botón y copia de nuevo.');
  return l;
}

const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
const hora = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const clave = (v: Vuelo) => [v.salida.slice(0, 10), v.carpeta?.trim() ?? '', v.dron.id || v.dron.modelo].join('|');

export function calcular(vuelos: Vuelo[]): Pick<Fila, 'fecha' | 'salida' | 'llegada' | 'aterrizajes' | 'segundos' | 'vuelos'> {
  const o = [...vuelos].sort((x, y) => x.salida.localeCompare(y.salida));
  const fin = Math.max(...o.map((v) => minutos(v.salida.slice(11)) + Math.floor(v.segundos / 60)));
  return {
    fecha: o[0].salida.slice(0, 10), salida: o[0].salida.slice(11), llegada: hora(fin),
    aterrizajes: o.length, segundos: Math.round(o.reduce((s, v) => s + v.segundos, 0)), vuelos: o,
  };
}

/** Añade vuelos a una salida guardada. Lo corregido a mano se conserva y se le suma lo nuevo. */
function completar(previa: Fila, vs: Vuelo[]): { fila: Fila; aMano: boolean } {
  const antes = calcular(previa.vuelos), todo = calcular([...previa.vuelos, ...vs]), extra = calcular(vs);
  const fila: Fila = { ...previa, ...todo };
  const tocado = (k: 'fecha' | 'salida' | 'llegada' | 'segundos' | 'aterrizajes') => previa[k] !== antes[k] && previa[k] !== null && previa[k] !== '';
  if (tocado('fecha')) fila.fecha = previa.fecha;
  if (tocado('segundos')) fila.segundos = previa.segundos! + extra.segundos!;
  if (tocado('aterrizajes')) fila.aterrizajes = previa.aterrizajes! + vs.length;
  if (tocado('salida')) fila.salida = previa.salida < extra.salida ? previa.salida : extra.salida;
  if (tocado('llegada')) {
    const fin = (h: string) => minutos(h) + (minutos(h) < minutos(fila.salida) ? 1440 : 0);
    fila.llegada = fin(previa.llegada) > fin(extra.llegada) ? previa.llegada : extra.llegada;
  }
  return { fila, aMano: (['fecha', 'salida', 'llegada', 'segundos', 'aterrizajes'] as const).some(tocado) };
}

export interface Propuesta { filas: Fila[]; repetidos: number; avisos: { filaId: string; texto: string }[]; cambios: string[] }

export function proponer(vuelos: Vuelo[], libro: Fila[], a: Ajustes, ignorados: string[] = []): Propuesta {
  const guardados = new Map(libro.flatMap((f) => f.vuelos.map((v) => [v.id, v] as const)));
  const descartados = new Set(ignorados);
  const nuevos = new Map<string, Vuelo>();
  const cambios: string[] = [];
  let repetidos = 0;
  for (const v of vuelos) {
    const g = guardados.get(v.id);
    if (g) {
      repetidos++;
      if (g.segundos !== v.segundos || g.salida !== v.salida || (g.carpeta ?? '') !== (v.carpeta ?? ''))
        cambios.push(`En AirData ha cambiado el vuelo del ${fechaCorta(g.salida)} a las ${g.salida.slice(11)}. El libro conserva lo que guardaste.`);
    } else if (descartados.has(v.id)) repetidos++;
    else nuevos.set(v.id, v);
  }
  const grupos = new Map<string, Vuelo[]>();
  for (const v of nuevos.values()) grupos.set(clave(v), [...(grupos.get(clave(v)) ?? []), v]);

  const avisos: Propuesta['avisos'] = [];
  const filas = [...grupos].map(([k, vs]) => {
    const previa = libro.find((f) => f.vuelos.length > 0 && clave(f.vuelos[0]) === k);
    if (previa) {
      const { fila, aMano } = completar(previa, vs);
      avisos.push({ filaId: previa.id, texto: `Hay ${vs.length === 1 ? '1 vuelo más' : vs.length + ' vuelos más'} de una salida ya guardada. Al guardar se actualizan horas, tiempo y aterrizajes.${aMano ? ` Habías corregido esa salida a mano (${fechaCorta(previa.fecha)}, ${previa.salida} a ${previa.llegada}, ${duracion(previa.segundos)}, ${previa.aterrizajes} aterrizajes): se conserva y se le suma lo nuevo. Compruébalo.` : ''}` });
      return fila;
    }
    const { lugar, operador } = leerCarpeta(vs[0].carpeta);
    const d = a.drones.find((x) => x.id === vs[0].dron.id);
    const f: Fila = {
      id: 'a-' + [...vs].sort((x, y) => x.salida.localeCompare(y.salida))[0].id, ...calcular(vs), lugar, operador,
      dronTexto: d?.texto ?? '', registro: d?.registro ?? '', actividad: a.actividad, ...(a.categoria && { categoria: a.categoria }), observaciones: a.observaciones, origen: 'airdata',
    };
    if (!d) avisos.push({ filaId: f.id, texto: `Es la primera vez que aparece el dron ${[vs[0].dron.modelo, vs[0].dron.nombre && `«${vs[0].dron.nombre}»`].filter(Boolean).join(' ')}. Indica cómo se escribe en el libro y lo recordaré.` });
    else if (!d.registro) avisos.push({ filaId: f.id, texto: 'Este dron no tiene anotado su registro o número de serie.' });
    if (lugar && libro.some((x) => x.vuelos.length > 0 && x.fecha === f.fecha && (x.lugar === lugar || leerCarpeta(x.vuelos[0].carpeta).lugar === lugar)))
      avisos.push({ filaId: f.id, texto: 'En el libro ya hay una salida de ese día en este lugar, con otra carpeta u otro dron. Comprueba que no sea la misma.' });
    if (libro.some((x) => x.vuelos.length === 0 && x.fecha === f.fecha))
      avisos.push({ filaId: f.id, texto: 'En el libro ya hay una salida de ese día. Si es la misma, toca «No anotar».' });
    return f;
  });
  return { filas: ordenar(filas), repetidos, avisos, cambios };
}

export function puedeGuardar(f: Fila): string[] {
  const falta: string[] = [];
  if (!/^\d{4}-\d\d-\d\d$/.test(f.fecha)) falta.push('fecha');
  if (!f.lugar.trim()) falta.push('lugar');
  if (!f.salida) falta.push('salida');
  if (!f.llegada) falta.push('llegada');
  if (!f.dronTexto.trim()) falta.push('dron');
  if (f.segundos === null || !Number.isFinite(f.segundos)) falta.push('tiempo de vuelo');
  if (f.aterrizajes === null || !Number.isFinite(f.aterrizajes)) falta.push('aterrizajes');
  if (!f.operador) falta.push('operador');
  return falta;
}

/** Guarda una fila nueva o sustituye la que tenga el mismo id. */
export const aplicar = (libro: Fila[], f: Fila): Fila[] => ordenar(libro.some((x) => x.id === f.id) ? libro.map((x) => (x.id === f.id ? f : x)) : [...libro, f]);

export function ordenar(filas: Fila[]): Fila[] {
  let previa = '';
  return filas
    .map((f, i) => ({ f, i, k: f.fecha ? (previa = `${f.fecha} ${f.salida}`) : previa }))
    .sort((x, y) => x.k.localeCompare(y.k) || x.i - y.i)
    .map((x) => x.f);
}

export const fechaCorta = (f: string) => (f ? f.slice(0, 10).split('-').reverse().join('/') : 'Sin fecha');
export const hms = (s: number) => ({ h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60), s: Math.round(s % 60) });
export function duracion(seg: number | null): string {
  if (seg === null) return 'sin tiempo';
  const { h, m, s } = hms(seg);
  return [h && `${h} h`, (m || h) && `${m} min`, !h && s && `${s} s`].filter(Boolean).join(' ') || '0 s';
}
