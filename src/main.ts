import '@fontsource/barlow-semi-condensed/latin-400.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import './estilo.css';
import { app, type Pantalla } from './app';
import { acceso } from './pantallas/acceso';
import { ajustes, bloquear, operadores } from './pantallas/ajustes';
import { excel } from './pantallas/excel';
import { editar, revisar } from './pantallas/fila';
import { libro, pantallaPegar } from './pantallas/libro';
import { h } from './ui';

const raiz = document.getElementById('app')!;
const pantallas: Record<Pantalla, () => HTMLElement | Promise<HTMLElement>> = { acceso, libro, pegar: pantallaPegar, revisar, editar, operadores, excel, ajustes };
const barra = () => h('nav', { 'aria-label': 'Secciones' }, ([['libro', 'Libro'], ['editar', 'Añadir'], ['excel', 'Excel'], ['ajustes', 'Ajustes']] as [Pantalla, string][]).map(([p, t]) =>
  h('button', { type: 'button', 'aria-current': app.pantalla === p && !(p === 'editar' && app.fila) ? 'page' : null, onclick: () => { app.seccion = ''; app.ir(p); } }, t)));

let turno = 0;
app.pintar = async () => {
  const mio = ++turno, m = await pantallas[app.pantalla]();
  if (mio !== turno) return;
  raiz.replaceChildren(m, ...(app.pantalla === 'acceso' ? [] : [barra()]));
  if (app.pantalla === 'ajustes' && app.seccion) document.getElementById('s-' + app.seccion)?.scrollIntoView();
};
app.pintar();

// Tapa el contenido en el selector de apps y bloquea si se pasa más de un minuto fuera
let desde = 0;
document.addEventListener('visibilitychange', () => {
  document.body.classList.toggle('tapado', document.hidden);
  if (document.hidden) desde = Date.now();
  else if (app.pantalla !== 'acceso' && Date.now() - desde > 60_000) bloquear();
});
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
