// Lectura de las páginas de AirData. Funciones puras, sin red ni pantalla.
const MESES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const dos = (n) => String(n).padStart(2, '0');

const a24 = (t) => {
  const m = /(\d{1,2}):(\d\d) ?([AP]M)?/i.exec(t);
  return m && `${dos(m[3] ? (Number(m[1]) % 12) + (/P/i.test(m[3]) ? 12 : 0) : m[1])}:${m[2]}`;
};

/** 'Dec 1st, 2026 10:59AM' -> '2026-12-01T10:59'; null si el título no es una fecha */
export function leerFecha(t) {
  const m = /^\s*([a-z]{3})[a-z]* (\d{1,2})(?:st|nd|rd|th)?, (\d{4}) (\d{1,2}:\d\d ?[AP]M)\s*$/i.exec(t);
  const mes = m ? MESES.indexOf(m[1].toLowerCase()) : -1;
  return mes < 0 ? null : `${m[3]}-${dos(mes + 1)}-${dos(m[2])}T${a24(m[4])}`;
}

export function leerDuracion(t) {
  const m = /^\s*(?:(\d+)h\s*)?(\d+)m\s*(\d+)s\s*$/.exec(t);
  if (!m) throw Object.assign(new Error('AirData no muestra su tiempo de vuelo'), { sinTiempo: true });
  return Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/** Segundos UTC y desfase '+01:00' -> hora local 'YYYY-MM-DDTHH:mm' */
export function horaDeEpoch(epoch, desfase) {
  const m = /([+-])(\d\d):(\d\d)/.exec(desfase);
  const d = (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) * 60;
  return new Date((epoch + d) * 1000).toISOString().slice(0, 16);
}

export function leerFicha(doc) {
  const p = doc.querySelector('[class*="stats-left"]');
  if (!p) throw new Error('no se ha abierto la ficha');
  const textos = [...p.querySelectorAll('.infoboxvalue')].map((e) => e.textContent.trim());
  const segundos = leerDuracion(textos.find((t) => /^(\d+h\s*)?\d+m\s*\d+s$/.test(t)) ?? '');
  const cabecera = p.querySelector('.infoborder')?.textContent ?? '';
  const enlaces = [...p.querySelectorAll('a[href*="drone="]')];
  const modelo = textos.find((t) => /^[^/\n]+\/[^/\n]+$/.test(t))?.split('/')[0].trim() ?? '';
  const id = /drone=([^&#]+)/.exec(enlaces[0]?.getAttribute('href') ?? '')?.[1] ?? '';
  if (!id && !modelo) throw new Error('no encuentro el dron');
  return {
    segundos,
    hora: a24(cabecera.replace(/\([+-].*\)/, '')),
    desfase: /[+-]\d\d:\d\d/.exec(cabecera)?.[0] ?? null,
    dron: { id: id || modelo, nombre: enlaces.map((a) => a.textContent.trim()).find(Boolean) ?? '', modelo },
  };
}

/** Número de carpeta -> nombre, del desplegable de carpetas y de la lista visible */
export function leerGrupos(doc) {
  const g = new Map();
  for (const f of doc.querySelectorAll('#item_list_dt tr')) {
    const n = /_image_(\d+)/.exec(f.querySelector('img[id*="_image_"]')?.id ?? '')?.[1];
    const t = f.querySelector('.i_grp_top_title')?.textContent.trim();
    if (n && t) g.set(n, t);
  }
  for (const o of doc.querySelectorAll('#existing_flight_group option'))
    if (o.value && o.getAttribute('data-title')) g.set(o.value, o.getAttribute('data-title').trim());
  return g;
}

/** Filas de la tabla (matrices de celdas) -> vuelos. Se reconocen por su contenido. */
export function leerFilas(filas, grupos) {
  const limpiar = (c) => new DOMParser().parseFromString(String(c ?? ''), 'text/html').body.textContent.trim();
  return filas.flatMap((f) => {
    const c = (Array.isArray(f) ? f : Object.values(f)).map(limpiar);
    const id = c.find((x) => /^[0-9a-f]{32}$/i.test(x));
    if (!id) return [];
    const titulo = c.find((x) => leerFecha(x)) ?? c[2] ?? '';
    const epoch = Number(c.find((x) => /^\d{10}$/.test(x))) || null;
    const grupo = c.find((x) => grupos.has(x)) ?? (/^\d{3,9}$/.test(c[11] ?? '') && c[11] !== '0' ? c[11] : null);
    return [{ id, titulo, salida: leerFecha(titulo), epoch, carpeta: grupo ? grupos.get(grupo) ?? null : null, sinNombre: !!grupo && !grupos.has(grupo) }];
  });
}
