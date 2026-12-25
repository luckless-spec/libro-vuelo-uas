import { readFileSync } from 'node:fs';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { beforeAll, describe, expect, it } from 'vitest';
import { exportar, importarHistorico, leerCeldas } from '../src/excel';
import { ajustesVacios, type Ajustes, type Fila } from '../src/tipos';

const plantilla = new Uint8Array(readFileSync('plantilla/plantilla-vacia.xlsx'));
const a: Ajustes = { ...ajustesVacios(), nombre: 'Piloto & Prueba', direccion: 'Calle <Falsa>\n00000', licencia: 'LIC-1', numeros: { personal: 'OP-PERSONAL', servicio: 'OP-SERVICIO' }, nombreServicio: 'Servicio X' };
const fila = (n: number, x: Partial<Fila> = {}): Fila => ({ id: String(n), fecha: `2030-01-${String((n % 28) + 1).padStart(2, '0')}`, lugar: 'Laguna', salida: '09:18', llegada: '10:59', dronTexto: 'Multirrotor', registro: 'S1', aterrizajes: 2, segundos: 3723, actividad: 'VLOS', observaciones: 'Obs', operador: 'personal', vuelos: [], origen: 'airdata', ...x });
const hoja = (b: Uint8Array, n: number) => leerCeldas(b)[n].celdas;

describe('plantilla', () => {
  it('no lleva datos ni metadatos', () => {
    const [p, r] = leerCeldas(plantilla);
    expect([...p.celdas].filter(([k]) => !k.startsWith('A')).filter(([, v]) => v !== '')).toEqual([]);
    expect([...r.celdas].filter(([k]) => /^[A-Z]+[5-7]$/.test(k))).toEqual([]);
    expect(strFromU8(unzipSync(plantilla)['docProps/core.xml'])).not.toMatch(/creator|modifiedBy/i);
  });
});

