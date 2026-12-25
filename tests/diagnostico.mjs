import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire('/')('playwright');
// Todo inventado; la estructura imita la que mostró el primer diagnóstico.
const ficha = `<div class="mapV2-stats-panel mapV2-stats-left"><p class="infoborder"><nobr><font class="infoboxlabel">Tiempo en aire</font></nobr><nobr><font class="infoboxvalue">07m 31s</font></nobr></p><p>Aguilucho</p><p><b>Mavic3T/Android<br>DJI Pilot</b></p></div>`;
const html = `<!doctype html><meta charset=utf-8><body>
<table id="item_list_dt"><tr class="init_tr"><td>a1b2c3d4e5f6a7b8</td><td class="i_grp_open" onclick="ver('a1b2c3d4e5f6a7b8')">Jan 15th, 2030 10:59AM</td><td>20300115 - Laguna Secreta*</td></tr></table>
<div id="panel">${ficha}</div><a href="/flight/last?page=2">2</a>
<script>function ver(id){var x=new XMLHttpRequest();x.open('POST','/ajax?a=flight_view&h='+id);x.setRequestHeader('content-type','application/x-www-form-urlencoded');x.onload=function(){document.querySelector('#panel').innerHTML=x.responseText;fetch('/datos?correo=pepe@ejemplo.es')};x.send('flight='+id+'&tab=resumen&lugar=Laguna')}</script></body>`;
const srv = createServer((q, s) => {
  s.setHeader('content-type', 'text/html; charset=utf-8');
  s.end(q.url.startsWith('/ajax') ? ficha : q.url.startsWith('/datos') ? '{"duration":"451","drone":{"serial":"1581ZZZSECRETO","name":"Aguilucho"},"pepe@ejemplo.es":1}' : html);
}).listen(0);
const base = `http://localhost:${srv.address().port}`;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
const errores = []; p.on('pageerror', (e) => errores.push(e.message));
await p.addInitScript(() => { window.__PRUEBA__ = true; });
await p.goto(base + '/flight/a1b2c3d4e5f6a7b8c9d0');
const pedidos = [];
p.on('request', (r) => pedidos.push(r.method() + ' ' + new URL(r.url()).pathname));
const url = readFileSync('dist/diagnostico.txt', 'utf8');
assert.ok(!/\s/.test(url));
await p.evaluate((u) => { location.href = u; }, url);
await p.locator('#lv-barra').waitFor();
assert.deepEqual(pedidos, [], 'no pide nada por su cuenta al empezar');
await p.getByText('Jan 15th').click();
await p.waitForTimeout(400);
await p.locator('#lv-barra').click();
const area = p.locator('#lv-diag textarea');
await area.waitFor();
const t = await area.inputValue();
if (process.env.VER) console.log(t);
for (const s of ['Laguna', 'Secreta', 'Aguilucho', 'SECRETO', 'pepe', 'ejemplo', '2030', '10:59', '31s', 'a1b2c3', '451', '1581', 'resumen='])
  assert.ok(!t.includes(s), 'se filtra: ' + s);
for (const s of ['xmlhttprequest /ajax?a=flight_view&h=*16', '>> POST /ajax?a=flight_view&h=*16 [flight=*16&tab=resumen&lugar=*6] 200', '-- duracion: 1', '>> GET /datos', 'duration:"999"', 'CLAVE:', '== TABLA PAGINA: 1 filas', '== TABLA DESCARGA: 1 filas', '== FICHA', 'page=*1'])
  assert.ok(t.includes(s), 'falta: ' + s);
assert.deepEqual(pedidos, ['POST /ajax', 'GET /datos', 'GET /flight/a1b2c3d4e5f6a7b8c9d0'], 'solo añade la relectura de la página abierta');
assert.equal(await p.evaluate(() => /native/.test(String(window.fetch)) && /native/.test(String(XMLHttpRequest.prototype.send))), true, 'deja la página como estaba');
await p.getByRole('button', { name: 'Cerrar' }).click();
const p2 = await b.newPage(); let aviso = '';
p2.on('dialog', (d) => { aviso = d.message(); d.accept(); });
await p2.goto(base); await p2.evaluate((u) => { location.href = u; }, url); await p2.waitForTimeout(300);
assert.match(aviso, /airdata/);
assert.deepEqual(errores, []);
await b.close(); srv.close(); console.log('OK');
