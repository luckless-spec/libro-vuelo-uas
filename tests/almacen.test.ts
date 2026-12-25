import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { webcrypto } from 'node:crypto';
import { beforeEach, expect, it, vi } from 'vitest';
import { Almacen } from '../src/almacen';
import { datosVacios } from '../src/tipos';

if (!globalThis.crypto?.subtle) vi.stubGlobal('crypto', webcrypto);
const datos = () => ({ ...datosVacios(), ajustes: { ...datosVacios().ajustes, nombre: 'Lugar Secreto' } });
const crudo = async () => JSON.stringify(await new Promise((ok) => {
  const r = indexedDB.open('libro-vuelo');
  r.onsuccess = () => { const q = r.result.transaction('datos').objectStore('datos').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.map((x) => ({ ...x, sal: [...x.sal], iv: [...x.iv], cifrado: String.fromCharCode(...new Uint8Array(x.cifrado)) }))); }; };
}));
beforeEach(() => { vi.stubGlobal('indexedDB', new IDBFactory()); localStorage.clear(); });

it('crea, guarda, bloquea y abre; nada queda en claro', async () => {
  const a = new Almacen();
  expect(await a.estado()).toBe('nuevo');
  await a.crear('123456', datos());
  expect(await a.estado()).toBe('bloqueado');
  expect(await crudo()).not.toContain('Secreto');
  await a.guardar({ ...datos(), ultimaCopia: '2030-01-01' });
  a.bloquear();
  await expect(a.guardar(datos())).rejects.toThrow(/bloqueado/);
  const b = new Almacen();
  await expect(b.abrir('654321')).rejects.toThrow('Código incorrecto');
  expect((await b.abrir('123456')).ultimaCopia).toBe('2030-01-01');
});
it('guardados seguidos: queda el último', async () => {
  const a = new Almacen(); await a.crear('123456', datos());
  await Promise.all(['1', '2', '3'].map((x) => a.guardar({ ...datos(), ultimaCopia: x })));
  expect((await new Almacen().abrir('123456')).ultimaCopia).toBe('3');
});
it('exige un código de 6 caracteres y no pisa un libro existente', async () => {
  const a = new Almacen();
  await expect(a.crear('12345', datos())).rejects.toThrow(/6/);
  await a.crear('123456', datos());
  await expect(new Almacen().crear('999999', datos())).rejects.toThrow(/Ya hay/);
});
it('copia y restauración en otro teléfono; copia alterada o clave mala, rechazadas', async () => {
  const c = await Almacen.copia(datos(), 'clave larga');
  expect(new TextDecoder().decode(c)).not.toContain('Secreto');
  expect(await Almacen.restaurar(c, 'clave larga')).toEqual(datos());
  await expect(Almacen.restaurar(c, 'otra')).rejects.toThrow(/contraseña/i);
  const t = JSON.parse(new TextDecoder().decode(c)); t.cifrado = 'AAAA' + t.cifrado.slice(4);
  await expect(Almacen.restaurar(new TextEncoder().encode(JSON.stringify(t)), 'clave larga')).rejects.toThrow();
  await expect(Almacen.restaurar(new Uint8Array([1]), 'x')).rejects.toThrow(/copia/);
});
it('cambia el código', async () => {
  const a = new Almacen(); await a.crear('123456', datos()); await a.cambiarCodigo('abcdef', datos());
  await expect(new Almacen().abrir('123456')).rejects.toThrow();
  expect(await new Almacen().abrir('abcdef')).toEqual(datos());
});
it('datos desaparecidos o almacenamiento negado no parecen un libro nuevo', async () => {
  const a = new Almacen(); await a.crear('123456', datos());
  vi.stubGlobal('indexedDB', new IDBFactory());
  expect(await new Almacen().estado()).toBe('perdido');
  vi.stubGlobal('indexedDB', undefined);
  expect(await new Almacen().estado()).toBe('sin-almacen');
});