describe('exportar', () => {
  it('escribe filas, portada y totales', async () => {
    const b = await exportar(plantilla, [fila(2), fila(1, { segundos: 55 * 60 + 52, aterrizajes: 4 })], a, { operador: 'personal' });
    const p = hoja(b, 0), r = hoja(b, 1);
    expect([p.get('B4'), p.get('B7'), p.get('B8'), p.get('B10')]).toEqual(['Piloto & Prueba', 'OP-PERSONAL', 'LIC-1', 'Calle <Falsa>\n00000']);
    expect(r.get('A5')).toBe(47485); // 2/1/2030
    expect(r.get('C5')).toBeCloseTo((9 * 60 + 18) / 1440, 10);
    expect(['G5', 'H5', 'I5', 'J5', 'L5', 'M5', 'N5'].map((c) => r.get(c))).toEqual([0, 55, 52, 4, 0, 55, 52]);
    expect(['G6', 'H6', 'I6', 'L6', 'M6', 'N6'].map((c) => r.get(c))).toEqual([1, 2, 3, 1, 2, 3]);
    expect([r.get('B6'), r.get('E6'), r.get('F6'), r.get('K6'), r.get('U6')]).toEqual(['Laguna', 'Multirrotor', 'S1', 'VLOS', 'Obs']);
    expect([r.get('G52'), r.get('H52'), r.get('I52'), r.get('J52')]).toEqual([1, 57, 55, 6]);
    expect(r.get('G54')).toBeCloseTo((3723 + 3352) / 3600, 6);
    const x = strFromU8(unzipSync(b)['xl/worksheets/sheet2.xml']);
    expect(x).toContain('<f>SUM(H5:H51)</f>');
    expect(x).toContain('<f>(H52/60)+(I52/3600)+G52</f>');
    expect(x).toContain('U52:U56');
  });
  it('sin día ni noche', async () => {
    const t = [...hoja(await exportar(plantilla, [fila(1)], a, { operador: 'todo' }), 1).values()];
    expect(t).toContain('ATERRIZAJES'); expect(t).not.toContain('DÍA'); expect(t).not.toContain('NOCHE');
  });
  it('crece con más filas que huecos y los totales las cubren todas', async () => {
    const b = await exportar(plantilla, Array.from({ length: 80 }, (_, i) => fila(i)), a, { operador: 'personal' });
    const x = strFromU8(unzipSync(b)['xl/worksheets/sheet2.xml']);
    expect(x).toContain('<f>SUM(J5:J84)</f>'); expect(x).toContain('U85:U89');
    expect(hoja(b, 1).get('J85')).toBe(160); expect(hoja(b, 1).get('F85')).toBe('TOTAL ACUMULADO');
    const est = (r: number) => /s="(\d+)"/.exec(new RegExp(`<c r="C${r}"[^>]*`).exec(x)![0])![1];
    expect(est(40)).toBe(est(70));
    expect(new Set([...x.matchAll(/<row r="(\d+)"/g)].map((m) => m[1])).size).toBe(89);
  });
  it('filtra por operador y fechas', async () => {
    const fs = [fila(1), fila(2, { operador: 'servicio', lugar: 'Sierra' }), fila(3, { operador: 'servicio', lugar: 'Fuera' })];
    const b = await exportar(plantilla, fs, a, { operador: 'servicio', hasta: '2030-01-03' });
    expect(hoja(b, 0).get('B7')).toBe('OP-SERVICIO');
    expect([hoja(b, 1).get('B5'), hoja(b, 1).get('B6')]).toEqual(['Sierra', undefined]);
    const t = hoja(await exportar(plantilla, fs, a, { operador: 'todo' }), 1);
    expect(t.get('U5')).toBe('Operador: OP-PERSONAL (Personal). Obs');
    expect(t.get('U6')).toBe('Operador: OP-SERVICIO (Servicio X). Obs');
  });
  it('un texto que parece fórmula se queda en texto', async () => {
    const b = await exportar(plantilla, [fila(1, { lugar: '=1+1' })], a, { operador: 'personal' });
    expect(hoja(b, 1).get('B5')).toBe('=1+1');
    expect(strFromU8(unzipSync(b)['xl/worksheets/sheet2.xml'])).not.toContain('<f>1+1');
  });
  it('los huecos del histórico siguen vacíos', async () => {
    const b = await exportar(plantilla, [fila(1, { salida: '', llegada: '', segundos: null, aterrizajes: null })], a, { operador: 'personal' });
    expect(['C5', 'D5', 'G5', 'H5', 'J5'].map((c) => hoja(b, 1).get(c))).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });
});

