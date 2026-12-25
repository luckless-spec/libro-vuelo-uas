import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire('/')('playwright');
// Todo inventado.
const html = `<!doctype html><meta charset=utf-8><body>
<div id="list"><div class="grupo" title="20300115 - Laguna Secreta*"><a href="/flight/group/abc123def456abc1" onclick="abrir('Laguna Secreta','abc123')">20300115 - Laguna Secreta*</a>
<div style="display:none"><a class="fl" href="/flight/a1b2c3d4e5f6a7b8c9d0?correo=pepe@ejemplo.es" data-serie="1581ZZZSECRETO">Jan 15th, 2030 10:59AM</a></div></div></div>
<div class="card">Tiempo en aire<br><b>07m 31s</b></div><div class="card">Nombre del dron <u>Aguilucho</u></div>
<div class="card"><b>Mavic3T/Android DJI Pilot</b></div><script>var lat=38.123456</script></body>`;
const srv = createServer((q, s) => { s.setHeader('content-type', 'text/html; charset=utf-8'); s.end(html); }).listen(0);
const base = `http://localhost:${srv.address().port}`;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
const pedidos = [];
await p.addInitScript(() => { window.__PRUEBA__ = true; });
await p.goto(base + '/flight/a1b2c3d4e5f6a7b8c9d0');
p.on('request', (r) => pedidos.push(r.method() + ' ' + r.url()));
const url = readFileSync('dist/diagnostico.txt', 'utf8');
assert.ok(!/\s/.test(url), 'sin espacios ni saltos');
await p.evaluate((u) => { location.href = u; }, url);
const area = p.locator('#lv-diag textarea');
await area.waitFor();
const t = await area.inputValue();
if (process.env.VER) console.log(t);
for (const s of ['Laguna', 'Secreta', 'Aguilucho', 'SECRETO', 'pepe', 'ejemplo', '2030', '10:59', '31s', 'a1b2c3', 'abc123', '38.12', '1581'])
  assert.ok(!t.includes(s), 'se filtra: ' + s);
for (const s of ['-- vuelo: 1', '-- carpeta: 1', '-- duracion: 1', '-- modelo: 1', 'Tiempo en aire', '99x 99x', 'class="fl"', '[oculto]', 'descarga: 200', '== DESCARGA', 'href="/flight/ID'])
  assert.ok(t.includes(s), 'falta: ' + s);
assert.deepEqual(pedidos, ['GET ' + base + '/flight/a1b2c3d4e5f6a7b8c9d0'], 'solo relee la página abierta');
await p.getByRole('button', { name: 'Cerrar' }).click();
assert.equal(await p.locator('#lv-diag').count(), 0);
// Fuera de AirData no hace nada
const p2 = await b.newPage(); let aviso = '';
p2.on('dialog', (d) => { aviso = d.message(); d.accept(); });
await p2.goto(base); await p2.evaluate((u) => { location.href = u; }, url); await p2.waitForTimeout(300);
assert.match(aviso, /airdata/); assert.equal(await p2.locator('#lv-diag').count(), 0);
await b.close(); srv.close(); console.log('OK');
