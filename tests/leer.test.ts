import { describe, expect, it } from 'vitest';
import { horaDeEpoch, leerDuracion, leerFecha, leerFicha, leerFilas, leerGrupos } from '../boton/leer.js';
import { ficha } from './fixtures/airdata.mjs';

const doc = (h: string) => new DOMParser().parseFromString(h, 'text/html');

it.each([
  ['Dec 1st, 2026 10:59AM', '2026-12-01T10:59'], ['Jan 2nd, 2030 12:05AM', '2030-01-02T00:05'],
  ['Jan 2nd, 2030 12:05PM', '2030-01-02T12:05'], ['May 31st, 2030 07:47PM', '2030-05-31T19:47'], ['Mi vuelo', null],
])('leerFecha %s', (t, r) => expect(leerFecha(t)).toBe(r));
it('leerDuracion', () => {
  expect(leerDuracion('00m 04s')).toBe(4);
  expect(leerDuracion('1h 02m 03s')).toBe(3723);
  expect(() => leerDuracion('--')).toThrow();
});
it('horaDeEpoch aplica el desfase', () => expect(horaDeEpoch(1893456000, '+01:00')).toBe('2030-01-01T01:00'));

describe('leerFicha', () => {
  it('lee tiempo, dron y hora', () => expect(leerFicha(doc(ficha({ hora: '10:59AM', dur: '07m 31s', dron: 'Aguilucho', dronId: 'd'.repeat(32), modelo: 'Mavic3T/Android' })))).toEqual({
    segundos: 451, hora: '10:59', desfase: '+01:00', dron: { id: 'd'.repeat(32), nombre: 'Aguilucho', modelo: 'Mavic3T' } }));
  it('falla si no hay ficha', () => expect(() => leerFicha(doc('<p>Inicia sesión</p>'))).toThrow());
});

it('leerGrupos y leerFilas: del selector y de la tabla, con carpeta y sin ella', () => {
  const g = leerGrupos(doc('<select id="existing_flight_group"><option value="123456" data-title="20300115 - Peña &amp; Río*">x</option></select>'));
  expect(g.get('123456')).toBe('20300115 - Peña & Río*');
  const fila = (id: string, grupo: string, titulo = 'Jan 15th, 2030 10:59AM') => ['<input>', '', titulo, 'Piloto', 'Dron', 'x@y.z', '', id, '1894701540', 'a_bcd', '3', grupo, '', ''];
  expect(leerFilas([fila('', ''), fila('a'.repeat(32), '123456'), fila('b'.repeat(32), '', '<b>Mi vuelo</b>')], g)).toEqual([
    { id: 'a'.repeat(32), titulo: 'Jan 15th, 2030 10:59AM', salida: '2030-01-15T10:59', epoch: 1894701540, carpeta: '20300115 - Peña & Río*', sinNombre: false },
    { id: 'b'.repeat(32), titulo: 'Mi vuelo', salida: null, epoch: 1894701540, carpeta: null, sinNombre: false }]);
});
