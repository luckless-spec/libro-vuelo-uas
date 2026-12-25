import { app } from '../app';
import { aplicar, duracion, fechaCorta, hms, puedeGuardar } from '../reglas';
import type { Dron, Fila } from '../tipos';
import { avisar, boton, campo, h, hoy, opciones } from '../ui';
import { franja } from './libro';

const distintos = (k: 'lugar' | 'actividad' | 'observaciones') => [...new Set([...app.datos.filas].reverse().map((f) => f[k].trim()).filter(Boolean))];
function dronesConocidos(): Pick<Dron, 'texto' | 'registro'>[] {
  const m = new Map<string, Pick<Dron, 'texto' | 'registro'>>();
  for (const x of [...app.datos.ajustes.drones, ...[...app.datos.filas].reverse().map((f) => ({ texto: f.dronTexto, registro: f.registro }))])
    if (x.texto.trim()) m.set(`${x.texto.trim()}|${x.registro.trim()}`, { texto: x.texto.trim(), registro: x.registro.trim() });
  return [...m.values()];
}

/** Formulario de una salida. `leer` devuelve la fila con lo escrito. */
function formulario(inicial: Fila, clave: string) {
  const base = JSON.stringify(inicial), previo = app.datos.borradores[clave];
  const recuperado = previo?.base === base;
  const f: Fila = structuredClone(recuperado ? previo.fila : inicial);
  const texto = (k: 'lugar' | 'dronTexto' | 'registro', extra = {}) => h('input', { type: 'text', value: f[k], ...extra });
  const area = (k: 'actividad' | 'observaciones') => h('textarea', { rows: 3, value: f[k] });
  const lugares = h('datalist', { id: 'lugares' }, distintos('lugar').map((v) => h('option', { value: v })));
  const lugar = texto('lugar', { list: 'lugares', autocomplete: 'off' }), dron = texto('dronTexto'), registro = texto('registro', { autocapitalize: 'characters', autocomplete: 'off' });
  const fecha = h('input', { type: 'date', value: f.fecha }), salida = h('input', { type: 'time', value: f.salida }), llegada = h('input', { type: 'time', value: f.llegada });
  const t = f.segundos === null ? null : hms(f.segundos);
  const num = (v: number | null | undefined) => h('input', { type: 'number', inputmode: 'numeric', min: '0', step: '1', value: v ?? '' });
  const hh = num(t?.h), mm = num(t?.m), ss = num(t?.s), ater = num(f.aterrizajes);
  const actividad = area('actividad'), observaciones = area('observaciones');
  const anteriores = (k: 'actividad' | 'observaciones', destino: HTMLTextAreaElement) => {
    const l = distintos(k);
    if (!l.length) return null;
    const s = h('select', { 'aria-label': `${k === 'actividad' ? 'Actividades' : 'Observaciones'} anteriores` }, h('option', { value: '' }, 'Usar un texto anterior…'), l.map((v) => h('option', { value: v }, v)));
    s.addEventListener('change', () => { if (s.value) destino.value = s.value; s.value = ''; });
    return s;
  };
  const conocidos = dronesConocidos();
  const elegir = h('select', { 'aria-label': 'Drones anotados antes' }, h('option', { value: '' }, 'Elegir un dron ya anotado…'), conocidos.map((x, i) => h('option', { value: String(i) }, `${x.texto} (${x.registro || 'sin registro'})`)));
  elegir.addEventListener('change', () => { const x = conocidos[Number(elegir.value)]; if (elegir.value && x) { dron.value = x.texto; registro.value = x.registro; } });
  const entero = (e: HTMLInputElement) => (e.value.trim() === '' ? null : Math.max(0, Math.round(Number(e.value))));

  const nodo = h('div', { clase: 'hoja' },
    opciones('Operador', [['personal', 'Personal'], ['servicio', `${app.datos.ajustes.nombreServicio} *`]], f.operador, (v) => { f.operador = v; }),
    campo('Lugar', lugar), lugares,
    boton('Es una misión, pasarlo a Actividad', () => {
      if (!lugar.value.trim()) return;
      actividad.value = [lugar.value.trim(), actividad.value.trim()].filter(Boolean).join(' - '); lugar.value = ''; lugar.focus();
    }, 'enlace'),
    h('div', { clase: 'tres' }, campo('Fecha', fecha), campo('Salida', salida), campo('Llegada', llegada)),
    h('fieldset', { clase: 'duracion' }, h('legend', {}, 'Tiempo de vuelo'), h('div', { clase: 'tres' }, campo('Horas', hh), campo('Minutos', mm), campo('Segundos', ss))),
    campo('Aterrizajes', ater),
    campo('Dron (categoría, marca, modelo)', dron), conocidos.length > 0 && elegir, campo('Registro o número de serie', registro),
    campo('Actividad y condiciones', actividad), anteriores('actividad', actividad), campo('Observaciones', observaciones), anteriores('observaciones', observaciones));
  const leer = (): Fila => {
    const p = [entero(hh), entero(mm), entero(ss)];
    const { duda: _d, ...resto } = f;
    return { ...resto, lugar: lugar.value.trim(), fecha: fecha.value, salida: salida.value.slice(0, 5), llegada: llegada.value.slice(0, 5), dronTexto: dron.value.trim(), registro: registro.value.trim(),
      segundos: p.every((x) => x === null) ? null : (p[0] ?? 0) * 3600 + (p[1] ?? 0) * 60 + (p[2] ?? 0), aterrizajes: entero(ater), actividad: actividad.value.trim(), observaciones: observaciones.value.trim() };
  };
  if (recuperado) nodo.prepend(h('p', { clase: 'nota' }, 'He recuperado lo que habías escrito sin guardar.'));
  // Lo escrito se guarda cifrado al dejar la pantalla o la app, por si se bloquea
  let tocado = false;
  const anotar = () => { tocado = true; };
  for (const e of ['input', 'change', 'click']) nodo.addEventListener(e, anotar);
  app.volcar = () => {
    if (!tocado) return;
    tocado = false;
    const fila = leer();
    app.cambiar((d) => { d.borradores[clave] = { base, fila }; }).catch(() => {});
  };
  const cerrar = () => { tocado = false; };
  return { nodo, leer, cerrar };
}
function comprobar(f: Fila): Fila {
  const falta = puedeGuardar(f);
  if (falta.length) throw new Error(`Falta: ${falta.join(', ')}.`);
  return f;
}

