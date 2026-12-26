type Hijo = Node | string | null | undefined | false;
type Props = Record<string, unknown> & { clase?: string };
/** Crea un elemento. Los textos siempre entran como texto, nunca como HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...hijos: (Hijo | Hijo[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'clase') e.className = String(v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else if (k in e && !k.includes('-') && k !== 'list') (e as unknown as Record<string, unknown>)[k] = v;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  e.append(...hijos.flat().filter((x): x is Node | string => !!x));
  return e;
}
let siguiente = 0;
export function campo(rotulo: string, control: HTMLElement, ayuda?: string): HTMLElement {
  control.id ||= `c${++siguiente}`;
  return h('div', { clase: 'campo' }, h('label', { htmlFor: control.id }, rotulo), control, ayuda && h('p', { clase: 'ayuda' }, ayuda));
}
export function opciones<T extends string>(rotulo: string, lista: [T, string][], actual: T | null, cambiar: (v: T) => void): HTMLElement {
  const nombre = `o${++siguiente}`;
  return h('fieldset', { clase: 'opciones' }, h('legend', {}, rotulo), h('div', {}, lista.map(([v, t]) =>
    h('label', { clase: v }, h('input', { type: 'radio', name: nombre, value: v, checked: v === actual, onchange: () => cambiar(v) }), h('span', {}, t)))));
}
export function boton(texto: string, f: (b: HTMLButtonElement) => unknown, clase = ''): HTMLButtonElement {
  const b = h('button', { type: 'button', clase }, texto);
  b.addEventListener('click', async () => {
    b.disabled = true;
    try { await f(b); } catch (e) { if ((e as Error)?.name !== 'Bloqueado') avisar(e instanceof Error ? e.message : 'Algo ha fallado. Inténtalo otra vez.', true); } finally { b.disabled = false; }
  });
  return b;
}
let quitar = 0;
export function avisar(texto: string, error = false): void {
  document.querySelector('.aviso-breve')?.remove();
  clearTimeout(quitar);
  const a = h('div', { clase: 'aviso-breve' + (error ? ' error' : ''), role: error ? 'alert' : 'status' }, texto);
  a.addEventListener('click', () => a.remove());
  document.body.append(a);
  quitar = window.setTimeout(() => a.remove(), error ? 9000 : 4000);
}
export function elegirArchivo(tipos: string): Promise<File | null> {
  return new Promise((ok) => {
    const e = h('input', { type: 'file', accept: tipos, clase: 'oculto', 'aria-label': 'Archivo' });
    e.addEventListener('change', () => { ok(e.files?.[0] ?? null); e.remove(); });
    e.addEventListener('cancel', () => { ok(null); e.remove(); });
    document.body.append(e); e.click();
  });
}
/** Botón para sacar un archivo ya preparado: menú Compartir y, si no existe, descarga */
export function entregar(archivo: File, rotulo: string): HTMLButtonElement {
  return boton(rotulo, async () => {
    if (navigator.canShare?.({ files: [archivo] })) {
      try { await navigator.share({ files: [archivo] }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(archivo);
    h('a', { href: url, download: archivo.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }, 'principal');
}
export const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const TRAZOS: Record<string, string> = {
  libro: 'M5 4.5h11.5a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h11.5M9 8.5h5.5M9 12h3.5',
  horas: 'M5.5 20v-8M12 20V4.5M18.5 20v-5.5',
  traer: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M4.5 19.5h15',
  excel: 'M4.5 5h15v14h-15zM4.5 9.7h15M4.5 14.3h15M10 5v14',
  ajustes: 'M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9M15 5.5a2 2 0 1 0 0 4a2 2 0 0 0 0-4M9 14.5a2 2 0 1 0 0 4a2 2 0 0 0 0-4',
};
export function icono(nombre: string): SVGElement {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', TRAZOS[nombre] ?? '');
  s.append(p);
  return s;
}
/** Pantalla con su cabecera de cielo y el contenido debajo */
export const pagina = (titulo: string, cabecera: (Hijo | Hijo[])[], ...cuerpo: (Hijo | Hijo[])[]) =>
  h('main', {}, h('header', { clase: 'cielo' }, h('h1', {}, titulo), ...cabecera), h('div', { clase: 'cuerpo' }, ...cuerpo));
/** '13 h 59 min' con las unidades en pequeño */
export const reloj = (texto: string) => h('span', { clase: 'reloj' }, texto.split(' ').map((x) => (/^\d+$/.test(x) ? h('b', {}, x) : h('small', {}, x))));
