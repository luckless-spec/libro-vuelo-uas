import { describe, expect, it } from 'vitest';
import { aplicar, leerCarpeta, leerLote, ordenar, proponer, puedeGuardar } from '../src/reglas';
import { ajustesVacios, type Ajustes, type Fila, type Vuelo } from '../src/tipos';

const dron = { id: 'd1', nombre: 'Prueba', modelo: 'Mavic3T' };
const v = (id: string, salida: string, segundos: number, carpeta: string | null = '20300115 - Laguna*', d = dron): Vuelo => ({ id, salida, segundos, carpeta, dron: d });
const a = (): Ajustes => ({ ...ajustesVacios(), actividad: 'Actividad habitual', observaciones: 'Archivado', drones: [{ id: 'd1', modelo: 'Mavic3T', texto: 'Multirrotor, DJI, Mavic 3 Thermal', registro: 'SERIE-1' }] });
const cuatro = [v('4', '2030-01-15T10:59', 4), v('1', '2030-01-15T09:18', 600), v('2', '2030-01-15T09:38', 900), v('3', '2030-01-15T10:39', 300)];

describe('leerCarpeta', () => {
  it.each([
    ['20300115 - Laguna* ', 'Laguna', 'servicio'],
    ['20300115-18 - Laguna', 'Laguna', 'personal'],
    ['Laguna*', 'Laguna', 'servicio'],
    ['20300115 - Pueblo (casa y sierra)', 'Pueblo (casa y sierra)', 'personal'],
  ])('%s', (n, lugar, operador) => expect(leerCarpeta(n)).toEqual({ lugar, operador }));
  it('sin carpeta no supone nada', () => expect(leerCarpeta(null)).toEqual({ lugar: '', operador: null }));
});

describe('proponer', () => {
  it('agrupa la salida y cuenta también los vuelos de segundos', () => {
    const { filas, avisos } = proponer(cuatro, [], a());
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ fecha: '2030-01-15', lugar: 'Laguna', salida: '09:18', llegada: '10:59', aterrizajes: 4, segundos: 1804, operador: 'servicio', dronTexto: 'Multirrotor, DJI, Mavic 3 Thermal', registro: 'SERIE-1', actividad: 'Actividad habitual', observaciones: 'Archivado', origen: 'airdata' });
    expect(avisos).toEqual([]);
  });
  it('separa por día y por dron', () => {
    expect(proponer([v('1', '2030-07-08T10:00', 60, '20300708-11 - Casa'), v('2', '2030-07-09T10:00', 60, '20300708-11 - Casa')], [], a()).filas.map((f) => f.fecha)).toEqual(['2030-07-08', '2030-07-09']);
    expect(proponer([v('1', '2030-07-08T10:00', 60), v('2', '2030-07-08T10:10', 60, '20300115 - Laguna*', { ...dron, id: 'd2' })], [], a()).filas).toHaveLength(2);
  });
  it('cruza la medianoche sin avisar', () => {
    const { filas, avisos } = proponer([v('1', '2030-01-15T23:50', 1200)], [], a());
    expect(filas[0]).toMatchObject({ fecha: '2030-01-15', salida: '23:50', llegada: '00:10' });
    expect(avisos).toEqual([]);
  });
  it('pegar dos veces no duplica, y se respetan los descartados', () => {
    const { filas } = proponer(cuatro, [], a());
    expect(proponer(cuatro, filas, a())).toMatchObject({ filas: [], repetidos: 4 });
    expect(proponer(cuatro, [], a(), ['1', '2', '3', '4']).filas).toEqual([]);
    expect(proponer([...cuatro, ...cuatro], [], a()).filas[0].aterrizajes).toBe(4);
  });
  it('un vuelo que llega tarde completa la fila ya guardada sin perder los textos', () => {
    const [f] = proponer(cuatro.slice(1), [], a()).filas;
    const guardada: Fila = { ...f, lugar: 'Laguna corregida', observaciones: 'Coordinado' };
    const r = proponer(cuatro, [guardada], a());
    expect(r.filas).toHaveLength(1);
    expect(r.filas[0]).toMatchObject({ id: f.id, lugar: 'Laguna corregida', observaciones: 'Coordinado', aterrizajes: 4, segundos: 1804 });
    expect(r.avisos.map((x) => x.texto).join()).toMatch(/ya guardada/);
    expect(aplicar([guardada], r.filas[0])).toHaveLength(1);
  });
  it('avisa si el libro ya tiene ese día en el histórico', () => {
    const vieja = { ...proponer(cuatro, [], a()).filas[0], id: 'h', origen: 'historico' as const, vuelos: [] };
    expect(proponer(cuatro, [vieja], a()).misma).not.toEqual({});
    expect(proponer(cuatro, [{ ...vieja, salida: '18:00', llegada: '18:30' }], a()).avisos[0].texto).toMatch(/ya hay una salida/i);
  });
  it('avisa si AirData ha cambiado un vuelo guardado, sin tocar el libro', () => {
    const libro = proponer(cuatro, [], a()).filas;
    const r = proponer([{ ...cuatro[0], segundos: 99 }], libro, a());
    expect(r.filas).toEqual([]);
    expect(r.cambios).toHaveLength(1);
  });
  it('dron desconocido: avisa y no inventa el registro', () => {
    const r = proponer(cuatro, [], ajustesVacios());
    expect(r.filas[0]).toMatchObject({ dronTexto: '', registro: '' });
    expect(Object.values(r.desconocidos)[0].modelo).toBe('Mavic3T');
  });
});

describe('leerLote', () => {
  const lote = { formato: 'libro-vuelo', version: 1, vuelos: cuatro, fallos: [] };
  it('acepta lo que copia el botón', () => expect(leerLote(' ' + JSON.stringify(lote) + '\n')).toEqual(lote));
  it.each(['hola', '', JSON.stringify(lote).slice(0, 80), '{"formato":"otro"}', JSON.stringify({ ...lote, vuelos: [{ id: 1 }] }), JSON.stringify({ ...lote, vuelos: [{ ...cuatro[0], salida: 'ayer' }] })])('rechaza %s', (t) =>
    expect(() => leerLote(t)).toThrow('Esto no son vuelos copiados con el botón'));
});

it('puedeGuardar dice lo que falta', () => {
  const [f] = proponer([v('1', '2030-01-15T10:00', 60, null)], [], a()).filas;
  expect(puedeGuardar(f)).toEqual(['lugar', 'operador']);
  expect(puedeGuardar({ ...f, lugar: 'X', operador: 'personal' })).toEqual([]);
  expect(puedeGuardar({ ...f, lugar: ' ', operador: 'personal', dronTexto: '', llegada: '' })).toEqual(['lugar', 'llegada', 'dron']);
});

it('ordenar: por fecha y hora; las filas sin fecha siguen a su anterior', () => {
  const f = (id: string, fecha: string, salida: string) => ({ ...proponer(cuatro, [], a()).filas[0], id, fecha, salida });
  expect(ordenar([f('b', '2030-01-02', '10:00'), f('sin', '', ''), f('a', '2030-01-01', '10:00'), f('c', '2030-01-02', '12:00')]).map((x) => x.id)).toEqual(['a', 'b', 'sin', 'c']);
});
