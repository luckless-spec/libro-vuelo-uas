import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { expect, it } from 'vitest';
import { exportar, importarHistorico, juntarHistorico, leerCeldas } from '../src/excel';
import { ajustesVacios, type Ajustes, type Fila } from '../src/tipos';

const plantilla = new Uint8Array(readFileSync('plantilla/plantilla-vacia.xlsx'));
const a: Ajustes = { ...ajustesVacios(), numeros: { personal: 'OP-P', servicio: 'OP-S' }, nombreServicio: 'Servicio X' };
const fila = (n: number, x: Partial<Fila> = {}): Fila => ({ id: String(n), fecha: `2030-01-0${n}`, lugar: 'Laguna', salida: '09:00', llegada: '10:00', dronTexto: 'Multirrotor, DJI, Mini', registro: 'S1', aterrizajes: 2, segundos: 1800, actividad: '', observaciones: 'Obs', operador: 'personal', vuelos: [], origen: 'airdata', ...x });
const filas = [fila(1), fila(2, { operador: 'servicio', lugar: 'Sierra', segundos: 3600 }), fila(3, { operador: 'servicio', lugar: 'Monte*', segundos: 3600 })];

/** Color de fondo de una celda del registro */
function fondo(b: Uint8Array, ref: string): string {
  const z = unzipSync(b), dom = (f: string) => new DOMParser().parseFromString(strFromU8(z[f]), 'application/xml');
  const s = Number(dom('xl/worksheets/sheet2.xml').querySelector(`c[r="${ref}"]`)!.getAttribute('s')), e = dom('xl/styles.xml');
  const xfs = e.querySelector('cellXfs')!, fills = e.querySelector('fills')!;
  expect([xfs.children.length, fills.children.length]).toEqual([Number(xfs.getAttribute('count')), Number(fills.getAttribute('count'))]);
  return fills.children[Number(xfs.children[s].getAttribute('fillId'))].querySelector('fgColor')?.getAttribute('rgb') ?? '';
}

it('con todos los operadores, el Servicio se ve en el lugar, en el color de la fila y en la leyenda', async () => {
  const b = await exportar(plantilla, filas, a, { operador: 'todo' }), c = leerCeldas(b)[1].celdas;
  expect([c.get('B5'), c.get('B6'), c.get('B7')]).toEqual(['Laguna', 'Sierra *', 'Monte *']);
  for (const col of ['A', 'K', 'U']) { expect(fondo(b, col + 5)).toBe(''); expect(fondo(b, col + 6)).toBe('FFF8DCE9'); expect(fondo(b, col + 8)).toBe(''); }
  expect(c.get('A1')).toMatch(/personal.*OP-P/i); expect(c.get('A2')).toMatch(/\*.*Servicio X.*OP-S/);
  expect(c.get('A3')).toMatch(/^FECHA/);
});
it('el resumen suma las horas de cada operador', async () => {
  const c = leerCeldas(await exportar(plantilla, filas, a, { operador: 'todo' }))[2].celdas;
  const de = (t: string) => { const n = [...c].find(([, v]) => v === t)![0].slice(1); return [c.get('B' + n), c.get('C' + n), c.get('E' + n)]; };
  expect(de('Personal (OP-P)')).toEqual([1, 2, 0.5]);
  expect(de('Servicio X (OP-S) *')).toEqual([2, 4, 2]);
});
it('el libro de un solo operador sale sin marcas', async () => {
  const b = await exportar(plantilla, filas, a, { operador: 'servicio' }), h = leerCeldas(b);
  expect(h[1].celdas.get('B5')).toBe('Sierra'); expect(fondo(b, 'B5')).toBe(''); expect(String(h[1].celdas.get('A1') ?? '').trim()).toBe('');
  expect([...h[2].celdas.values()]).not.toContain('OPERADOR');
});
it('volver a cargar el Excel no arrastra el asterisco ni duplica', async () => {
  const r = await importarHistorico(await exportar(plantilla, filas, a, { operador: 'todo' }));
  expect(r.filas.map((f) => [f.lugar, f.operador])).toEqual([['Laguna', 'personal'], ['Sierra', 'servicio'], ['Monte', 'servicio']]);
  expect(juntarHistorico(filas, r)).toEqual([]);
});
