import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { resumir, type Grupo } from './horas';
import { fechaCorta, hms, ordenar } from './reglas';
import type { Ajustes, Fila, Operador } from './tipos';

type Valor = string | number;
export interface Hoja { nombre: string; celdas: Map<string, Valor> }
export interface Filtro { operador: Operador | 'todo'; desde?: string; hasta?: string }

const PRIMERA = 5;
const HUECOS = 47; // filas de datos del formato original
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const xml = (b: Uint8Array) => new DOMParser().parseFromString(strFromU8(b), 'application/xml');
const serie = (iso: string) => Date.parse(iso + 'T00:00:00Z') / 86400000 + 25569;
const aIso = (n: number) => new Date(Math.round((Math.floor(n) - 25569) * 86400000)).toISOString().slice(0, 10);
/** 'YYYY-MM-DD' si es un día que existe; si no, '' */
const diaReal = (iso: string) => { const t = Date.parse(iso + 'T00:00:00Z'); return /^\d{4}-\d\d-\d\d$/.test(iso) && !Number.isNaN(t) && new Date(t).toISOString().startsWith(iso) ? iso : ''; };
const fraccion = (h: string) => (Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))) / 1440;
const aHora = (n: number) => { const m = Math.round((n % 1) * 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

export function filtrar(filas: Fila[], f: Filtro): Fila[] {
  let dia = ''; // una fila sin fecha acompaña a la anterior
  return ordenar(filas).filter((x) => {
    dia = x.fecha || dia;
    return (f.operador === 'todo' || x.operador === f.operador) && (!f.desde || dia >= f.desde) && (!f.hasta || dia <= f.hasta);
  });
}

const FONDO_SERVICIO = 'FFF8DCE9';
const sinMarca = (lugar: string) => lugar.replace(/\s*\*\s*$/, '');
/** Copia de cada estilo con el fondo del Servicio, y un estilo de leyenda para cada operador */
function estilosServicio(z: Record<string, Uint8Array>): { servicio: (estilo: string) => string; leyenda: [number, number] } {
  const e = xml(z['xl/styles.xml']), xfs = e.getElementsByTagName('cellXfs')[0], fills = e.getElementsByTagName('fills')[0];
  const n = xfs.children.length, relleno = String(fills.children.length);
  const f = fills.children[3].cloneNode(true) as Element; // relleno liso de la plantilla
  for (const c of ['fgColor', 'bgColor']) f.getElementsByTagName(c)[0].setAttribute('rgb', FONDO_SERVICIO);
  fills.append(f); fills.setAttribute('count', String(fills.children.length));
  for (const x of [...xfs.children]) {
    const y = x.cloneNode(true) as Element;
    y.setAttribute('fillId', relleno); y.setAttribute('applyFill', '1'); xfs.append(y);
  }
  for (const fondo of ['0', relleno]) {
    const y = xfs.children[0].cloneNode(true) as Element;
    y.setAttribute('fontId', '5'); y.setAttribute('fillId', fondo); y.setAttribute('applyFill', '1'); xfs.append(y);
  }
  xfs.setAttribute('count', String(xfs.children.length));
  z['xl/styles.xml'] = strToU8(new XMLSerializer().serializeToString(e));
  return { servicio: (s) => String(Number(s) + n), leyenda: [2 * n, 2 * n + 1] };
}

export async function exportar(plantilla: Uint8Array, todas: Fila[], a: Ajustes, filtro: Filtro): Promise<Uint8Array> {
  const z = unzipSync(plantilla);
  const filas = filtrar(todas, filtro);
  const ambos = filtro.operador === 'todo', estilos = ambos ? estilosServicio(z) : null;
  let textos = strFromU8(z['xl/sharedStrings.xml']);
  let n = (textos.match(/<si>/g) ?? []).length;
  const nuevos: string[] = [];
  const indice = new Map<string, number>();
  const texto = (s: string) => {
    if (!indice.has(s)) { indice.set(s, n++); nuevos.push(`<si><t xml:space="preserve">${esc(s)}</t></si>`); }
    return indice.get(s)!;
  };
  const celda = (ref: string, estilo: string, v?: Valor | null, formula?: string) => {
    const s = `<c r="${ref}" s="${estilo}"`;
    if (formula) return `${s}><f>${formula}</f><v>${v}</v></c>`;
    if (v === undefined || v === null || v === '') return s + '/>';
    return typeof v === 'number' ? `${s}><v>${v}</v></c>` : `${s} t="s"><v>${texto(v)}</v></c>`;
  };
  /** Copia la fila modelo a otra posición y rellena sus celdas */
  const rellenar = (modelo: string, r: number, valores: Record<string, Valor | null | undefined>, formulas: Record<string, string> = {}) =>
    modelo.replace(/<row r="\d+"/, `<row r="${r}"`).replace(/<c r="([A-Z]+)\d+" s="(\d+)"([^>]*?)(?:\/>|>(.*?)<\/c>)/g, (todo, col, s, _attr, dentro) =>
      col in valores ? celda(col + r, s, valores[col], formulas[col]) : dentro ? todo.replace(/r="[A-Z]+\d+"/, `r="${col + r}"`) : celda(col + r, s));

  let h2 = strFromU8(z['xl/worksheets/sheet2.xml']);
  const modelo = new Map([...h2.matchAll(/<row r="(\d+)"[^>]*?(?:\/>|>.*?<\/row>)/gs)].map((m) => [Number(m[1]), m[0]]));
  const total = Math.max(HUECOS, filas.length), ultima = PRIMERA + total - 1, pie = ultima + 1;
  const suma = { h: 0, m: 0, s: 0, a: 0 };
  let cuerpo = '';
  for (let i = 0; i < total; i++) {
    const f = filas[i], r = PRIMERA + i;
    const t = f && f.segundos !== null ? hms(f.segundos) : null;
    if (t) { suma.h += t.h; suma.m += t.m; suma.s += t.s; }
    suma.a += f?.aterrizajes ?? 0;
    const marca = f && filtro.operador === 'todo' && f.operador ? `Operador: ${a.numeros[f.operador] || 'sin número'} (${f.operador === 'personal' ? 'Personal' : a.nombreServicio || 'Servicio'}). ` : '';
    const deServicio = f?.operador === 'servicio' && estilos;
    const base = modelo.get(i === 0 ? 5 : i === total - 1 ? 7 : 6)!;
    cuerpo += rellenar(deServicio ? base.replace(/(<c [^>]*?s=")(\d+)/g, (_t, x, s) => x + deServicio.servicio(s)) : base, r, f ? {
      A: diaReal(f.fecha) ? serie(f.fecha) : null, B: deServicio ? `${sinMarca(f.lugar)} *` : f.lugar, C: f.salida ? fraccion(f.salida) : null, D: f.llegada ? fraccion(f.llegada) : null,
      E: f.dronTexto, F: f.registro, G: t?.h, H: t?.m, I: t?.s, J: f.aterrizajes, K: f.actividad, L: t?.h, M: t?.m, N: t?.s, U: marca + f.observaciones,
    } : {});
  }
  const valores: Record<string, number> = { G: suma.h, H: suma.m, I: suma.s, J: suma.a, L: suma.h, M: suma.m, N: suma.s, O: 0, P: 0, Q: 0, R: 0, S: 0, T: 0 };
  const formulas = Object.fromEntries(Object.keys(valores).map((c) => [c, `SUM(${c}${PRIMERA}:${c}${ultima})`]));
  const final = [
    rellenar(modelo.get(8)!, pie, valores, formulas),
    rellenar(modelo.get(9)!, pie + 1, {}),
    rellenar(modelo.get(10)!, pie + 2, { G: suma.h + suma.m / 60 + suma.s / 3600 }, { G: `(H${pie}/60)+(I${pie}/3600)+G${pie}` }),
    rellenar(modelo.get(11)!, pie + 3, {}), rellenar(modelo.get(12)!, pie + 4, {}),
  ].join('');
  if (estilos) {
    const [normal, color] = estilos.leyenda.map(String);
    modelo.set(1, `<row r="1">${celda('A1', normal, `Sin marca: operador personal (${a.numeros.personal || 'sin número'})`)}</row>`);
    modelo.set(2, `<row r="2">${celda('A2', color, `* En color: ${a.nombreServicio || 'Servicio'} (${a.numeros.servicio || 'sin número'})`)}${celda('B2', color)}</row>`);
  }
  const cabecera = [1, 2, 3, 4].map((i) => modelo.get(i)).join('');
  h2 = h2.replace(/<sheetData>.*<\/sheetData>/s, () => `<sheetData>${cabecera}${cuerpo}${final}</sheetData>`).replace('U8:U12', `U${pie}:U${pie + 4}`);

  const portada: Record<string, string> = { B4: a.nombre, B7: a.numeros[filtro.operador === 'servicio' ? 'servicio' : 'personal'], B8: a.licencia, B10: a.direccion };
  const h1 = strFromU8(z['xl/worksheets/sheet1.xml']).replace(/<c r="(B4|B7|B8|B10)" s="(\d+)"\/>/g, (_t, ref, s) => celda(ref, s, portada[ref]));

  hojaResumen(z, filas, filtro, a, texto);
  z['xl/worksheets/sheet1.xml'] = strToU8(h1);
  z['xl/worksheets/sheet2.xml'] = strToU8(h2);
  textos = textos.replace('</sst>', () => nuevos.join('') + '</sst>');
  z['xl/sharedStrings.xml'] = strToU8(textos);
  return zipSync(z);
}

/** Tercera hoja: horas por modelo de dron y por categoría, de las mismas salidas que el registro */
function hojaResumen(z: Record<string, Uint8Array>, filas: Fila[], filtro: Filtro, a: Ajustes, texto: (s: string) => number): void {
  const cambiar = (ruta: string, de: string, por: string) => { z[ruta] = strToU8(strFromU8(z[ruta]).replace(de, () => por)); };
  // Estilos nuevos a partir de los tipos de letra, rellenos y bordes de la plantilla
  const estilos = strFromU8(z['xl/styles.xml']), base = Number(/<cellXfs count="(\d+)"/.exec(estilos)![1]);
  const xf = (letra: number, relleno: number, borde: number, formato: number, lado: string) => `<xf borderId="${borde}" fillId="${relleno}" fontId="${letra}" numFmtId="${formato}" xfId="0" applyAlignment="1" applyBorder="1" applyFill="1" applyFont="1" applyNumberFormat="1"><alignment horizontal="${lado}" vertical="center"/></xf>`;
  // 46 = [h]:mm:ss, 2 = 0.00
  const nuevos = [xf(7, 3, 43, 0, 'center'), xf(4, 0, 43, 0, 'left'), xf(4, 0, 43, 0, 'center'), xf(4, 0, 43, 46, 'center'), xf(4, 0, 43, 2, 'center'), xf(5, 5, 43, 0, 'left'), xf(5, 5, 43, 0, 'center'), xf(5, 5, 43, 46, 'center'), xf(5, 5, 43, 2, 'center'), xf(5, 0, 0, 0, 'left')];
  z['xl/styles.xml'] = strToU8(estilos.replace(/<cellXfs count="\d+"/, `<cellXfs count="${base + nuevos.length}"`).replace('</cellXfs>', nuevos.join('') + '</cellXfs>'));
  const [CAB, NOMBRE, NUM, TIEMPO, HORAS, T_NOMBRE, T_NUM, T_TIEMPO, T_HORAS, TITULO] = nuevos.map((_, i) => base + i);

  let r = 0, xmlFilas = '';
  const t = (c: string, s: number, v: string) => `<c r="${c}${r}" s="${s}" t="s"><v>${texto(v)}</v></c>`;
  const n = (c: string, s: number, v: number, f = '') => `<c r="${c}${r}" s="${s}">${f && `<f>${f}</f>`}<v>${v}</v></c>`;
  const poner = (...celdas: (() => string)[]) => { r++; xmlFilas += `<row r="${r}" ht="18" customHeight="1">${celdas.map((c) => c()).join('')}</row>`; };
  const quien = filtro.operador === 'todo' ? 'todos los operadores' : filtro.operador === 'personal' ? `operador ${a.numeros.personal || 'personal'}` : `operador ${a.numeros.servicio || a.nombreServicio}`;
  const cuando = [filtro.desde && `desde el ${fechaCorta(filtro.desde)}`, filtro.hasta && `hasta el ${fechaCorta(filtro.hasta)}`].filter(Boolean).join(' ');
  const { drones, categorias, total } = resumir(filas);
  poner(() => t('A', TITULO, `RESUMEN DE HORAS DE VUELO: ${quien}${cuando && ', ' + cuando}`));
  const tabla = (titulo: string, grupos: Grupo[]) => {
    r++;
    poner(...['A', 'B', 'C', 'D', 'E'].map((c, i) => () => t(c, CAB, [titulo, 'SALIDAS', 'ATERRIZAJES', 'TIEMPO (h:mm:ss)', 'HORAS'][i])));
    const ini = r + 1;
    for (const g of grupos) poner(() => t('A', NOMBRE, g.nombre), () => n('B', NUM, g.salidas), () => n('C', NUM, g.aterrizajes), () => n('D', TIEMPO, g.segundos / 86400), () => n('E', HORAS, g.segundos / 3600));
    const suma = (c: string) => (grupos.length ? `SUM(${c}${ini}:${c}${ini + grupos.length - 1})` : '');
    poner(() => t('A', T_NOMBRE, 'TOTAL'), () => n('B', T_NUM, total.salidas, suma('B')), () => n('C', T_NUM, total.aterrizajes, suma('C')), () => n('D', T_TIEMPO, total.segundos / 86400, suma('D')), () => n('E', T_HORAS, total.segundos / 3600, suma('E')));
  };
  if (filtro.operador === 'todo') tabla('OPERADOR', (['personal', 'servicio'] as const).map((id) => ({
    id, nombre: id === 'personal' ? `Personal (${a.numeros.personal || 'sin número'})` : `${a.nombreServicio || 'Servicio'} (${a.numeros.servicio || 'sin número'}) *`, ...resumir(filas.filter((f) => f.operador === id)).total,
  })));
  tabla('MODELO DE DRON', drones);
  tabla('CATEGORÍA', categorias);
  z['xl/worksheets/sheet3.xml'] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetFormatPr defaultRowHeight="15"/><cols><col min="1" max="1" width="58" customWidth="1"/><col min="2" max="3" width="15" customWidth="1"/><col min="4" max="4" width="20" customWidth="1"/><col min="5" max="5" width="12" customWidth="1"/></cols><sheetData>${xmlFilas}</sheetData><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`);
  cambiar('xl/workbook.xml', '</sheets>', '<sheet state="visible" name="Resumen de horas" sheetId="3" r:id="rId6"/></sheets>');
  cambiar('xl/_rels/workbook.xml.rels', '</Relationships>', '<Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/></Relationships>');
  cambiar('[Content_Types].xml', '</Types>', '<Override ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml" PartName="/xl/worksheets/sheet3.xml"/></Types>');
}

/** Valores de cada hoja de un .xlsx, sin fórmulas ni formatos */
export function leerCeldas(b: Uint8Array): Hoja[] {
  const z = unzipSync(b);
  const texto = (e: Element) => [...e.getElementsByTagName('t')].filter((t) => t.parentElement?.tagName !== 'rPh').map((t) => t.textContent).join('');
  const comunes = z['xl/sharedStrings.xml'] ? [...xml(z['xl/sharedStrings.xml']).getElementsByTagName('si')].map(texto) : [];
  const rutas = new Map([...xml(z['xl/_rels/workbook.xml.rels']).getElementsByTagName('Relationship')].map((r) => [r.getAttribute('Id'), r.getAttribute('Target')!]));
  return [...xml(z['xl/workbook.xml']).getElementsByTagName('sheet')].map((s) => {
    const ruta = rutas.get(s.getAttribute('r:id'))!;
    const celdas = new Map<string, Valor>();
    for (const c of xml(z[ruta.startsWith('/') ? ruta.slice(1) : 'xl/' + ruta]).getElementsByTagName('c')) {
      const tipo = c.getAttribute('t'), v = c.getElementsByTagName('v')[0]?.textContent;
      const x = tipo === 'inlineStr' ? texto(c) : v === undefined || v === null || v === '' ? undefined : tipo === 's' ? comunes[Number(v)] : tipo === 'str' ? v : tipo === 'e' ? undefined : Number(v);
      if (x !== undefined && x !== '') celdas.set(c.getAttribute('r')!, x);
    }
    return { nombre: s.getAttribute('name') ?? '', celdas };
  });
}

export interface Historico { filas: Fila[]; ajustes: Partial<Ajustes>; dudas: { id: string; fila: number; texto: string }[] }

export async function importarHistorico(b: Uint8Array): Promise<Historico> {
  let hojas: Hoja[];
  try { hojas = leerCeldas(b); } catch { throw new Error('No reconozco este archivo. Elige tu libro de vuelo en Excel (.xlsx).'); }
  const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const reg = hojas.find((h) => [...h.celdas.values()].some((v) => typeof v === 'string' && v.startsWith('LUGAR DE OPERACI')));
  const cab = reg && [...reg.celdas].find(([k, v]) => k.startsWith('A') && String(v).startsWith('FECHA'));
  if (!reg || !cab) throw new Error('No reconozco este archivo: no encuentro la hoja «Registro de vuelos».');
  const c1 = Number(cab[0].slice(1));
  const col = (ini: string) => L.find((l) => String(reg.celdas.get(l + c1) ?? '').startsWith(ini)) ?? '';
  const cAct = col('ACTIVIDAD'), cObs = col('OBSERVACIONES'), noche = String(reg.celdas.get('K' + (c1 + 1)) ?? '') === 'NOCHE';
  if (!cAct || !cObs) throw new Error('No reconozco este archivo: faltan columnas del libro de vuelo.');

  const portada = hojas.find((h) => h !== reg)?.celdas ?? new Map<string, Valor>();
  const dato = (ini: string) => { const k = [...portada].find(([k, v]) => k.startsWith('A') && String(v).startsWith(ini))?.[0]; return k ? String(portada.get('B' + k.slice(1)) ?? '').trim() : ''; };
  const numero = dato('Número de Registro');

  const filas: Fila[] = [], dudas: Historico['dudas'] = [];
  const fin = Number([...reg.celdas].find(([, v]) => v === 'TOTAL ACUMULADO')?.[0].slice(1) ?? Infinity);
  const max = Math.min(fin - 1, Math.max(...[...reg.celdas.keys()].map((k) => Number(k.replace(/\D/g, '')))));
  let anterior = '';
  const vistas = new Map<string, number>();
  for (let r = c1 + 2; r <= max; r++) {
    const v = (c: string) => reg.celdas.get(c + r);
    const s = (c: string) => String(v(c) ?? '');
    if (!['A', 'B', 'C', 'D', 'E', 'F', 'H', 'J', cAct, cObs].some((c) => v(c) !== undefined)) continue;
    const num = (c: string) => (v(c) === undefined || Number.isNaN(Number(v(c))) ? null : Number(v(c)));
    const horaDe = (c: string) => { const x = v(c); if (typeof x === 'number') return x >= 0 && x < 2958466 ? aHora(x) : ''; const m = /^(\d{1,2}):(\d\d)(?::\d\d)?\s*(?:([ap])\.?\s?m\.?)?$/i.exec(s(c).trim()); if (!m || Number(m[1]) > (m[3] ? 12 : 23) || Number(m[2]) > 59) return ''; const h = m[3] ? (Number(m[1]) % 12) + (/p/i.test(m[3]) ? 12 : 0) : Number(m[1]); return `${String(h).padStart(2, '0')}:${m[2]}`; };
    const fechaDe = () => { const x = v('A'); if (typeof x === 'number') return x >= 1 && x < 2958466 ? aIso(x) : ''; const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(s('A').trim()); return m ? diaReal(`${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`) : ''; };
    const t = [num('G'), num('H'), num('I')];
    const ater = [num('J'), noche ? num('K') : null];
    const f: Fila = {
      id: '', fecha: fechaDe(), lugar: s('B'), salida: horaDe('C'), llegada: horaDe('D'), dronTexto: s('E'), registro: s('F'),
      segundos: t.every((x) => x === null) ? null : Math.round((t[0] ?? 0) * 3600 + (t[1] ?? 0) * 60 + (t[2] ?? 0)),
      aterrizajes: ater.every((x) => x === null) ? null : (ater[0] ?? 0) + (ater[1] ?? 0),
      actividad: s(cAct), observaciones: s(cObs), operador: 'personal', vuelos: [], origen: 'historico',
    };
    const marca = /^Operador: .*? \((.+?)\)\. ?/.exec(f.observaciones);
    if (marca) { f.operador = marca[1] === 'Personal' ? 'personal' : 'servicio'; f.observaciones = f.observaciones.slice(marca[0].length); if (f.operador === 'servicio') f.lugar = sinMarca(f.lugar); }
    // El id sale del contenido original, no de su posición: así volver a cargar el libro no duplica
    const contenido = `h-${L.slice(0, 22).map((c) => v(c) ?? '').join('|')}`, veces = (vistas.get(contenido) ?? 0) + 1;
    vistas.set(contenido, veces); f.id = `${contenido}#${veces}`;
    filas.push(f);
    const duda = (texto: string) => dudas.push({ id: f.id, fila: r, texto });
    const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
    const falta = [!f.fecha && 'fecha', !f.lugar && 'lugar', !f.salida && 'salida', !f.llegada && 'llegada', f.segundos === null && 'tiempo', f.aterrizajes === null && 'aterrizajes'].filter(Boolean);
    const ano = Number(f.fecha.slice(0, 4));
    const ilegible = ([['A', f.fecha], ['C', f.salida], ['D', f.llegada]] as const).filter(([c, x]) => s(c).trim() && !x).map(([c]) => `«${s(c).trim()}»`);
    if (ilegible.length) duda(`Fecha u hora que no se entiende: ${ilegible.join(', ')}.`);
    else if (falta.length) duda(`Fila incompleta: falta ${falta.join(', ')}.`);
    else if (ano < 2005 || ano > new Date().getFullYear() + 5) duda(`Año imposible: ${ano}.`);
    else if (min(f.llegada) < min(f.salida) && min(f.llegada) + 1440 - min(f.salida) > 240) duda(`Llegada anterior a la salida: de ${f.salida} a ${f.llegada}.`);
    else if (f.segundos! > ((min(f.llegada) - min(f.salida) + 1440) % 1440) * 60 + 120) duda(`Tiempo volado mayor que la franja: ${Math.floor(f.segundos! / 60)} min en ${(min(f.llegada) - min(f.salida) + 1440) % 1440}.`);
    else if (anterior && f.fecha < anterior) duda(`Fecha desordenada: ${fechaCorta(f.fecha)} va después de ${fechaCorta(anterior)}.`);
    if (f.fecha && ano >= 2005 && ano <= new Date().getFullYear() + 5) anterior = f.fecha;
  }
  if (!filas.length) throw new Error('El libro no tiene ninguna salida anotada.');
  const conTexto = (k: 'actividad' | 'observaciones') => [...filas].reverse().find((f) => f[k])?.[k] ?? '';
  return { filas, dudas, ajustes: { nombre: dato('Nombre y apellidos'), licencia: dato('Número de identificación'), direccion: dato('Dirección'), numeros: { personal: numero, servicio: '' }, actividad: conTexto('actividad'), observaciones: conTexto('observaciones') } };
}

/** Filas del Excel que faltan en el libro, con sus dudas anotadas */
export function juntarHistorico(libro: Fila[], r: Historico): Fila[] {
  const huella = (f: Fila) => (f.fecha && f.salida ? [f.fecha, f.salida, f.registro.trim()] : [f.fecha, f.salida, f.llegada, f.lugar, f.dronTexto, f.registro, f.segundos, f.aterrizajes, f.actividad, f.observaciones]).join('|');
  const ids = new Set(libro.map((f) => f.id)), huellas = new Set(libro.map(huella));
  const dias = new Set(libro.filter((f) => f.origen !== 'historico').map((f) => f.fecha));
  return r.filas.filter((f) => !ids.has(f.id) && !huellas.has(huella(f))).map((f) => {
    const dudas = r.dudas.filter((d) => d.id === f.id).map((d) => d.texto);
    if (f.fecha && dias.has(f.fecha)) dudas.push('Ya había una salida ese día, traída de AirData o añadida a mano. Comprueba que no esté repetida.');
    return dudas.length ? { ...f, duda: dudas.join(' ') } : f;
  });
}
