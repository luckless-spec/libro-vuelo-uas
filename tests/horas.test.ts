import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { exportar, importarHistorico, leerCeldas } from '../src/excel';
import { CATEGORIAS, categoriaDe, nombreDron, resumir } from '../src/horas';
import { ajustesVacios, type Fila } from '../src/tipos';

const fila = (id: string, x: Partial<Fila> = {}): Fila => ({ id, fecha: '2030-01-15', lugar: 'Laguna', salida: '09:15', llegada: '10:00', dronTexto: 'Multirrotor, DJI, Mavic Air', registro: 'S1', aterrizajes: 2, segundos: 1800, actividad: '', observaciones: '', operador: 'personal', vuelos: [], origen: 'historico', ...x });
const plantilla = new Uint8Array(readFileSync('plantilla/plantilla-vacia.xlsx'));

describe('categoriaDe', () => {
  it.each(CATEGORIAS.map((c) => [c.texto, c.id]))('%s', (t, id) => expect(categoriaDe(fila('1', { actividad: t }))).toBe(id));
  it.each([
    ['Vuelo - Categoría Abierta, subcategoría A3 - VLOS', 'A3'],
    ['Vuelo - Categoría Abierta, subcategorías A1 y A3 - VLOS', 'A1 y A3'],
    ['Vuelo - VLOS', ''], ['', ''], ['Carretera A3', ''],
  ])('texto antiguo: %s', (t, id) => expect(categoriaDe(fila('1', { actividad: t }))).toBe(id));
  it('lo escrito en «Otro» cuenta como otro aunque nombre una categoría', () => {
    expect(categoriaDe(fila('1', { actividad: 'Curso A2 en categoría abierta', categoria: 'otro' }))).toBe('otro');
    expect(categoriaDe(fila('1', { actividad: 'Interior', origen: 'airdata' }))).toBe('otro');
  });
});

it('asignar una categoría manda sobre el texto antiguo, que no cambia, también en el Excel', async () => {
  const f = [fila('1', { actividad: 'subcategorías A1 y A3', categoria: 'A3' }), fila('2', { actividad: 'Vuelo - VLOS', categoria: 'A3' })];
  expect(resumir(f).categorias.find((c) => c.id === 'A3')!.salidas).toBe(2);
  const h = leerCeldas(await exportar(plantilla, f, ajustesVacios(), { operador: 'todo' }));
  expect([h[1].celdas.get('K5'), h[1].celdas.get('K6')].sort()).toEqual(['Vuelo - VLOS', 'subcategorías A1 y A3']);
  expect([...h[2].celdas.values()].join()).not.toMatch(/sin separar|Sin categoría/);
});

const filas = [
  fila('1', { actividad: CATEGORIAS[0].texto }), fila('2', { dronTexto: 'multirrotor, DJI,  Mavic Air ', segundos: 60, actividad: 'Vuelo - VLOS' }),
  fila('3', { dronTexto: 'Multirrotor, DJI, Mavic 3 Thermal', segundos: 7200, actividad: 'subcategorías A1 y A3', operador: 'servicio' }), fila('4', { dronTexto: '', segundos: null, aterrizajes: null }),
];
it('resumir: suma por modelo y por categoría, y ambas cuadran con el total', () => {
  const r = resumir(filas);
  expect(r.total).toEqual({ salidas: 4, aterrizajes: 6, segundos: 9060 });
  expect(r.drones.map((d) => [d.nombre, d.salidas, d.segundos])).toEqual([['DJI Mavic 3 Thermal', 1, 7200], ['DJI Mavic Air', 2, 1860], ['Sin dron anotado', 1, 0]]);
  expect(r.categorias.map((c) => [c.nombre, c.segundos])).toEqual([...CATEGORIAS.map((c, i) => [c.texto, i === 0 ? 1800 : 0]), ['Otro', 0], ['Categoría Abierta - subcategorías A1 y A3, sin separar', 7200], ['Sin categoría anotada', 60]]);
  for (const g of [r.drones, r.categorias]) expect(g.reduce((s, x) => s + x.segundos, 0)).toBe(9060);
  expect(nombreDron('Ala fija')).toBe('Ala fija');
});

it('el Excel lleva una hoja con esas horas, sin tocar las otras dos ni la importación', async () => {
  const b = await exportar(plantilla, filas, ajustesVacios(), { operador: 'todo' }), hojas = leerCeldas(b);
  expect(hojas.map((h) => h.nombre)).toEqual(['Libro_del_Piloto', 'Registro de vuelos', 'Resumen de horas']);
  const c = hojas[2].celdas, busca = (t: string) => [...c].find(([, v]) => v === t)![0].slice(1);
  const n = busca('DJI Mavic 3 Thermal');
  expect([c.get('B' + n), c.get('C' + n), c.get('D' + n), c.get('E' + n)]).toEqual([1, 2, 7200 / 86400, 2]);
  expect(c.get('E' + busca('Categoría Específica - SORA'))).toBe(0);
  const x = unzipSync(b), s3 = strFromU8(x['xl/worksheets/sheet3.xml']);
  expect(s3.match(/<f>SUM/g)).toHaveLength(12);
  for (const f of ['[Content_Types].xml', 'xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet3.xml']) expect(new DOMParser().parseFromString(strFromU8(x[f]), 'application/xml').querySelector('parsererror')).toBeNull();
  const st = new DOMParser().parseFromString(strFromU8(x['xl/styles.xml']), 'application/xml').querySelector('cellXfs')!;
  expect(st.children.length).toBe(Number(st.getAttribute('count')));
  expect((await importarHistorico(b)).filas).toHaveLength(4);
  const solo = leerCeldas(await exportar(plantilla, filas, ajustesVacios(), { operador: 'servicio' }))[2].celdas;
  expect([...solo.values()]).not.toContain('DJI Mavic Air');
});
