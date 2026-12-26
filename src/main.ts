import './estilo.css';
import { app, type Pantalla } from './app';
import { acceso } from './pantallas/acceso';
import { ajustes, operadores } from './pantallas/ajustes';
import { excel } from './pantallas/excel';
import { editar, revisar } from './pantallas/fila';
import { horas } from './pantallas/horas';
import { libro, pantallaPegar } from './pantallas/libro';
import { traer } from './pantallas/traer';
import { h, icono } from './ui';

const raiz = document.getElementById('app')!;
const pantallas: Record<Pantalla, () => HTMLElement | Promise<HTMLElement>> = { acceso, libro, horas, pegar: pantallaPegar, traer, revisar, editar, operadores, excel, ajustes };
const DENTRO: Partial<Record<Pantalla, Pantalla>> = { pegar: 'traer', revisar: 'traer', operadores: 'ajustes' };
const activa = () => (app.pantalla === 'editar' ? (app.fila ? 'libro' : 'traer') : DENTRO[app.pantalla] ?? app.pantalla);
const porRevisar = () => { const n = app.propuestas().filas.length; return n > 0 && h('em', { 'aria-label': `, ${n} por revisar` }, String(n)); };
const barra = () => h('nav', { 'aria-label': 'Secciones' }, ([['libro', 'Libro'], ['horas', 'Horas'], ['traer', 'Traer'], ['excel', 'Excel'], ['ajustes', 'Ajustes']] as [Pantalla, string][]).map(([p, t]) =>
  h('button', { type: 'button', 'aria-current': activa() === p ? 'page' : null, onclick: () => { app.seccion = ''; app.ir(p); } }, icono(p), h('span', {}, t, p === 'traer' && porRevisar()))));

let turno = 0;
app.pintar = async () => {
  const mio = ++turno, m = await pantallas[app.pantalla]();
  if (mio !== turno) return;
  raiz.replaceChildren(m, ...(app.pantalla === 'acceso' ? [] : [barra()]));
  if (app.pantalla === 'libro' && app.volverA) { document.getElementById('f-' + app.volverA)?.scrollIntoView({ block: 'center' }); app.volverA = ''; }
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
