// Recorrido completo de la app publicada (dist/) con datos inventados
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
const { chromium } = createRequire('/')('playwright');
const tipos = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const srv = createServer((q, s) => {
  const r = 'dist' + (q.url.split('?')[0].replace('/libro/', '/').replace(/\/$/, '/index.html'));
  if (!existsSync(r)) { s.statusCode = 404; return s.end(); }
  s.setHeader('content-type', tipos[r.split('.').at(-1)] ?? 'application/octet-stream'); s.end(readFileSync(r));
}).listen(0);
const url = `http://localhost:${srv.address().port}/libro/`;
const b = await chromium.launch();
const errores = [], fuera = [];
async function telefono() {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true, locale: 'es-ES' });
  await c.addInitScript(() => { navigator.canShare = undefined; const real = Date.now.bind(Date); window.__salto = 0; Date.now = () => real() + window.__salto; });
  c.on('request', (r) => { if (!r.url().startsWith(url) && !r.url().startsWith('blob:')) fuera.push(r.url()); });
  const p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errores.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  p.dialogos = []; p.on('dialog', (d) => { p.dialogos.push(d.message()); d.accept(); });
  await p.goto(url);
  return p;
}
const foto = async (p, n) => {
  if (process.env.FOTO) await p.screenshot({ path: `${process.env.FOTO}/app-${n}.png`, fullPage: true });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${n}: no se sale de la pantalla`);
};
const boton = (p, n) => p.getByRole('button', n === 'Traer' ? { name: /^Traer/ } : { name: n, exact: true });
async function estrenar(p) {
  await p.getByLabel('Código (mínimo 6 caracteres)').fill('123456');
  await p.getByLabel('Repite el código').fill('123456');
  await boton(p, 'Empezar').click();
  await p.getByText('Tu libro está vacío').waitFor();
}
async function descargar(p, nombre) { const [d] = await Promise.all([p.waitForEvent('download'), boton(p, nombre).click()]); return readFileSync(await d.path()); }

const dron = { id: 'd1'.repeat(16), nombre: 'Aguilucho', modelo: 'Mavic3T' };
const v = (n, carpeta, salida, segundos) => ({ id: String(n).padStart(32, '0'), carpeta, salida, segundos, dron });
const lote = (vuelos, fallos = []) => JSON.stringify({ formato: 'libro-vuelo', version: 1, vuelos, fallos });
const copiar = (p, t) => p.evaluate((x) => navigator.clipboard.writeText(x), t);

/** Sale de la app y vuelve pasado un rato */
const salir = (p, ms) => p.evaluate(async (x) => {
  const poner = (h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); };
  poner(true); await new Promise((r) => setTimeout(r, 200)); window.__salto += x; poner(false);
}, ms);
const p = await telefono();
await foto(p, '1-inicio');
await estrenar(p); await foto(p, '2-vacio');

// Ajustes
await boton(p, 'Ajustes').click();
await p.getByText('Mis datos y números de operador').click();
await p.getByLabel('Nombre y apellidos').fill('Piloto de Prueba');
await p.getByLabel('Licencia de piloto').fill('LIC-1');
await p.getByLabel('Mi número de operador').fill('OP-PERSONAL');
await p.getByLabel('Nombre del Servicio').fill('Agentes');
await p.getByLabel('Número de operador del Servicio').fill('OP-SERVICIO');
await foto(p, '3-ajustes');
await boton(p, 'Guardar datos').click(); await p.getByText('Guardado', { exact: true }).waitFor();
await p.getByText('Botón de AirData', { exact: true }).click();
await boton(p, 'Copiar el botón').click(); await boton(p, 'Copiado').waitFor();
assert.ok((await p.evaluate(() => navigator.clipboard.readText())).startsWith('javascript:'));

// Pegar vuelos: dos salidas, una del Servicio y con un vuelo de segundos
await boton(p, 'Libro').click();
await copiar(p, 'cualquier cosa'); await boton(p, 'Pegar vuelos').click();
await p.getByRole('alert').waitFor(); await boton(p, 'Volver').click();
await copiar(p, lote([v(1, '20300115 - Laguna Inventada*', '2030-01-15T09:38', 900), v(2, '20300115 - Laguna Inventada*', '2030-01-15T10:20', 1200), v(3, '20300115 - Laguna Inventada*', '2030-01-15T10:59', 4), v(4, '20300118 - Cerro Falso', '2030-01-18T17:05', 1500)]));
await boton(p, 'Pegar vuelos').click();
await p.getByText('0 de 2 están listas').waitFor(); await foto(p, '13-traer');
const abrirRevision = (q, n = 0) => q.locator('.nuevas').getByRole('button', { name: 'Revisar', exact: true }).nth(n).click();
await abrirRevision(p); await p.getByRole('heading', { name: 'Revisar salida' }).waitFor();
assert.equal(await p.evaluate(() => navigator.clipboard.readText()), '', 'vacía el portapapeles');
assert.equal(await p.getByLabel('Aterrizajes').inputValue(), '3', 'los vuelos de segundos cuentan');
assert.equal(await p.getByLabel('Lugar').inputValue(), 'Laguna Inventada');
assert.ok(await p.getByLabel('Agentes *').isChecked());
await boton(p, 'Guardar en el libro').click(); await p.getByRole('alert').waitFor(); // falta el dron
await p.getByLabel('Dron (categoría, marca, modelo)').fill('Multirrotor, Marca, Modelo');
await p.getByLabel('Registro o número de serie').fill('SERIE-1');
await foto(p, '4-revisar');
await p.reload(); // cerrar a medias no pierde lo pendiente
await p.getByLabel('Código de acceso').fill('000000'); await boton(p, 'Abrir').click(); await p.getByText('Código incorrecto').waitFor();
await p.getByLabel('Código de acceso').fill('123456'); await boton(p, 'Abrir').click();
await abrirRevision(p);
await p.getByLabel('Dron (categoría, marca, modelo)').fill('Multirrotor, Marca, Modelo');
await p.getByLabel('Registro o número de serie').fill('SERIE-1');
await p.getByLabel('Actividad y condiciones').selectOption({ label: 'Categoría Específica - STS-01' });
await boton(p, 'Guardar en el libro').click();
await p.getByText(/^. de 1 est/).waitFor(); await abrirRevision(p);
assert.equal(await p.getByLabel('Registro o número de serie').inputValue(), 'SERIE-1', 'recuerda el dron');
await p.getByLabel('Actividad y condiciones').selectOption('otro'); await boton(p, 'Guardar en el libro').click(); await p.getByText('la actividad de «Otro»').waitFor();
await p.getByLabel('Escribe la actividad').fill('Otra prueba');
await boton(p, 'Guardar en el libro').click();
await p.getByText('en 2 salidas').waitFor(); await foto(p, '5-libro');

// Repetir el mismo lote no duplica
await copiar(p, lote([v(1, '20300115 - Laguna Inventada*', '2030-01-15T09:38', 900), v(4, '20300118 - Cerro Falso', '2030-01-18T17:05', 1500)]));
await boton(p, 'Pegar vuelos').click(); await p.getByText('No hay vuelos nuevos').waitFor();
await p.getByText('en 2 salidas').waitFor();
await p.locator('.opciones label', { hasText: 'Agentes' }).click(); await p.getByText('en 1 salida').waitFor();
await p.locator('.opciones label', { hasText: 'Todo' }).click();

// Un vuelo tardío pendiente no pisa lo que se corrija después en el libro
await copiar(p, lote([v(5, '20300118 - Cerro Falso', '2030-01-18T18:00', 600)], ['16/01/2030 10:00: AirData no responde']));
await boton(p, 'Pegar vuelos').click(); await p.getByText('de una salida ya guardada').waitFor(); await abrirRevision(p);
await boton(p, 'Dejarlo para luego').click(); await boton(p, 'Libro').click(); await p.getByText('AirData no responde').waitFor();
await boton(p, 'Entendido').click(); await p.getByText('AirData no responde').waitFor({ state: 'detached' });
assert.deepEqual(await p.locator('.renglon').evaluateAll((r) => r.map((x) => x.querySelectorAll('.barra i').length)), [1, 3], 'la barra enseña cada vuelo de la salida');
await p.locator('.renglon').first().click(); await foto(p, '14-abierta'); await boton(p, 'Corregir esta salida').click(); await p.getByLabel('Lugar').fill('Cerro Corregido'); await boton(p, 'Guardar cambios').click();
await boton(p, 'Excel').click(); await p.getByText('Hay 1 salida por revisar').waitFor(); await boton(p, 'Libro').click();
await boton(p, 'Revisar').click(); await abrirRevision(p); assert.equal(await p.getByLabel('Lugar').inputValue(), 'Cerro Corregido');
// Lo escrito sin guardar sobrevive al bloqueo
await p.getByLabel('Observaciones', { exact: true }).fill('A medias'); await salir(p, 5000); assert.ok(await boton(p, 'Guardar en el libro').isVisible(), 'una salida corta no bloquea');
await salir(p, 61000); await p.getByLabel('Código de acceso').fill('123456'); await boton(p, 'Abrir').click();
await p.getByText('Tienes cambios sin guardar').waitFor(); await abrirRevision(p); await p.getByText('He recuperado').waitFor(); assert.equal(await p.getByLabel('Observaciones', { exact: true }).inputValue(), 'A medias');
await boton(p, 'Guardar en el libro').click(); await p.getByText('en 2 salidas, 5 aterrizajes').waitFor(); assert.match(await p.locator('main').innerText(), /Cerro Corregido/);

// Un vuelo que ya estaba en el Excel cargado se enlaza en vez de duplicarse
const p4 = await telefono(); await estrenar(p4);
await boton(p4, 'Traer').click(); await boton(p4, 'Añadir a mano').click(); await p4.locator('.opciones label', { hasText: 'Personal' }).click();
for (const [k, x] of [['Lugar', 'Orilla'], ['Fecha', '2030-03-02'], ['Salida', '10:00'], ['Llegada', '10:20'], ['Minutos', '18'], ['Aterrizajes', '1'], ['Dron (categoría, marca, modelo)', 'Multirrotor, DJI, Mini 5 Pro'], ['Registro o número de serie', 'S5']]) await p4.getByLabel(k, { exact: true }).fill(x);
await boton(p4, 'Guardar en el libro').click(); await p4.getByText('en 1 salida').waitFor();
await copiar(p4, lote([{ ...v(8, '20300302 - Orilla', '2030-03-02T10:01', 1000), dron: { id: 'z', nombre: 'APODO', modelo: '' } }, { ...v(9, '20300309 - Monte', '2030-03-09T10:01', 1000), dron: { id: 'y', nombre: 'OTRO', modelo: '' } }, { ...v(19, '20300320 - Vado', '2030-03-20T10:01', 1000), dron: { id: 'z', nombre: 'APODO', modelo: '' } }]));
await boton(p4, 'Pegar vuelos').click(); await p4.getByText('Ya está en tu libro. Se enlaza').waitFor(); await foto(p4, '15-lista');
await p4.getByText('«APODO». ¿Es tu DJI Mini 5 Pro?').waitFor(); await boton(p4, 'Sí, es ese').click(); await p4.getByText('Falta la actividad').waitFor();
await abrirRevision(p4, 2); assert.equal(await p4.getByLabel('Lugar').inputValue(), 'Vado', 'se abre la salida tocada, no la primera'); await boton(p4, 'No anotar').click(); await p4.getByText('de 2 está').waitFor(); await abrirRevision(p4); await p4.getByText('ya está en tu libro').waitFor(); await foto(p4, '10-misma');
await boton(p4, 'Es la misma, dejar el libro como está').click(); await p4.getByText('AirData llama a este dron «OTRO»').waitFor(); await abrirRevision(p4); await foto(p4, '11-apodo');
await p4.getByLabel('Qué dron es').selectOption({ index: 1 }); assert.equal(await p4.getByLabel('Registro o número de serie').inputValue(), 'S5');
await boton(p4, 'Guardar en el libro').click(); await p4.getByText('en 2 salidas').waitFor();
// Guardar de una vez las que están claras
await boton(p4, 'Ajustes').click(); await p4.getByText('Textos habituales').click(); await p4.getByLabel('Actividad y condiciones').selectOption('A3'); await boton(p4, 'Guardar textos').click(); await p4.getByText('Guardado', { exact: true }).waitFor(); await boton(p4, 'Libro').click();
const w = (n, c, s) => ({ ...v(n, c, s, 700), dron: { id: 'y', nombre: 'OTRO', modelo: '' } });
await copiar(p4, lote([w(20, '20300401 - Uno', '2030-04-01T10:00'), w(21, '20300402 - Dos*', '2030-04-02T10:00'), w(22, '20300403 - Tres', '2030-04-03T10:00'), w(23, null, '2030-04-04T10:00')]));
await boton(p4, 'Pegar vuelos').click(); await boton(p4, 'Guardar 3 salidas').click({ trial: true }); await foto(p4, '12-claras');
await p4.getByLabel(/^Guardar Tres/).uncheck(); await boton(p4, 'Guardar 2 salidas').click(); await p4.getByText('1 de 2 está lista').waitFor();
assert.ok(!(await p4.getByLabel(/^Guardar Tres/).isChecked()), 'recuerda la que se dejó fuera');
// Un apodo nuevo se resuelve en la propia lista
await copiar(p4, lote([{ ...w(24, '20300405 - Cinco', '2030-04-05T10:00'), dron: { id: 'q', nombre: 'NUEVO', modelo: '' } }])); await boton(p4, 'Pegar vuelos').click();
await p4.getByLabel('Qué dron es «NUEVO»').selectOption({ index: 1 }); await p4.getByText('2 de 3 están listas').waitFor();
await boton(p4, 'Guardar 1 salida').click(); await p4.getByText('1 de 2 está lista').waitFor();
await boton(p4, 'Libro').click(); await p4.getByText('en 5 salidas').waitFor();
// Filtros del libro: año, mes, dron, operador y búsqueda se combinan con el total
await boton(p4, '2030').click(); await p4.getByText('en 5 salidas de 2030').waitFor(); await foto(p4, '16-ano');
await p4.getByRole('button', { name: /^abril, / }).click(); await p4.getByText('en 3 salidas de abril de 2030').waitFor(); assert.equal(await p4.locator('.renglon').count(), 3);
await p4.locator('.cielo label', { hasText: 'Servicio' }).click(); await p4.getByText('en 1 salida de abril').waitFor();
await p4.getByLabel('Buscar lugar, dron o nota').fill('no existe'); await p4.getByText('No hay salidas con estos filtros').waitFor(); await foto(p4, '17-nada');
await boton(p4, 'Quitar los filtros').click(); await p4.getByText(/^en 5 salidas, /).waitFor();
await p4.getByLabel('Buscar lugar, dron o nota').pressSequentially('orIlla'); await p4.getByText(/^en 1 salida, /).waitFor(); assert.equal(await p4.getByLabel('Buscar lugar, dron o nota').inputValue(), 'orIlla');
await p4.context().close();

// Horas por dron y por categoría
assert.match(await p.locator('.renglon').first().innerText(), /Marca Modelo/i, 'cada salida enseña su dron');
await boton(p, 'Horas').click(); await foto(p, '9-horas');
assert.match(await p.locator('main').innerText(), /Marca Modelo\s+1 h 10 min/i);
await boton(p, 'Por categoría').click(); await foto(p, '18-categorias');
{ const t = await p.locator('main').innerText(); assert.match(t, /STS-01\s+35 min 4 s/); assert.match(t, /Sin horas:.*SORA/); assert.match(t, /Otro\s+35 min/); }
await boton(p, 'Por año').click(); await p.locator('.medida').first().click(); await p.getByText('en 2 salidas de 2030').waitFor();

// Excel
await boton(p, 'Excel').click(); await foto(p, '6-excel');
await boton(p, 'Preparar Excel').click();
const xlsx = await descargar(p, 'Compartir Excel');
const textos = strFromU8(unzipSync(new Uint8Array(xlsx))['xl/sharedStrings.xml']);
for (const t of ['Laguna Inventada', 'Cerro Corregido', 'OP-PERSONAL', 'OP-SERVICIO', 'SERIE-1']) assert.ok(textos.includes(t), t);

// Copia
await boton(p, 'Ajustes').click(); await p.getByText('Copia de seguridad', { exact: true }).click();
await p.getByLabel('Contraseña de la copia (mínimo 8 caracteres)').fill('clave larga'); await p.getByLabel('Repite la contraseña').fill('clave larga');
await boton(p, 'Preparar copia').click();
const copia = await descargar(p, 'Guardar copia'); assert.ok(!copia.toString().includes('Laguna'));
await boton(p, 'Ya la tengo guardada').click(); await p.getByText(/^Última copia/).waitFor();
await boton(p, 'Bloquear ahora').click(); await p.getByLabel('Código de acceso').waitFor();
assert.ok(!(await p.content()).includes('Laguna'), 'al bloquear no queda nada en pantalla');

// Sin conexión
await p.waitForFunction(() => navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(() => true));
await p.context().setOffline(true); await p.reload(); await p.getByLabel('Código de acceso').waitFor(); await p.context().setOffline(false);

// Otro teléfono: cargar el Excel, y otro más: restaurar la copia
const p2 = await telefono(); await estrenar(p2);
await boton(p2, 'Cargar mi Excel').click();
{ const [f] = await Promise.all([p2.waitForEvent('filechooser'), boton(p2, 'Elegir archivo Excel').click()]); await f.setFiles({ name: 'libro.xlsx', mimeType: 'application/octet-stream', buffer: xlsx }); }
await p2.getByText('¿Cuáles fueron del Servicio?').waitFor(); await foto(p2, '7-operadores');
assert.equal(await p2.locator('input[type=checkbox]:checked').count(), 1);
await boton(p2, 'Guardar operadores').click(); await p2.getByText('en 2 salidas').waitFor();
await p2.locator('.renglon').first().click(); await boton(p2, 'Corregir esta salida').click(); await foto(p2, '8-editar');
await boton(p2, 'Borrar del libro').click(); await p2.getByText('en 1 salida').waitFor();

const p3 = await telefono();
{ const [f] = await Promise.all([p3.waitForEvent('filechooser'), boton(p3, 'Ya tengo una copia de seguridad').click()]); await f.setFiles({ name: 'copia.json', mimeType: 'application/json', buffer: copia }); }
await p3.getByLabel('Contraseña de la copia').fill('clave larga'); await boton(p3, 'Abrir la copia').click();
await p3.getByLabel('Código (mínimo 6 caracteres)').fill('abcdef'); await p3.getByLabel('Repite el código').fill('abcdef');
await boton(p3, 'Restaurar').click(); await p3.getByText('en 2 salidas').waitFor();
// Restaurar encima de un libro existente pide confirmación
await boton(p2, 'Ajustes').click(); await boton(p2, 'Bloquear ahora').click(); await p2.getByText('He olvidado el código').click(); p2.dialogos.length = 0;
{ const [f] = await Promise.all([p2.waitForEvent('filechooser'), boton(p2, 'Restaurar una copia').click()]); await f.setFiles({ name: 'copia.json', mimeType: 'application/json', buffer: copia }); }
await p2.getByLabel('Contraseña de la copia').fill('clave larga'); await boton(p2, 'Abrir la copia').click(); await p2.getByLabel('Repite el código').waitFor();
assert.match(p2.dialogos.join(), /2 salidas.*Sustituirá por completo/);

assert.deepEqual(errores.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e)), []); assert.deepEqual(fuera, [], 'no se conecta a ningún otro sitio');
await b.close(); srv.close(); console.log('OK');
