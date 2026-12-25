import { expect, it } from 'vitest';
import { anotarClaras, claras, proponer } from '../src/reglas';
import { datosVacios, type Datos, type Fila, type Vuelo } from '../src/tipos';
const v = (id: string, salida: string, segundos: number, carpeta: string | null, dron = 'dx'): Vuelo => ({ id, salida, segundos, carpeta, dron: { id: dron, nombre: 'APODO-' + dron, modelo: '' } });
const vieja = (id: string, fecha: string, x: Partial<Fila> = {}): Fila => ({ id, fecha, lugar: 'Escrito a mano', salida: '10:00', llegada: '10:20', dronTexto: 'Multirrotor, DJI, Mini', registro: 'S9', aterrizajes: 1, segundos: 1200, actividad: 'T', observaciones: '', operador: 'personal', vuelos: [], origen: 'historico', ...x });
const datos = (): Datos => ({ ...datosVacios(), ajustes: { ...datosVacios().ajustes, actividad: 'Categoría Abierta - subcategoría A3' },
  filas: [vieja('igual', '2030-01-01'), vieja('difiere', '2030-01-02'), vieja('dudosa', '2030-01-03', { duda: 'x' })],
  pendientes: [
    v('1', '2030-01-01T10:01', 1190, 'A'), v('2', '2030-01-02T10:01', 300, 'B'), v('3', '2030-01-03T10:00', 1200, 'C'),
    v('4', '2030-02-01T10:00', 600, '20300201 - Nueva*'), v('5', '2030-02-02T10:00', 600, null), v('6', '2030-02-03T10:00', 600, 'Otro dron', 'dy'), v('7', '2030-02-04T10:00', 600, 'Incompleta'), v('8', '2030-02-05T10:00', 600, 'A medias')],
  avisos: ['Al leer AirData: 04/02/2030 09:00: AirData no responde.'], borradores: { 'a-8': { base: '', fila: vieja('a-8', '2030-02-05') } } });

it('solo son claras las que no necesitan ninguna decisión', () => {
  expect(claras(datos()).map((c) => [c.fila.vuelos[0].id, c.misma?.id])).toEqual([['1', 'igual'], ['4', undefined]]);
  const sin = datos(); sin.ajustes.actividad = '';
  expect(claras(sin).map((c) => c.fila.vuelos[0].id)).toEqual(['1']);
});
it('anotarlas enlaza sin tocar lo escrito, añade las nuevas y deja el resto por revisar', () => {
  const d = datos(), antes = structuredClone(d.filas);
  anotarClaras(d, claras(d));
  expect(d.filas).toHaveLength(4);
  expect({ ...d.filas.find((f) => f.id === 'igual')!, vuelos: [] }).toEqual(antes[0]);
  expect(d.filas.find((f) => f.fecha === '2030-02-01')).toMatchObject({ lugar: 'Nueva', operador: 'servicio', dronTexto: 'Multirrotor, DJI, Mini', registro: 'S9' });
  expect(d.pendientes.map((x) => x.id)).toEqual(['2', '3', '5', '6', '7', '8']);
  expect(d.ajustes.drones.map((x) => x.id)).toEqual(['dx']);
  expect(claras(d)).toEqual([]);
  expect(proponer(d.pendientes, d.filas, d.ajustes).filas).toHaveLength(6);
});
it('dos propuestas para la misma salida del libro no son claras', () => {
  const d = datos(); d.pendientes.push(v('9', '2030-01-01T10:02', 1200, 'Otra carpeta'));
  expect(claras(d).some((c) => c.misma)).toBe(false);
});
