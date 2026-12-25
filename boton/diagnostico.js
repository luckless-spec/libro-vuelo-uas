// Diagnóstico 2: anota de dónde carga AirData cada vuelo y describe la estructura de la página de AirData con todo el texto
// enmascarado (letras -> x, cifras -> 9). Solo lee; no envía nada.
(async () => {
  if (!/(^|\.)airdata\.com$/.test(location.hostname) && !window.__PRUEBA__) {
    alert('Abre primero tu lista de vuelos en app.airdata.com');
    return;
  }
  const CONSERVAR = /^(tiempo|aire|en|air|time|nombre|del|dron|drone|name|total)$/i;
  const tapar = (s) => s.replace(/\s+/g, ' ').replace(/[\p{L}\p{M}]+/gu, (p) =>
    CONSERVAR.test(p) ? p : p.replace(/\p{Lu}/gu, 'X').replace(/[^X]/gu, 'x')).replace(/\p{N}/gu, '9');
  const ident = (s) => s.replace(/[A-Za-z0-9]{12,}/g, (t) => (/\d/.test(t) ? 'ID' : t)).replace(/\d/g, '9');
  const par = (x) => {
    const [k, v = ''] = x.split('=');
    return ident(k) + '=' + (/^(a|action|cmd|type|tab|mode|op|do|ajax)$/i.test(k) && /^[a-z_]{1,30}$/i.test(v) ? v : '*' + v.length);
  };
  const enlace = (s) => {
    if (/^javascript:/i.test(s)) return codigo(s);
    const [ruta, q] = s.replace(/^https?:\/\/[^/]+/, '').split('#')[0].split('?');
    const r = ruta.split('/').map((x) => (/^[a-z_]{0,12}$/.test(x) ? x : 'ID')).join('/');
    return r + (q ? '?' + q.split('&').map((x) => par(x)).join('&') : '');
  };
  const codigo = (s) => ident(s.replace(/(["'`]).*?\1/g, '"*"')).slice(0, 160);
  const etiqueta = (e) => '<' + e.tagName.toLowerCase() + [...e.attributes].map((a) => {
    const n = a.name;
    if (n === 'style') return /display:\s*none/.test(a.value) ? ' [oculto]' : '';
    if (n === 'class' || n === 'id') return ` ${n}="${ident(a.value).slice(0, 120)}"`;
    if (n === 'href' || n === 'src') return ` ${n}="${enlace(a.value)}"`;
    if (n.startsWith('on')) return ` ${n}="${codigo(a.value)}"`;
    return ` ${ident(n)}="${tapar(a.value).slice(0, 60)}"`;
  }).join('') + '>';
  const PATRONES = {
    vuelo: /^\s*[A-Z][a-z]{2} \d{1,2}(st|nd|rd|th), \d{4} \d{1,2}:\d\d ?[AP]M\s*$/,
    carpeta: /^\s*20\d{6}\b/,
    duracion: /^\s*(\d+h )?\d+m \d+s\s*$/,
    rotulo: /tiempo en aire|air ?time|nombre del dron|drone name/i,
    modelo: /(mavic|mini|matrice|m350|m30|air ?\d).*(android|ios|dji)|android|dji (pilot|fly)/i,
  };
  const mirar = (doc, titulo) => {
    const sal = ['== ' + titulo];
    const w = doc.createTreeWalker(doc.body || doc, NodeFilter.SHOW_TEXT);
    const vistos = {};
    for (let n; (n = w.nextNode());) {
      const p = n.parentElement;
      if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName) || p.closest('#lv-diag, #lv-barra')) continue;
      for (const k in PATRONES) if (PATRONES[k].test(n.data)) (vistos[k] ||= []).push(n);
    }
    for (const k in PATRONES) {
      const l = vistos[k] || [];
      sal.push(`-- ${k}: ${l.length}`);
      for (const n of l.slice(0, 2)) {
        sal.push('texto: ' + tapar(n.data).trim().slice(0, 100));
        let e = n.parentElement;
        for (let i = 0; e && i < 7 && e.tagName !== 'BODY'; i++, e = e.parentElement)
          sal.push('  '.repeat(i) + '^ ' + etiqueta(e) + ` hijos=${e.children.length}`);
      }
    }
    return sal.join('\n');
  };
  const arbol = (e, prof = 0, max = { n: 45 }) => {
    if (!e || max.n-- <= 0 || prof > 6) return '';
    const propio = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => tapar(n.data).trim()).filter(Boolean).join(' | ').slice(0, 80);
    return '  '.repeat(prof) + etiqueta(e) + ' ' + propio + '\n' + [...e.children].map((h) => arbol(h, prof + 1, max)).join('');
  };
  const forma = (v, prof = 0) => {
    if (Array.isArray(v)) return `[${v.length}: ${v.length && prof < 5 ? forma(v[0], prof + 1) : ''}]`;
    if (v && typeof v === 'object') return '{' + Object.keys(v).slice(0, 50).map((k) => (/^[a-z_]{1,40}$/i.test(k) ? k : 'CLAVE') + ':' + (prof < 5 ? forma(v[k], prof + 1) : '')).join(', ') + '}';
    return typeof v === 'string' ? `"${tapar(v).slice(0, 50)}"` : typeof v;
  };
  const tabla = (doc, titulo) => {
    const t = doc.querySelector('#item_list_dt');
    if (!t) return `== ${titulo}: no hay tabla`;
    const filas = [...t.querySelectorAll('tr')];
    const elegidas = [...new Set([...filas.slice(0, 4), ...filas.filter((f) => /i_grp/.test(f.className + f.innerHTML)).slice(0, 3), filas.at(-1)])];
    return `== ${titulo}: ${filas.length} filas\n` + elegidas.map((f) => arbol(f, 0, { n: 24 })).join('\n');
  };
  const cuerpo = (b) => {
    if (b == null) return '';
    if (typeof b === 'string') return /^[^=&\s{<]+=/.test(b) ? b.split('&').map(par).join('&') : 'texto ' + b.length;
    if (b instanceof URLSearchParams || b instanceof FormData) return [...b].map(([k, v]) => par(k + '=' + v)).join('&');
    return typeof b;
  };
  const anotadas = [];
  const anotar = (metodo, url, datos, estado, texto) => {
    if (new URL(url, location.href).origin !== location.origin) return;
    let que;
    try { que = 'JSON ' + forma(JSON.parse(texto)).slice(0, 3000); }
    catch {
      const d = new DOMParser().parseFromString(texto, 'text/html');
      const c = d.querySelector('[class*="stats-left"]');
      que = mirar(d, 'RESPUESTA') + (c ? '\n' + arbol(c) : '');
    }
    anotadas.push(`>> ${metodo} ${enlace(url)} [${datos}] ${estado} ${texto.length}\n${que}`);
  };
  // Observa las peticiones que hace la propia página mientras se toca; no las cambia.
  const X = XMLHttpRequest.prototype, abrir = X.open, enviar = X.send, pedir = window.fetch;
  X.open = function (m, u, ...r) { this._lv = [m, String(u)]; return abrir.call(this, m, u, ...r); };
  X.send = function (b) {
    this.addEventListener('load', () => { try { anotar(...this._lv, cuerpo(b), this.status, typeof this.response === 'string' ? this.response : JSON.stringify(this.response)); } catch {} });
    return enviar.call(this, b);
  };
  window.fetch = async function (u, o) {
    const r = await pedir.call(this, u, o);
    r.clone().text().then((t) => anotar(o?.method || u.method || 'GET', String(u.url || u), cuerpo(o?.body), r.status, t)).catch(() => {});
    return r;
  };
  document.getElementById('lv-barra')?.remove();
  const barra = document.createElement('button');
  barra.id = 'lv-barra';
  barra.textContent = 'Toca otro vuelo, espera a verlo y despliega otra carpeta. Luego pulsa AQUÍ.';
  barra.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;background:#0b5;color:#fff;border:0;font:bold 34px sans-serif;padding:36px';
  document.body.append(barra);
  await new Promise((ok) => { barra.onclick = ok; });
  barra.remove();
  X.open = abrir; X.send = enviar; window.fetch = pedir;

  const partes = ['DIAGNOSTICO 2', 'ruta: ' + enlace(location.href), '== CARGAS'];
  for (const r of performance.getEntriesByType('resource'))
    if (/^(xmlhttprequest|fetch|iframe)$/.test(r.initiatorType) && new URL(r.name).origin === location.origin) partes.push(r.initiatorType + ' ' + enlace(r.name));
  partes.push(`== ANOTADAS ${anotadas.length}`, ...anotadas.slice(0, 12), tabla(document, 'TABLA PAGINA'));
  partes.push('== FICHA', arbol(document.querySelector('[class*="stats-left"]')));
  const pag = [...document.querySelectorAll('[onclick*="page" i],[href*="page" i],[class*="pagin" i]')].filter((e) => !e.closest('#lv-diag'));
  partes.push('== PAGINAS', ...pag.slice(0, 8).map((e) => etiqueta(e) + ' ' + tapar(e.textContent).trim().slice(0, 30)));
  try {
    const r = await fetch(location.href, { credentials: 'same-origin' });
    partes.push(tabla(new DOMParser().parseFromString(await r.text(), 'text/html'), 'TABLA DESCARGA'));
  } catch (e) { partes.push('descarga: error ' + e.name); }
  const texto = partes.join('\n');

  document.getElementById('lv-diag')?.remove();
  const caja = document.createElement('div');
  caja.id = 'lv-diag';
  caja.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#fff;color:#111;padding:24px;display:flex;flex-direction:column;gap:16px;font:28px sans-serif';
  const nuevo = (tag, txt) => { const e = document.createElement(tag); if (txt) e.textContent = txt; caja.append(e); return e; };
  nuevo('b', 'Diagnóstico listo');
  nuevo('div', 'Letras y cifras están tapadas. Revísalo y cópialo.');
  const area = nuevo('textarea');
  area.value = texto; area.readOnly = true; area.style.cssText = 'flex:1;font:20px monospace';
  const copiar = nuevo('button', 'Copiar');
  const cerrar = nuevo('button', 'Cerrar');
  for (const b of [copiar, cerrar]) b.style.cssText = 'font:32px sans-serif;padding:20px';
  copiar.onclick = async () => {
    let ok = true;
    try { await navigator.clipboard.writeText(texto); }
    catch { area.focus(); area.select(); area.setSelectionRange(0, texto.length); ok = document.execCommand('copy'); }
    copiar.textContent = ok ? 'Copiado' : 'Selecciona el texto y cópialo a mano';
  };
  cerrar.onclick = () => caja.remove();
  document.body.append(caja);
})().catch((e) => alert('El diagnóstico ha fallado: ' + e.message));
