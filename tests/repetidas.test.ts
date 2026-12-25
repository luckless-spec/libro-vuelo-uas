import { describe, expect, it } from 'vitest';
import { enlazar, proponer } from '../src/reglas';
import { ajustesVacios, type Fila, type Vuelo } from '../src/tipos';
const v = (id: string, salida: string, segundos: number, carpeta = '20300115 - Laguna'): Vuelo => ({ id, salida, segundos, carpeta, dron: { id: 'dx', nombre: 'APODO', modelo: '' } });
const vieja = (x: Partial<Fila> = {}): Fila => ({ id: 'h', fecha: '2030-01-15', lugar: 'Laguna (orilla)', salida: '09:18', llegada: '10:00', dronTexto: 'Multirrotor, DJI, Mini 5 Pro', registro: 'S9', aterrizajes: 2, segundos: 1500, actividad: 'Texto', observaciones: 'Obs', operador: 'personal', vuelos: [], origen: 'historico', ...x });
const dos = [v('1', '2030-01-15T09:18', 600), v('2', '2030-01-15T09:40', 890)];

describe('salida que ya está en el Excel cargado', () => {
  it('la reconoce por día y horas, y de ella saca qué dron es el apodo, también para otras salidas', () => {
    const r = proponer([...dos, v('3', '2030-02-01T12:00', 60, '20300201 - Otra')], [vieja()], ajustesVacios());
    expect(r.misma[r.filas[0].id].id).toBe('h');
    expect(r.filas.map((f) => [f.dronTexto, f.registro])).toEqual([['Multirrotor, DJI, Mini 5 Pro', 'S9'], ['Multirrotor, DJI, Mini 5 Pro', 'S9']]);
    expect(r.avisos.filter((x) => x.filaId === r.filas[1].id).map((x) => x.texto).join()).toMatch(/APODO.*DJI Mini 5 Pro.*15\/01\/2030/);
    expect(r.desconocidos).toEqual({});
  });
  it('no adivina si las horas no coinciden o si dos salidas apuntan a drones distintos', () => {
    const r = proponer(dos, [vieja({ salida: '17:00', llegada: '18:00' })], ajustesVacios());
    expect(r.misma).toEqual({}); expect(r.filas[0].dronTexto).toBe(''); expect(r.desconocidos[r.filas[0].id].nombre).toBe('APODO');
    const q = proponer([...dos, v('3', '2030-02-01T12:00', 600, 'Otra')], [vieja(), vieja({ id: 'h2', fecha: '2030-02-01', salida: '12:00', llegada: '12:10', dronTexto: 'Otro dron' })], ajustesVacios());
    expect(q.filas.map((f) => f.dronTexto)).toEqual(['', '']);
  });
  it('reconoce la salida aunque su hora de llegada esté mal anotada', () => {
    const r = proponer(dos, [vieja({ llegada: '08:00' })], ajustesVacios());
    expect(r.misma[r.filas[0].id]?.id).toBe('h');
  });
  it('enlazar no duplica: conserva el libro o, si se pide, corrige solo fecha, horas, tiempo y aterrizajes', () => {
    const libro = [vieja({ duda: 'x' })], p = proponer(dos, libro, ajustesVacios()).filas[0];
    const igual = enlazar(libro, 'h', p, false), nuevo = enlazar(libro, 'h', p, true);
    expect(igual).toEqual([{ ...libro[0], vuelos: p.vuelos }]);
    expect(nuevo[0]).toMatchObject({ id: 'h', lugar: 'Laguna (orilla)', observaciones: 'Obs', actividad: 'Texto', llegada: '09:54', segundos: 1490 });
    expect(nuevo[0].duda).toBeUndefined();
    for (const l of [igual, nuevo]) expect(proponer(dos, l, ajustesVacios()).filas).toEqual([]);
  });
});
