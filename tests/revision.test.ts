// Fallos encontrados en la revisión independiente: una prueba por cada uno
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { leerFicha, leerFilas } from '../boton/leer.js';
import { problemas } from '../herramientas/sin-datos.mjs';
import { Almacen } from '../src/almacen';
import { app, Bloqueado } from '../src/app';
import { exportar, filtrar, importarHistorico, juntarHistorico, leerCeldas } from '../src/excel';
import { proponer } from '../src/reglas';
import { ajustesVacios, datosVacios, type Fila, type Vuelo } from '../src/tipos';

const dron = { id: 'd1', nombre: 'Prueba', modelo: 'Mavic3T' };
const v = (id: string, salida: string, segundos: number, carpeta: string | null = '20300115 - Laguna'): Vuelo => ({ id, salida, segundos, carpeta, dron });
const a = () => ({ ...ajustesVacios(), drones: [{ id: 'd1', modelo: 'Mavic3T', texto: 'Dron', registro: 'S1' }] });
const plantilla = new Uint8Array(readFileSync('plantilla/plantilla-vacia.xlsx'));
const fila = (id: string, x: Partial<Fila> = {}): Fila => ({ id, fecha: '2030-01-15', lugar: 'Laguna', salida: '09:15', llegada: '10:00', dronTexto: 'Dron', registro: 'S1', aterrizajes: 1, segundos: 600, actividad: '', observaciones: '', operador: 'personal', vuelos: [], origen: 'historico', ...x });

describe('vuelo tardío', () => {
  const [f] = proponer([v('1', '2030-01-15T09:00', 600), v('2', '2030-01-15T09:30', 600)], [], a()).filas;
  it('2: suma a lo corregido a mano en lugar de deshacerlo, y lo dice', () => {
    const manual = { ...f, fecha: '2030-01-14', salida: '08:50', llegada: '10:30', segundos: 1500, aterrizajes: 5 };
    const r = proponer([v('3', '2030-01-15T11:00', 600)], [manual], a());
    expect(r.filas[0]).toMatchObject({ fecha: '2030-01-14', salida: '08:50', llegada: '11:10', segundos: 2100, aterrizajes: 6 });
    expect(r.filas[0].vuelos).toHaveLength(3);
    expect(r.avisos[0].texto).toMatch(/a mano/);
  });
  it('20: si la carpeta ha cambiado de nombre, avisa de que ya hay una salida en ese lugar', () => {
    const r = proponer([v('3', '2030-01-15T11:00', 600, '20300115 - Laguna*')], [f], a());
    expect(r.avisos.map((x) => x.texto).join()).toMatch(/otra carpeta/);
  });
  it('15: avisa si el dron no tiene registro anotado', () => {
    const aj = a(); aj.drones[0].registro = '';
    expect(proponer([v('1', '2030-01-15T09:00', 600)], [], aj).avisos[0].texto).toMatch(/registro/);
  });
});

describe('histórico', () => {
  it('3: señala las salidas de un día que ya vino de AirData', () => {
    const libro = [fila('a', { salida: '09:18', vuelos: [v('1', '2030-01-15T09:18', 600)], origen: 'airdata' })];
    expect(juntarHistorico(libro, { filas: [fila('h')], dudas: [], ajustes: {} })[0].duda).toMatch(/AirData/);
    expect(juntarHistorico([], { filas: [fila('h')], dudas: [], ajustes: {} })[0].duda).toBeUndefined();
    // con el vuelo aún por revisar, el aviso sale en la propuesta porque se calcula sobre el libro actual
    expect(proponer([v('1', '2030-01-15T09:18', 600)], [fila('h')], a()).avisos.map((x) => x.texto).join()).toMatch(/ya hay una salida/i);
  });
  it('11: fechas y horas de texto imposibles se señalan y no estropean el Excel', async () => {
    const { strFromU8, strToU8, unzipSync, zipSync } = await import('fflate');
    const con = async (fecha: string, hora: string) => {
      const z = unzipSync(await exportar(plantilla, [fila('x')], a(), { operador: 'personal' }));
      const celda = (r: string, t: string) => (/^[\d.]+$/.test(t) ? `<c r="${r}"><v>${t}</v></c>` : `<c r="${r}" t="inlineStr"><is><t>${t}</t></is></c>`);
      z['xl/worksheets/sheet2.xml'] = strToU8(strFromU8(z['xl/worksheets/sheet2.xml']).replace(/<c r="A5".*?<\/c>/, celda('A5', fecha)).replace(/<c r="C5".*?<\/c>/, celda('C5', hora)));
      return importarHistorico(zipSync(z));
    };
    for (const mala of ['05/13/2024', '31/02/2024', '99999999999']) {
      const r = await con(mala, '0.4');
      expect(r.filas[0].fecha).toBe(''); expect(r.dudas[0].texto).toContain(mala);
    }
    expect((await con('28/02/2024', '9:18 PM')).filas[0]).toMatchObject({ fecha: '2024-02-28', salida: '21:18' });
    expect((await con('28/02/2024', 'mañana')).dudas[0].texto).toContain('mañana');
    const b = await exportar(plantilla, [fila('x', { fecha: '2024-13-05' })], a(), { operador: 'personal' });
    expect(strFromU8(unzipSync(b)['xl/worksheets/sheet2.xml'])).not.toContain('NaN');
  });
  it('12: el mismo libro con una fila insertada no duplica; dos filas distintas sin fecha no se confunden', async () => {
    const leer = async (fs: Fila[]) => importarHistorico(await exportar(plantilla, fs, a(), { operador: 'personal' }));
    const sin = fila('s', { fecha: '2030-01-16', salida: '', llegada: '' });
    const uno = await leer([sin]), otra = await leer([fila('n'), sin]);
    expect(juntarHistorico(uno.filas, otra).map((x) => x.salida)).toEqual(['09:15']);
    const x = await leer([fila('1', { fecha: '', salida: '', observaciones: 'una' })]), y = await leer([fila('1', { fecha: '', salida: '', observaciones: 'otra' })]);
    expect(juntarHistorico(x.filas, y)).toHaveLength(1);
  });
  it('17: una fila sin fecha acompaña a la anterior al filtrar', () => {
    const fs = [fila('1'), fila('2', { fecha: '2030-02-01' }), fila('3', { fecha: '' })];
    expect(filtrar(fs, { operador: 'todo', desde: '2030-01-20' }).map((f) => f.id)).toEqual(['2', '3']);
  });
  it('22: una salida corta que cruza la medianoche no es dudosa', async () => {
    const r = await importarHistorico(await exportar(plantilla, [fila('1', { salida: '23:50', llegada: '00:10' })], a(), { operador: 'personal' }));
    expect(r.dudas).toEqual([]); expect(leerCeldas(plantilla)).toHaveLength(2);
  });
});

