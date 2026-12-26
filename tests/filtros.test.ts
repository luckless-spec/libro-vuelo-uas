import { describe, expect, it } from 'vitest';
import { anosDe, barras, drones, mirar, vistaVacia } from '../src/filtros';
import type { Fila } from '../src/tipos';
const fila = (id: string, fecha: string, x: Partial<Fila> = {}): Fila => ({ id, fecha, lugar: 'Laguna', salida: '09:00', llegada: '10:00', dronTexto: 'Multirrotor, DJI, Mini', registro: 'S', aterrizajes: 1, segundos: 600, actividad: '', observaciones: '', operador: 'personal', vuelos: [], origen: 'manual', ...x });
const filas = [
  fila('a', '2029-05-01'), fila('b', '2030-05-02', { operador: 'servicio', dronTexto: 'Multirrotor, DJI, Mavic 3', lugar: 'Mérida Alta' }), fila('c', '2030-05-20'),
  fila('d', '2030-11-01', { observaciones: 'Censo de aves' }), fila('e', '', { salida: '', dronTexto: '' }),
];
const ids = (f: Fila[]) => f.map((x) => x.id).sort().join('');

describe('filtros del libro', () => {
  it('sin filtros se ve todo, también lo que no tiene fecha', () => expect(ids(mirar(filas, 'todo', vistaVacia()))).toBe('abcde'));
  it('año, mes, dron y operador se combinan', () => {
    const v = { ...vistaVacia(), ano: '2030' };
    expect(ids(mirar(filas, 'servicio', v))).toBe('b');
    expect(ids(mirar(filas, 'personal', { ...v, mes: '05' }))).toBe('c');
    expect(ids(mirar(filas, 'todo', { ...v, dron: 'dji mavic 3' }))).toBe('b');
    expect(ids(mirar(filas, 'todo', { ...vistaVacia(), dron: '-' }))).toBe('e');
  });
  it('busca en lugar, dron y observaciones sin importar tildes ni mayúsculas', () => {
    for (const [t, r] of [['merida', 'b'], ['MAVIC', 'b'], ['censo', 'd'], [' laguna ', 'acde'], ['nada', '']]) expect(ids(mirar(filas, 'todo', { ...vistaVacia(), texto: t }))).toBe(r);
  });
  it('las barras van por años o por meses, separan operadores y no se borran al elegir un mes', () => {
    expect(barras(filas.slice(0, 4), 'todo', vistaVacia())).toEqual([{ clave: '2029', personal: 600, servicio: 0 }, { clave: '2030', personal: 1200, servicio: 600 }]);
    const m = barras(filas, 'todo', { ...vistaVacia(), ano: '2030', mes: '05' });
    expect(m).toHaveLength(12);
    expect([m[4], m[10].personal]).toEqual([{ clave: '05', personal: 600, servicio: 600 }, 1200]); // noviembre lleva también la que no tiene fecha
  });
  it('las barras suman lo mismo que la lista, aunque haya salidas sin fecha', () => {
    const total = barras(filas, 'todo', vistaVacia()).reduce((s, x) => s + x.personal + x.servicio, 0);
    expect(total).toBe(mirar(filas, 'todo', vistaVacia()).reduce((s, x) => s + x.segundos!, 0));
  });
  it('cada dron enseña sus horas con el resto de filtros', () => {
    expect(drones(filas, 'todo', { ...vistaVacia(), ano: '2030', dron: 'dji mini' }).map((d) => [d.id, d.segundos])).toEqual([['dji mini', 1200], ['dji mavic 3', 600], ['-', 600]]);
    expect(anosDe(filas)).toEqual(['2030', '2029']);
  });
});