/** Libro inventado con el formato antiguo: Aterrizajes en J (día) y K (noche) */
function antiguo(filas: (string | number | null)[][]): Uint8Array {
  const cab = [[], ['FECHA (dd/mm/aa)', 'LUGAR DE OPERACIÓN', 'HORAS', null, 'RPAS', null, 'TIEMPO DE VUELO', null, null, 'ATERRIZAJES', null, 'ACTIVIDAD REALIZADA Y CONDICIONES OPERACIONALES', 'FUNCIÓN DEL PILOTO', ...Array(8).fill(null), 'OBSERVACIONES Y ANOTACIONES'],
    [null, null, 'SALIDA', 'LLEGADA', 'CATEGORÍA, MARCA, MODELO', 'REGISTRO', 'HORAS', 'MINUTOS', 'SEGUNDOS', 'DÍA', 'NOCHE']];
  const L = 'ABCDEFGHIJKLMNOPQRSTUV';
  const xml = (rs: (string | number | null)[][], ini: number) => `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rs.map((r, i) => `<row r="${i + ini}">${r.map((c, j) => (c === null || c === undefined ? '' : typeof c === 'number' ? `<c r="${L[j]}${i + ini}"><v>${c}</v></c>` : `<c r="${L[j]}${i + ini}" t="inlineStr"><is><t>${c}</t></is></c>`)).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const z = unzipSync(plantilla);
  z['xl/worksheets/sheet1.xml'] = strToU8(xml([['Nombre y apellidos del titular', 'Ana Prueba'], [], [], ['Número de Registro de Operador UAS', 'OP-1'], ['Número de identificación de licencia', 'LIC-9'], [], ['Dirección del titular', 'Calle 1']], 4));
  z['xl/worksheets/sheet2.xml'] = strToU8(xml([...cab, ...filas, [null, null, null, null, null, 'TOTAL ACUMULADO', 99]], 2));
  return zipSync(z);
}
const d = (iso: string) => Date.parse(iso) / 86400000 + 25569;
const h = (t: string) => (Number(t.slice(0, 2)) * 60 + Number(t.slice(3))) / 1440;
const vieja = (f: string | null, s: string | null, l: string | null, min: number | null, dia: number | null, noche: number | null, lugar: string | null = 'Lago') =>
  [f && d(f), lugar, s && h(s), l && h(l), 'Multirrotor', 'S9', min === null ? null : 0, min, min === null ? null : 30, dia, noche, 'VLOS', 0, min, 30, null, null, null, null, null, null, 'Notas'];

describe('importarHistorico', () => {
  let r: Awaited<ReturnType<typeof importarHistorico>>;
  beforeAll(async () => {
    r = await importarHistorico(antiguo([
      vieja('2022-02-25', '17:47', '18:28', 37, 3, null), vieja('2022-04-05', '16:13', '16:24', 11, 1, 1), vieja('2022-03-05', '16:52', '17:04', 11, 1, null),
      vieja('2923-06-19', '19:39', '20:23', 39, 4, null), vieja('2026-03-18', '18:28', '19:19', 55, 4, null), vieja('2026-04-25', null, null, null, null, null, null), vieja('2026-04-30', '20:17', '09:41', 50, 2, null)]));
  });
  it('conserva los valores y suma día y noche', () => {
    expect(r.filas).toHaveLength(7);
    expect(r.filas[0]).toMatchObject({ fecha: '2022-02-25', lugar: 'Lago', salida: '17:47', llegada: '18:28', segundos: 37 * 60 + 30, aterrizajes: 3, dronTexto: 'Multirrotor', registro: 'S9', actividad: 'VLOS', observaciones: 'Notas', origen: 'historico', operador: 'personal' });
    expect(r.filas[1].aterrizajes).toBe(2);
    expect(r.filas[3].fecha).toBe('2923-06-19');
    expect(r.filas[5]).toMatchObject({ lugar: '', salida: '', segundos: null, aterrizajes: null });
    expect(r.ajustes).toMatchObject({ nombre: 'Ana Prueba', licencia: 'LIC-9', direccion: 'Calle 1', numeros: { personal: 'OP-1' }, actividad: 'VLOS', observaciones: 'Notas' });
  });
  it('señala las filas dudosas y solo esas', () => {
    expect(r.dudas.map((x) => [x.fila, x.texto.split(':')[0]])).toEqual([[7, 'Fecha desordenada'], [8, 'Año imposible'], [9, 'Tiempo volado mayor que la franja'], [10, 'Fila incompleta'], [11, 'Llegada anterior a la salida']]);
    expect(r.dudas[0].id).toBe(r.filas[2].id);
  });
  it('lee también lo que exporta la app, con su operador', async () => {
    const ida = [fila(1), fila(2, { operador: 'servicio' })];
    const v = await importarHistorico(await exportar(plantilla, ida, a, { operador: 'todo' }));
    expect(v.filas.map((f) => [f.operador, f.observaciones, f.segundos, f.aterrizajes, f.actividad])).toEqual([['personal', 'Obs', 3723, 2, 'VLOS'], ['servicio', 'Obs', 3723, 2, 'VLOS']]);
    expect(v.dudas).toEqual([]);
  });
  it('rechaza otros archivos', async () => {
    await expect(importarHistorico(new Uint8Array([1, 2, 3]))).rejects.toThrow(/No reconozco/);
  });
});
