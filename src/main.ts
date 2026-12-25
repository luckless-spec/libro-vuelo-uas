import '@fontsource/b612/latin-400.css';
import '@fontsource/b612/latin-700.css';
import './estilo.css';
import { app, type Pantalla } from './app';
import { acceso } from './pantallas/acceso';
import { ajustes, operadores } from './pantallas/ajustes';
import { excel } from './pantallas/excel';
import { editar, pantallaClaras, revisar } from './pantallas/fila';
import { horas } from './pantallas/horas';
import { libro, pantallaPegar } from './pantallas/libro';
import { h, icono } from './ui';

const raiz = document.getElementById('app')!;
const pantallas: Record<Pantalla, () => HTMLElement | Promise<HTMLElement>> = { acceso, libro, horas, pegar: pantallaPegar, revisar, claras: pantallaClaras, editar, operadores, excel, ajustes };
const barra = () => h('nav', { 'aria-label': 'Secciones' }, ([['libro', 'Libro'], ['horas', 'Horas'], ['editar', 'Añadir'], ['excel', 'Excel'], ['ajustes', 'Ajustes']] as [Pantalla, string][]).map(([p, t]) =>
  h('button', { type: 'button', 'aria-current': app.pantalla === p && !(p === 'editar' && app.fila) ? 'page' : null, onclick: () => { app.seccion = ''; app.ir(p); } }, icono(p), h('span', {}, t))));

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
  if (document.hidden) { desde = Date.now(); app.volcar?.(); }
  else if (Date.now() - desde > 60_000) app.bloquear();
});
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
