// Imita la estructura que mostraron los diagnósticos. Todos los datos son inventados.
export const ficha = ({ hora, dur, dron, dronId, modelo }) => `<table><tr><td><div class="mapV2-stats-panel mapV2-stats-left"><br><br>
<p class="infoborder"><nobr><font class="infoboxlabel">ene 15, 2030</font></nobr><br><font class="infoboxlabel"><nobr>${hora} <font title="Time zone">(+01:00)</font></nobr></font></p>
<p class="infoborder"><nobr><font class="infoboxlabel">Nombre del dron</font></nobr><br><font class="infoboxvalue"><nobr><a href="/main?drone=${dronId}"></a></nobr><a href="/main?drone=${dronId}"><nobr>${dron}</nobr></a></font></p>
<p class="infoborder"><nobr><font class="infoboxlabel">Tiempo en aire</font></nobr><br><nobr><font class="infoboxvalue">${dur}</font></nobr></p>
<p class="infoborder"><nobr><font class="infoboxlabel">Batería al despegue</font></nobr><br><font class="infoboxvalue">96%</font></p>
<p class="infoborder"><font class="infoboxvalue"><nobr>${modelo}</nobr></font><br><font class="infoboxvalue"><nobr><font title="DJI Pilot">DJI Pilot</font></nobr></font></p></div></td></tr></table>`;
const id = (n) => String(n).padStart(32, 'a1b2c3d4');
const D1 = 'd1'.repeat(16), D2 = 'd2'.repeat(16);
export const vuelos = [
  { id: id(1), t: 'Jan 15th, 2030 10:59AM', g: '700001', e: 1894701540, dur: '00m 04s', dron: 'Aguilucho', dronId: D1, modelo: 'Mavic3T/Android' },
  { id: id(2), t: 'Jan 15th, 2030 10:39AM', g: '700001', e: 1894700340, dur: '05m 00s', dron: 'Aguilucho', dronId: D1, modelo: 'Mavic3T/Android' },
  { id: id(3), t: 'Jan 15th, 2030 09:38AM', g: '700001', e: 1894696680, dur: '15m 00s', dron: 'Aguilucho', dronId: D1, modelo: 'Mavic3T/Android' },
  { id: id(4), t: 'Jan 15th, 2030 09:18AM', g: '700001', e: 1894695480, dur: '10m 00s', dron: 'Aguilucho', dronId: D1, modelo: 'Mavic3T/Android' },
  { id: id(5), t: 'Jan 10th, 2030 07:47PM', g: '', e: 1894301220, dur: '12m 30s', dron: 'Vencejo', dronId: D2, modelo: 'Mini5Pro/iOS' },
  { id: id(6), t: 'Vuelo de la charca', g: '700002', e: 1893661500, dur: '20m 15s', dron: 'Vencejo', dronId: D2, modelo: 'Mini5Pro/iOS' }, // 03/01/2030 10:05
];
const grupos = [['700001', '20300115 - Laguna Inventada*'], ['700002', '20300103 - Charca de Prueba']];
const celdas = (v) => ['<input type="checkbox">', '', v?.t ?? 'RESUMEN', 'Piloto Inventado', v?.dron ?? '', 'p@ejemplo.invalid', '', v?.id ?? '', String(v?.e ?? 1894701540), 'a_bcd', '3', v?.g ?? '', '', ''];
export const pagina = (conTabla = true) => `<!doctype html><meta charset=utf-8><meta name=viewport content="width=980"><body>
<select id="existing_flight_group">${grupos.map(([v, n]) => `<option value="${v}" data-title="${n}">${n}</option>`).join('')}</select>
<table id="item_list_dt"><tbody>${[null, ...vuelos.slice(0, 3)].map((v) => `<tr class="init_tr">${celdas(v).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>
<script>${conTabla ? `window.jQuery=()=>({DataTable:()=>({rows:()=>({data:()=>({toArray:()=>${JSON.stringify([null, ...vuelos].map(celdas))}})})})});jQuery.fn={dataTable:{isDataTable:()=>true}};` : ''}
fetch('/flight_main?flight=last&cur_page=1&page_id=xyz')</script></body>`;
export const responder = (url) => {
  const u = new URL(url, 'http://x');
  const v = vuelos.find((x) => x.id === u.searchParams.get('flight'));
  const hora = v && { [id(6)]: '10:05AM' }[v.id] || v?.t.split(' ').at(-1);
  return v ? ficha({ ...v, hora }) : ficha({ ...vuelos[0], hora: '10:59AM' });
};
