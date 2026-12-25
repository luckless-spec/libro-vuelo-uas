import type { Fila } from './tipos';

export const CATEGORIAS = [
  { id: 'A3', texto: 'Categoría Abierta - subcategoría A3' },
  { id: 'A2', texto: 'Categoría Abierta - subcategoría A2' },
  { id: 'A1', texto: 'Categoría Abierta - subcategoría A1' },
  { id: 'STS-01', texto: 'Categoría Específica - STS-01' },
  { id: 'STS-02', texto: 'Categoría Específica - STS-02' },
  { id: 'SORA', texto: 'Categoría Específica - SORA' },
];

/** Categoría de una salida: '' si no consta; 'A1 y A3' si el texto antiguo cita varias */
export function categoriaDe(f: Pick<Fila, 'actividad' | 'categoria' | 'origen'>): string {
  if (f.categoria) return f.categoria;
  const t = f.actividad;
  const especifica = /\bSTS-?\s?(0[12])\b/i.exec(t);
  if (especifica) return `STS-${especifica[1]}`;
  if (/\bSORA\b/i.test(t)) return 'SORA';
  if (/categor[ií]a\s+abierta|subcategor[ií]a/i.test(t)) {
    const sub = [...new Set(t.match(/\bA[123]\b/g) ?? [])].sort();
    if (sub.length) return sub.join(' y ');
  }
  return t.trim() && f.origen !== 'historico' ? 'otro' : '';
}
const nombreCategoria = (id: string) => CATEGORIAS.find((c) => c.id === id)?.texto ?? (id === 'otro' ? 'Otro' : id === '' ? 'Sin categoría anotada' : `Categoría Abierta - subcategorías ${id}, sin separar`);

/** 'Multirrotor, DJI, Mavic Air' -> 'DJI Mavic Air' */
export function nombreDron(texto: string): string {
  const p = texto.split(',').map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean);
  return (p.length > 1 ? p.slice(1) : p).join(' ');
}

export interface Suma { salidas: number; aterrizajes: number; segundos: number }
export type Grupo = Suma & { id: string; nombre: string };
/** Grupos de salidas antiguas cuya categoría no está clara */
export const sinAclarar = (g: Grupo) => g.salidas > 0 && g.id !== 'otro' && !CATEGORIAS.some((c) => c.id === g.id);
export function resumir(filas: Fila[]): { total: Suma; drones: Grupo[]; categorias: Grupo[] } {
  const vacia = (): Suma => ({ salidas: 0, aterrizajes: 0, segundos: 0 });
  const total = vacia(), drones = new Map<string, Grupo>();
  const cat = new Map<string, Grupo>([...CATEGORIAS.map((c) => c.id), 'otro'].map((id) => [id, { id, nombre: nombreCategoria(id), ...vacia() }]));
  const de = (m: Map<string, Grupo>, k: string, nombre: string) => { if (!m.has(k)) m.set(k, { id: k, nombre, ...vacia() }); return m.get(k)!; };
  for (const f of filas) {
    const dron = nombreDron(f.dronTexto), id = categoriaDe(f);
    for (const s of [total, de(drones, dron.toLowerCase(), dron || 'Sin dron anotado'), de(cat, id, nombreCategoria(id))]) {
      s.salidas++; s.aterrizajes += f.aterrizajes ?? 0; s.segundos += f.segundos ?? 0;
    }
  }
  const sin = cat.get('');
  // Lo que no aporta nada (filas vacías del libro antiguo) no merece un renglón propio
  if (sin) { cat.delete(''); if (sin.segundos || sin.aterrizajes) cat.set('', sin); }
  return { total, drones: [...drones.values()].sort((x, y) => y.segundos - x.segundos), categorias: [...cat.values()] };
}
