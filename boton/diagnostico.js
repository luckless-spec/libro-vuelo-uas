// Diagnóstico: describe la estructura de la página de AirData con todo el texto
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
  const enlace = (s) => {
    if (/^javascript:/i.test(s)) return codigo(s);
    const [ruta, q] = s.replace(/^https?:\/\/[^/]+/, '').split('#')[0].split('?');
    const r = ruta.split('/').map((x) => (/^[a-z_]{0,12}$/.test(x) ? x : 'ID')).join('/');
    return r + (q ? '?' + q.split('&').map((x) => ident(x.split('=')[0]) + '=*').join('&') : '');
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
      if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName) || p.closest('#lv-diag')) continue;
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
  const partes = ['DIAGNOSTICO 1', 'ruta: ' + enlace(location.href), mirar(document, 'PAGINA'),
    'marcos: ' + [...document.querySelectorAll('iframe')].map((f) => enlace(f.getAttribute('src') || '')).join(' ')];
  try {
    const r = await fetch(location.href, { credentials: 'same-origin' });
    const t = await r.text();
    partes.push(`descarga: ${r.status} ${t.length}`);
    partes.push(mirar(new DOMParser().parseFromString(t, 'text/html'), 'DESCARGA'));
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