export function revisar(): HTMLElement {
  const { filas, avisos } = app.propuestas(), [fila] = filas, n = filas.length;
  if (!fila) return h('main', {}, h('h1', {}, 'Nada por revisar'), boton('Volver al libro', () => app.ir('libro'), 'principal'));
  const enLibro = new Set(app.datos.filas.flatMap((x) => x.vuelos.map((v) => v.id)));
  const nuevos = fila.vuelos.filter((v) => !enLibro.has(v.id)), ids = new Set(nuevos.map((v) => v.id));
  const form = formulario(fila, fila.id), carpeta = nuevos[0]?.carpeta;
  const seguir = () => app.ir(app.propuestas().filas.length ? 'revisar' : 'libro');
  return h('main', {}, h('h1', {}, 'Revisar salida'),
    h('p', { clase: 'cuenta' }, n === 1 ? 'Es la última.' : `Quedan ${n}.`),
    h('div', { clase: 'ficha' }, h('p', {}, h('strong', {}, fechaCorta(fila.fecha)), ` ${carpeta ?? 'Sin carpeta en AirData'}`), franja(fila),
      h('p', {}, `${fila.vuelos.length === 1 ? '1 vuelo' : `${fila.vuelos.length} vuelos`}, ${duracion(fila.segundos)} en el aire`)),
    avisos.filter((a) => a.filaId === fila.id).map((a) => h('p', { clase: 'nota' }, a.texto)), form.nodo,
    boton('Guardar en el libro', async () => {
      const f = comprobar(form.leer()), dv = fila.vuelos[0]?.dron;
      await app.cambiar((d) => {
        d.filas = aplicar(d.filas, f);
        d.pendientes = d.pendientes.filter((v) => !ids.has(v.id));
        delete d.borradores[fila.id];
        const conocido = d.ajustes.drones.find((x) => x.id === dv?.id);
        if (conocido) conocido.registro ||= f.registro;
        else if (dv) {
          d.ajustes.drones.push({ id: dv.id, modelo: dv.modelo || dv.nombre, texto: f.dronTexto, registro: f.registro });
        }
      });
      form.cerrar(); seguir(); avisar('Guardada en el libro');
    }, 'principal'),
    boton('No anotar', async () => {
      if (!confirm('Estos vuelos no se anotarán ni volverán a aparecer. ¿Continuar?')) return;
      await app.cambiar((d) => {
        d.ignorados.push(...ids);
        d.pendientes = d.pendientes.filter((v) => !ids.has(v.id));
        delete d.borradores[fila.id];
      });
      form.cerrar(); seguir();
    }), boton('Dejarlo para luego', () => app.ir('libro')));
}

export function editar(): HTMLElement {
  const previa = app.datos.filas.find((f) => f.id === app.fila);
  const a = app.datos.ajustes;
  const clave = previa ? `editar-${previa.id}` : 'nueva';
  const base: Fila = previa ?? { id: '', fecha: hoy(), lugar: '', salida: '', llegada: '', dronTexto: '', registro: '', aterrizajes: null, segundos: null, actividad: a.actividad, observaciones: a.observaciones, operador: null, vuelos: [], origen: 'manual' };
  const form = formulario(base, clave);
  return h('main', {}, h('h1', {}, previa ? 'Editar salida' : 'Añadir salida'), previa && previa.vuelos.length > 0 && h('div', { clase: 'ficha' }, franja(previa)), previa?.duda && h('p', { clase: 'nota' }, previa.duda), form.nodo,
    boton(previa ? 'Guardar cambios' : 'Guardar en el libro', async () => {
      const f = comprobar(form.leer());
      f.id ||= `m-${crypto.randomUUID()}`;
      await app.cambiar((d) => { d.filas = aplicar(d.filas, f); delete d.borradores[clave]; });
      form.cerrar(); app.ir('libro'); avisar('Guardada en el libro');
    }, 'principal'),
    previa?.duda && boton('Está bien así', async () => { await app.cambiar((d) => { delete d.filas.find((x) => x.id === previa.id)!.duda; }); app.ir('libro'); }),
    boton('Volver al libro', () => app.ir('libro')),
    previa && boton('Borrar del libro', async () => {
      if (!confirm(`¿Borrar la salida del ${fechaCorta(previa.fecha)} en ${previa.lugar || 'lugar sin anotar'}? No se puede deshacer.`)) return;
      await app.cambiar((d) => { d.filas = d.filas.filter((x) => x.id !== previa.id); delete d.borradores[clave]; });
      form.cerrar(); app.ir('libro'); avisar('Borrada');
    }, 'peligro'));
}
