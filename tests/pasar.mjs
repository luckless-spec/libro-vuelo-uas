import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { pagina, responder, vuelos } from './fixtures/airdata.mjs';
const { chromium } = createRequire('/')('playwright');
const boton = readFileSync('src/boton.txt', 'utf8');
assert.ok(!/\s/.test(boton));
let modo = 'normal';
const srv = createServer((q, s) => {
  s.setHeader('content-type', 'text/html; charset=utf-8');
  if (q.url.startsWith('/flight_main')) {
    if (modo === 'archivo' && [4, 5].some((i) => q.url.includes(vuelos[i].id))) return s.end(responder(q.url).replace(/\d+m \d+s/, ''));
    if (modo === 'fallo' && q.url.includes(vuelos[2].id)) { s.statusCode = 500; return s.end('x'); }
    if (modo === 'otro' && !q.url.includes('flight=last')) return s.end(responder('/flight_main?flight=' + vuelos[5].id));
    return s.end(responder(q.url));
  }
  s.end(modo === 'rara' ? '<!doctype html><body>Otra cosa' : pagina(modo !== 'sintabla'));
}).listen(0);
const base = `http://localhost:${srv.address().port}`;
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] });
await c.addInitScript(() => { window.__PRUEBA__ = true; });
const pulsar = (p) => p.evaluate((u) => { location.href = u; }, boton);
async function correr(m, desde, pegado) {
  modo = m;
  const p = await c.newPage(); const pedidos = []; const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(base + '/flight/last'); await p.waitForTimeout(200);
  p.on('request', (r) => pedidos.push(r));
  await pulsar(p);
  await p.locator('#lv-pasar').waitFor();
  const pregunta = p.getByText('¿Los pegaste en la app?');
  await p.locator('#lv-pasar button').first().waitFor();
  const preguntado = await pregunta.count() > 0;
  if (preguntado) await p.getByRole('button', { name: pegado ? /^Sí/ : /^No, o/ }).click();
  const propuesta = await p.locator('#lv-pasar input').count() ? await p.locator('#lv-pasar input').inputValue() : null;
  if (desde) {
    await p.locator('#lv-pasar input').fill(desde);
    await p.getByRole('button', { name: 'Leer vuelos' }).click();
    await p.locator('#lv-pasar [data-fin]').waitFor({ timeout: 30000 });
  }
  const texto = await p.locator('#lv-pasar').innerText();
  let lote = null;
  if (await p.getByRole('button', { name: /^Copiar/ }).count()) {
    await p.getByRole('button', { name: /^Copiar/ }).click();
    await p.getByText('Copiado').waitFor();
    lote = JSON.parse(await p.evaluate(() => navigator.clipboard.readText()));
  }
  if (process.env.FOTO) await p.screenshot({ path: `${process.env.FOTO}/boton-${m}.png` });
  assert.deepEqual(errores, []);
  assert.ok(pedidos.every((r) => r.method() === 'GET' && r.url().startsWith(base)), 'solo GET al mismo sitio');
  return { p, texto, lote, pedidos, preguntado, propuesta };
}
{ // todo bien
  const { lote, pedidos, texto } = await correr('normal', '2030-01-01');
  assert.equal(lote.vuelos.length, 6); assert.deepEqual(lote.fallos, []);
  assert.equal(pedidos.length, 6);
  assert.ok(pedidos[0].url().includes('page_id=xyz'), 'reutiliza los parámetros de la página');
  assert.match(texto, /6 vuelos/);
  const v = Object.fromEntries(lote.vuelos.map((x) => [x.id, x]));
  assert.deepEqual(v[vuelos[0].id], { id: vuelos[0].id, carpeta: '20300115 - Laguna Inventada*', salida: '2030-01-15T10:59', segundos: 4, dron: { id: 'd1'.repeat(16), nombre: 'Aguilucho', modelo: 'Mavic3T' } });
  assert.equal(v[vuelos[4].id].carpeta, null);
  assert.equal(v[vuelos[5].id].salida, '2030-01-03T10:05', 'título cambiado a mano: usa la hora real');
  assert.ok(!JSON.stringify(lote).includes('Piloto') && !JSON.stringify(lote).includes('@'), 'no copia piloto ni correo');
}
{ const { lote } = await correr('normal', '2030-01-10'); assert.equal(lote.vuelos.length, 5); }
{ const { lote, texto } = await correr('fallo', '2030-01-10');
  assert.equal(lote.vuelos.length, 4); assert.equal(lote.fallos.length, 1); assert.match(lote.fallos[0], /15\/01\/2030 09:38/); assert.match(texto, /15\/01\/2030 09:38/); }
{ const { lote, texto } = await correr('otro', '2030-01-10'); // la ficha es siempre de otro vuelo
  assert.equal(lote, null); assert.match(texto, /No he podido leer/); }
{ const { lote, texto } = await correr('sintabla', '2030-01-01'); // solo la primera tanda
  assert.equal(lote.vuelos.length, 3); assert.match(texto, /solo llega hasta/); }
{ const { lote, texto } = await correr('normal', '2031-01-01'); assert.equal(lote, null); assert.match(texto, /No hay vuelos/); }
{ const { texto, lote } = await correr('rara'); assert.match(texto, /No reconozco esta página/); assert.equal(lote, null); }
// Memoria de la fecha: no avanza si no se confirma que se pegó, ni con lecturas a medias
const limpia = async () => { const p = await c.newPage(); await p.goto(base + '/x'); await p.evaluate(() => localStorage.clear()); await p.close(); };
await limpia();
{ const r = await correr('normal', '2030-01-01'); assert.equal(r.preguntado, false); assert.equal(r.propuesta, '2030-01-03', 'la primera vez propone desde el más antiguo'); }
{ const r = await correr('normal', '2030-01-10'); assert.ok(r.preguntado); assert.equal(r.propuesta, '2030-01-01', 'sin confirmar no avanza'); }
{ const r = await correr('normal', '2030-01-01', true); assert.equal(r.propuesta, '2030-01-01', 'un rango corto no hace avanzar'); }
{ const r = await correr('sintabla', '2030-01-01', true); assert.ok(r.propuesta >= '2030-01-01'); }
await limpia();
await correr('sintabla', '2030-01-01');
{ const r = await correr('normal', undefined, true); assert.equal(r.propuesta, '2030-01-01', 'una lista incompleta no hace avanzar'); }
// Los vuelos antiguos que AirData archiva sin datos no son fallos ni impiden avanzar la fecha
await limpia();
{ const r = await correr('archivo', '2030-01-01'); assert.equal(r.lote.vuelos.length, 4); assert.equal(r.lote.fallos.length, 1); assert.match(r.lote.fallos[0], /2 vuelos antiguos, del 03\/01\/2030 al 10\/01\/2030/); assert.doesNotMatch(r.texto, /No leídos/); }
{ const r = await correr('normal', undefined, true); assert.ok(r.propuesta > '2030-01-01' || new Date() < new Date('2030-01-15'), 'avanza'); }
await b.close(); srv.close(); console.log('OK');
