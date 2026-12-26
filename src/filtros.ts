import { nombreDron } from './horas';
import { ordenar } from './reglas';
import type { Fila, Operador } from './tipos';

/** Lo que se está mirando en el libro. Vacío es «sin filtrar». */
export interface Vista { ano: string; mes: string; dron: string; texto: string }
export const vistaVacia = (): Vista => ({ ano: '', mes: '', dron: '', texto: '' });
type Quien = Operador | 'todo';

/** Clave de un dron en los filtros; '-' si la salida no lo tiene anotado */
export const claveDron = (f: Pick<Fila, 'dronTexto'>) => nombreDron(f.dronTexto).toLowerCase() || '-';
const llano = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Cada salida con su día; una sin fecha acompaña a la anterior del libro */
function conDia(filas: Fila[]): { f: Fila; dia: string }[] {
  const o = ordenar(filas);
  let dia = o.find((f) => f.fecha)?.fecha ?? '';
  return o.map((f) => ({ f, dia: (dia = f.fecha || dia) }));
}
const pasa = ({ f, dia }: { f: Fila; dia: string }, op: Quien, v: Vista) =>
  (op === 'todo' || f.operador === op) && (!v.ano || dia.startsWith(v.ano)) && (!v.mes || dia.slice(5, 7) === v.mes) && (!v.dron || claveDron(f) === v.dron) &&
  (!v.texto.trim() || llano(`${f.lugar} ${nombreDron(f.dronTexto)} ${f.observaciones}`).includes(llano(v.texto)));

export const mirar = (filas: Fila[], op: Quien, v: Vista): Fila[] => conDia(filas).filter((x) => pasa(x, op, v)).map((x) => x.f);
export const anosDe = (filas: Fila[]): string[] => [...new Set(conDia(filas).map((x) => x.dia.slice(0, 4)).filter(Boolean))].sort().reverse();

export interface Barra { clave: string; personal: number; servicio: number }
/** Segundos por año, o por mes si hay un año elegido */
export function barras(filas: Fila[], op: Quien, v: Vista): Barra[] {
  const claves = v.ano ? Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')) : anosDe(filas).reverse();
  const m = new Map(claves.map((clave) => [clave, { clave, personal: 0, servicio: 0 }]));
  for (const x of conDia(filas)) {
    const b = m.get(v.ano ? x.dia.slice(5, 7) : x.dia.slice(0, 4));
    if (b && pasa(x, op, { ...v, mes: '' })) b[x.f.operador === 'servicio' ? 'servicio' : 'personal'] += x.f.segundos ?? 0;
  }
  return [...m.values()];
}
/** Todos los drones del libro, del más usado al menos, con sus horas según los demás filtros */
export function drones(filas: Fila[], op: Quien, v: Vista): { id: string; nombre: string; segundos: number }[] {
  const m = new Map<string, { id: string; nombre: string; segundos: number; todo: number }>();
  for (const x of conDia(filas)) {
    const id = claveDron(x.f), s = x.f.segundos ?? 0;
    if (!m.has(id)) m.set(id, { id, nombre: nombreDron(x.f.dronTexto) || 'Sin dron', segundos: 0, todo: 0 });
    const d = m.get(id)!;
    d.todo += s; if (pasa(x, op, { ...v, dron: '' })) d.segundos += s;
  }
  return [...m.values()].sort((a, b) => Number(a.id === '-') - Number(b.id === '-') || b.todo - a.todo).map(({ todo: _, ...d }) => d);
}
