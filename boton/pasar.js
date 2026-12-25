// Favorito «Pasar al libro». Lee la lista de vuelos y sus fichas en AirData con la sesión
// ya abierta, y copia el resultado. Solo hace peticiones GET a AirData; no edita ni envía nada.
import { horaDeEpoch, leerFicha, leerFilas, leerGrupos } from './leer.js';

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const bonita = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11)}`.trim();
const dia = (epoch) => new Date(epoch * 1000).toISOString().slice(0, 10);
const deTexto = (t) => new DOMParser().parseFromString(t, 'text/html');

async function pedir(url) {
  for (let i = 0; ; i++) {
    const corte = new AbortController(); const t = setTimeout(() => corte.abort(), 25000);
    try {
      const r = await fetch(url, { credentials: 'same-origin', signal: corte.signal });
      if (!r.ok) throw new Error('respuesta ' + r.status);
      return await r.text();
    } catch (e) { if (i) throw e; await espera(1000); } finally { clearTimeout(t); }
  }
}

async function lista() {
  let grupos = leerGrupos(document);
  const jq = window.jQuery;
  try {
    if (jq?.fn?.dataTable?.isDataTable('#item_list_dt')) {
      const v = leerFilas(jq('#item_list_dt').DataTable().rows().data().toArray(), grupos);
      if (v.length) return v;
    }
  } catch { /* se lee de la página descargada */ }
  const doc = deTexto(await pedir(location.href));
  grupos = new Map([...grupos, ...leerGrupos(doc)]);
  return leerFilas([...doc.querySelectorAll('#item_list_dt tr')].map((f) => [...f.cells].map((c) => c.innerHTML)), grupos);
}

function direccionFicha(id) {
  const usada = performance.getEntriesByType('resource').map((r) => r.name)
    .filter((n) => { const u = new URL(n); return u.origin === location.origin && u.pathname === '/flight_main'; }).at(-1);
  const u = new URL('/flight_main', location.origin);
  if (usada) for (const [k, x] of new URL(usada).searchParams) if (/^(cur_(page|filter|tag|search)|page_id)$/.test(k)) u.searchParams.set(k, x);
  u.searchParams.set('flight', id);
  return u.href;
}

async function leerVuelo(v) {
  const f = leerFicha(deTexto(await pedir(direccionFicha(v.id))));
  const salida = v.salida ?? (v.epoch && f.desfase ? horaDeEpoch(v.epoch, f.desfase) : null);
  if (!salida) throw new Error('no encuentro la fecha');
  if (f.hora !== salida.slice(11)) throw new Error('la ficha recibida es de otro vuelo');
  return { id: v.id, carpeta: v.carpeta, salida, segundos: f.segundos, dron: f.dron };
}

async function principal() {
  if (!/(^|\.)airdata\.com$/.test(location.hostname) && !window.__PRUEBA__) return alert('Abre primero tu lista de vuelos en app.airdata.com y toca el favorito en esa misma pestaña.');
  document.getElementById('lv-pasar')?.remove();
  const ancho = Math.max(1, innerWidth / 390); // AirData se muestra encogida en el iPhone
  const caja = document.createElement('div');
  caja.id = 'lv-pasar';
  caja.style.cssText = `position:fixed;inset:0;z-index:2147483647;overflow:auto;background:#eef4ee;color:#16264a;box-sizing:border-box;padding:${28 * ancho}px ${22 * ancho}px;font:${17 * ancho}px/1.4 -apple-system,sans-serif;text-align:left`;
  const pon = (tag, txt, css = '') => {
    const e = document.createElement(tag); if (txt) e.textContent = txt;
    e.style.cssText = `display:block;box-sizing:border-box;width:100%;margin:0 0 ${14 * ancho}px;font:inherit;color:inherit;` + css; caja.append(e); return e;
  };
  const boton = (txt, fuerte, f) => {
    const e = pon('button', txt, `padding:${14 * ancho}px;border-radius:${10 * ancho}px;border:${1.5 * ancho}px solid #16264a;font-weight:600;background:${fuerte ? '#16264a' : 'transparent'};color:${fuerte ? '#fff' : '#16264a'}`);
    e.onclick = f; return e;
  };
  const limpiar = () => { caja.replaceChildren(); pon('div', 'Pasar al libro', `font-size:${26 * ancho}px;font-weight:700`); };
  const cerrar = () => boton('Cerrar', false, () => caja.remove());
  document.body.append(caja);

  limpiar(); pon('div', 'Leyendo la lista de vuelos…');
  let vuelos = [];
  try { vuelos = await lista(); } catch { /* se explica abajo */ }
  limpiar();
  if (!vuelos.length) {
    pon('div', 'No reconozco esta página de AirData. Abre «My Logs», entra en «Flights» y vuelve a tocar el favorito. Si ya estás ahí, puede que AirData haya cambiado su web: no se ha copiado nada.');
    return cerrar();
  }
  const fecha = (v) => v.salida?.slice(0, 10) ?? (v.epoch ? dia(v.epoch + 14 * 3600) : '9999-12-31');
  // Lo copiado solo se da por pasado cuando el piloto confirma que lo pegó en la app
  let memo = {}; try { memo = JSON.parse(localStorage.getItem('lv-memoria')) ?? {}; } catch { /* sin memoria */ }
  const recordar = (m) => { memo = m; try { localStorage.setItem('lv-memoria', JSON.stringify(m)); } catch { /* sin memoria */ } };
  if (memo.copiado) await new Promise((seguir) => {
    pon('div', `El ${bonita(memo.copiado.dia)} copiaste ${memo.copiado.n} ${memo.copiado.n === 1 ? 'vuelo' : 'vuelos'}. ¿Los pegaste en la app?`);
    boton('Sí, ya están en la app', true, () => { recordar({ desde: memo.copiado.siguiente }); seguir(); });
    boton('No, o no estoy seguro', false, () => { recordar({ desde: memo.desde }); seguir(); });
    cerrar();
  });
  limpiar();
  pon('div', `AirData muestra ${vuelos.length} vuelos. ¿Desde qué fecha los paso?`);
  const campo = pon('input', '', `padding:${12 * ancho}px;border:${1.5 * ancho}px solid #16264a;border-radius:${10 * ancho}px;background:#fff;min-height:${48 * ancho}px`);
  campo.type = 'date'; campo.setAttribute('aria-label', 'Desde'); campo.value = memo.desde || vuelos.map(fecha).sort()[0];
  pon('div', 'Si alguno ya está en tu libro, la app no lo duplica.');
  boton('Leer vuelos', true, async () => {
    const desde = campo.value || '0000-00-00';
    const elegidos = vuelos.filter((v) => fecha(v) >= desde);
    const masAntiguo = vuelos.map(fecha).sort()[0];
    const corta = masAntiguo > desde ? `La lista de AirData solo llega hasta el ${bonita(masAntiguo)}. Si te faltan vuelos anteriores, búscalos en su archivo.` : '';
    limpiar();
    if (!elegidos.length) { pon('div', `No hay vuelos desde el ${bonita(desde)}.`).dataset.fin = '1'; return cerrar(); }
    const estado = pon('div', ''); let parar = false;
    pon('div', 'No cambies de pestaña hasta que termine.');
    boton('Parar', false, () => { parar = true; });
    const bien = [], malos = [], avisos = [];
    for (const [i, v] of elegidos.entries()) {
      if (parar) break;
      estado.textContent = `Leyendo ${i + 1} de ${elegidos.length}…`;
      try {
        bien.push(await leerVuelo(v));
        if (v.sinNombre) avisos.push(`${v.salida ? bonita(v.salida) : v.titulo}: copiado sin carpeta, porque no encuentro su nombre`);
      }
      catch (e) { malos.push({ f: fecha(v), sinTiempo: e.sinTiempo, texto: `${v.salida ? bonita(v.salida) : v.titulo}: ${e.name === 'AbortError' ? 'AirData no responde' : e.message}` }); }
      await espera(300);
    }
    limpiar();
    // El plan gratuito archiva los vuelos más antiguos: están en la lista, pero sin datos. No son un fallo de lectura.
    const primero = bien.map((v) => v.salida.slice(0, 10)).sort()[0];
    const archivados = malos.filter((m) => primero && m.sinTiempo && m.f < primero), dias = archivados.map((m) => m.f).sort();
    const fallos = malos.filter((m) => !archivados.includes(m)).map((m) => m.texto);
    if (archivados.length) avisos.push(`${archivados.length === 1 ? 'Hay 1 vuelo antiguo' : `Hay ${archivados.length} vuelos antiguos`}, del ${bonita(dias[0])} al ${bonita(dias.at(-1))}, sin tiempo de vuelo en AirData. Seguramente están archivados`);
    if (!bien.length) pon('div', parar ? 'Parado. No se ha leído ningún vuelo.' : 'No he podido leer ningún vuelo. No se ha copiado nada. Recarga la página de AirData e inténtalo otra vez.').dataset.fin = '1';
    else {
      pon('div', `${bien.length} ${bien.length === 1 ? 'vuelo leído' : 'vuelos leídos'}${parar ? ' antes de parar' : ''}.`).dataset.fin = '1';
      const texto = JSON.stringify({ formato: 'libro-vuelo', version: 1, vuelos: bien, fallos: [...fallos, ...avisos] });
      const b = boton(`Copiar ${bien.length} ${bien.length === 1 ? 'vuelo' : 'vuelos'}`, true, async () => {
        let ok = true;
        try { await navigator.clipboard.writeText(texto); }
        catch { const a = pon('textarea', '', `height:${90 * ancho}px`); a.value = texto; a.select(); ok = document.execCommand('copy'); if (ok) a.remove(); }
        b.textContent = ok ? 'Copiado' : 'Copia a mano el texto de abajo';
        if (!ok) return;
        // Solo se avanza la fecha si se leyó todo lo que faltaba, sin huecos
        const completa = !fallos.length && !parar && !corta && (!memo.desde || desde <= memo.desde);
        const ahora = Date.now() / 1000, antes = memo.desde || (desde > masAntiguo ? masAntiguo : desde);
        recordar({ desde: antes, copiado: { dia: dia(ahora), n: bien.length, siguiente: completa ? [dia(ahora - 14 * 86400), desde].sort()[1] : antes } });
        aviso.textContent = 'Ahora abre la app Libro de vuelo y toca «Pegar vuelos».';
      });
      const aviso = pon('div', '');
    }
    if (corta) pon('div', corta);
    if (fallos.length) pon('div', `No leídos (${fallos.length}):\n${fallos.join('\n')}`, 'white-space:pre-line;color:#9a3412');
    if (avisos.length) pon('div', avisos.join('\n'), 'white-space:pre-line;color:#9a3412');
    cerrar();
  });
  cerrar();
}
principal().catch((e) => alert('No se han podido leer los vuelos: ' + e.message));