describe('guardado', () => {
  const abrir = async () => { app.almacen = new Almacen(); await app.almacen.crear('123456', datosVacios()); app.entrar(datosVacios()); };
  beforeEach(() => { vi.stubGlobal('indexedDB', new IDBFactory()); localStorage.clear(); });
  it('8: dos cambios a la vez se conservan los dos, también al cambiar el código', async () => {
    await abrir();
    await Promise.all([app.cambiar((d) => { d.ultimaCopia = 'x'; }), app.cambiar((d) => { d.ajustes.nombre = 'N'; }), app.cambiarCodigo('abcdef'), app.cambiar((d) => { d.ajustes.licencia = 'L'; })]);
    const d = await new Almacen().abrir('abcdef');
    expect([d.ultimaCopia, d.ajustes.nombre, d.ajustes.licencia]).toEqual(['x', 'N', 'L']);
  });
  it('7: bloquear durante un guardado lo termina, pero no reabre el libro', async () => {
    await abrir();
    const p = app.cambiar((d) => { d.filas = [fila('1')]; });
    app.bloquear();
    await expect(p).rejects.toThrow(Bloqueado);
    app.ir('libro'); expect(app.pantalla).toBe('acceso');
    await expect(app.cambiar(() => {})).rejects.toThrow(Bloqueado);
    await app.enCola(async () => {}); expect(app.datos.filas).toEqual([]);
    expect((await new Almacen().abrir('123456')).filas).toHaveLength(1);
  });
  it('6: otra ventana no puede pisar el libro', async () => {
    const x = new Almacen(), y = new Almacen();
    await x.crear('123456', datosVacios()); await y.abrir('123456');
    await x.guardar({ ...datosVacios(), ultimaCopia: 'x' });
    await expect(y.guardar(datosVacios())).rejects.toThrow(/otra ventana/);
    await expect(y.cambiarCodigo('abcdef', datosVacios())).rejects.toThrow(/otra ventana/);
    await expect(new Almacen().crear('abcdef', datosVacios())).rejects.toThrow(/Ya hay/);
    expect((await new Almacen().abrir('123456')).ultimaCopia).toBe('x');
  });
});

describe('botón y control', () => {
  it('14: una ficha sin dron es un fallo', () => {
    const d = new DOMParser().parseFromString('<div class="mapV2-stats-left"><p class="infoborder">10:00AM (+01:00)</p><p class="infoboxvalue">00m 04s</p></div>', 'text/html');
    expect(() => leerFicha(d)).toThrow(/dron/);
  });
  it('13: distingue «sin carpeta» de «carpeta sin nombre conocido»', () => {
    const f = (g: string) => ['', '', 'Jan 15th, 2030 10:59AM', '', '', '', '', 'a'.repeat(32), '1894701540', '', '3', g, '', ''];
    expect(leerFilas([f('700009'), f('')], new Map()).map((x: { sinNombre: boolean }) => x.sinNombre)).toEqual([true, false]);
  });
  it('10: reconoce correos de cualquier dominio', () => {
    for (const c of ['nombre' + '@servicio.gob.es', 'a' + '@mail.empresa.com', 'a' + '@b.cat']) expect(problemas('a.txt', new TextEncoder().encode(c))).toHaveLength(1);
  });
});
