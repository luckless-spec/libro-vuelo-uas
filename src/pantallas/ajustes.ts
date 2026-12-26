import { Almacen } from '../almacen';
import { app } from '../app';
import textoBoton from '../boton.txt?raw';
import { importarHistorico, juntarHistorico } from '../excel';
import { duracion, fechaCorta, ordenar } from '../reglas';
import { selectorActividad } from './actividad';
import type { Fila } from '../tipos';
import { avisar, boton, campo, elegirArchivo, entregar, h, hoy, pagina } from '../ui';

export async function cargarExcel(b: Uint8Array): Promise<void> {
  const r = await importarHistorico(b);
  let nuevas: Fila[] = [];
  await app.cambiar((d) => {
    nuevas = juntarHistorico(d.filas, r);
    d.filas = ordenar([...d.filas, ...nuevas]);
    const a = d.ajustes, n = r.ajustes;
    a.nombre ||= n.nombre ?? ''; a.licencia ||= n.licencia ?? ''; a.direccion ||= n.direccion ?? ''; a.numeros.personal ||= n.numeros?.personal ?? ''; a.actividad ||= n.actividad ?? ''; a.observaciones ||= n.observaciones ?? '';
  });
  const dudas = nuevas.filter((f) => f.duda).length;
  app.ir(nuevas.length ? 'operadores' : 'libro');
  avisar([`${nuevas.length} salidas cargadas.`, r.filas.length > nuevas.length && `${r.filas.length - nuevas.length} ya estaban.`, dudas && `${dudas} con algo que comprobar.`].filter(Boolean).join(' '));
}

export function operadores(): HTMLElement {
  const marcas = ordenar(app.datos.filas).filter((f) => f.origen === 'historico').map((f) => ({ f, c: h('input', { type: 'checkbox', checked: f.operador === 'servicio' }) }));
  const s = app.datos.ajustes.nombreServicio;
  return pagina('¿Cuáles fueron del Servicio?', [], h('p', {}, `Tu Excel no lo indica. Marca las salidas que hiciste con el número de operador de ${s}; el resto quedan como personales.`),
    h('ul', { clase: 'marcar' }, marcas.map(({ f, c }) => h('li', {}, h('label', {}, c, h('span', { clase: 'datos' }, h('span', { clase: 'lugar' }, f.lugar || 'Sin lugar'), h('small', {}, `${fechaCorta(f.fecha)}, ${duracion(f.segundos)}`)))))),
    boton('Guardar operadores', async () => {
      await app.cambiar((d) => { for (const { f, c } of marcas) d.filas.find((x) => x.id === f.id)!.operador = c.checked ? 'servicio' : 'personal'; });
      app.ir('libro'); avisar('Operadores guardados');
    }, 'principal'));
}

export function ajustes(): HTMLElement {
  const a = app.datos.ajustes, cuerpo: HTMLElement[] = [];
  const seccion = (id: string, titulo: string, ...hijos: Parameters<typeof h>[2][]) => cuerpo.push(h('details', { open: app.seccion === id, clase: 'seccion', id: 's-' + id }, h('summary', {}, titulo), h('div', {}, ...hijos)));
  const caja = (v: string, extra = {}) => h('input', { type: 'text', value: v, autocomplete: 'off', ...extra });
  const guardado = () => { app.pintar(); avisar('Guardado'); };

  const nombre = caja(a.nombre), licencia = caja(a.licencia, { autocapitalize: 'characters' }), direccion = h('textarea', { rows: 2, value: a.direccion }), per = caja(a.numeros.personal, { autocapitalize: 'off' }), ser = caja(a.numeros.servicio, { autocapitalize: 'off' }), nser = caja(a.nombreServicio);
  seccion('datos', 'Mis datos y números de operador', h('p', {}, 'Solo se guardan aquí, cifrados. Aparecen en la portada del Excel.'), campo('Nombre y apellidos', nombre), campo('Dirección', direccion), campo('Licencia de piloto', licencia), campo('Mi número de operador', per),
    campo('Nombre del Servicio', nser, 'Así se llamará en la app y en Observaciones cuando exportes todo junto.'), campo('Número de operador del Servicio', ser),
    boton('Guardar datos', async () => {
      await app.cambiar((d) => { Object.assign(d.ajustes, { nombre: nombre.value.trim(), direccion: direccion.value.trim(), licencia: licencia.value.trim(), numeros: { personal: per.value.trim(), servicio: ser.value.trim() }, nombreServicio: nser.value.trim() || 'Servicio' }); });
      app.seccion = 'datos'; guardado();
    }, 'principal'));

  const act = selectorActividad({ actividad: a.actividad, categoria: a.categoria, origen: 'historico' }), obs = h('textarea', { rows: 3, value: a.observaciones });
  seccion('textos', 'Textos habituales', h('p', {}, 'Se proponen en cada salida nueva.'), act.nodo, campo('Observaciones', obs),
    boton('Guardar textos', async () => { await app.cambiar((d) => { const x = act.leer(); d.ajustes.actividad = x.actividad; d.ajustes.categoria = x.categoria; d.ajustes.observaciones = obs.value.trim(); }); app.seccion = 'textos'; guardado(); }, 'principal'));

  const drones = a.drones.map((x) => ({ x, t: caja(x.texto), r: caja(x.registro, { autocapitalize: 'characters' }) }));
  seccion('drones', 'Drones', h('p', {}, drones.length ? 'Así se escriben en el libro los drones que llegan de AirData. Cambiarlo no toca las salidas ya guardadas.' : 'Aparecerán aquí cuando guardes tus primeros vuelos de AirData.'),
    drones.map(({ x, t, r }) => h('fieldset', {}, h('legend', {}, x.modelo || 'Dron'), campo('Categoría, marca, modelo', t), campo('Registro', r))),
    drones.length > 0 && boton('Guardar drones', async () => { await app.cambiar((d) => { d.ajustes.drones = drones.map(({ x, t, r }) => ({ ...x, texto: t.value.trim(), registro: r.value.trim() })); }); app.seccion = 'drones'; guardado(); }, 'principal'));

  seccion('boton', 'Botón de AirData', h('ol', {}, h('li', {}, 'Toca «Copiar el botón».'), h('li', {}, 'En Safari, añade cualquier página a Favoritos con el nombre «Pasar al libro».'), h('li', {}, 'En tus favoritos, mantenlo pulsado, elige Editar, borra la dirección y pega.'), h('li', {}, 'Para usarlo: abre tu lista de vuelos en AirData y toca el favorito en esa misma pestaña.')),
    boton('Copiar el botón', async (b) => { await navigator.clipboard.writeText(textoBoton); b.textContent = 'Copiado'; }, 'principal'),
    app.datos.ignorados.length > 0 && boton('Recuperar los vuelos no anotados', async () => { await app.cambiar((d) => { d.ignorados = []; }); app.pintar(); avisar('Vuelve a pasarlos desde AirData y aparecerán para revisar.'); }));

  const c1 = h('input', { type: 'password', autocomplete: 'new-password' }), c2 = h('input', { type: 'password', autocomplete: 'new-password' }), lista = h('div');
  seccion('copia', 'Copia de seguridad', h('p', {}, app.datos.ultimaCopia ? `Última copia: ${fechaCorta(app.datos.ultimaCopia)}.` : 'Aún no has hecho ninguna.'), h('p', {}, 'Es un archivo cifrado. Guárdalo en Archivos o en iCloud y recuerda su contraseña: sin ella no se puede abrir.'), campo('Contraseña de la copia (mínimo 8 caracteres)', c1), campo('Repite la contraseña', c2),
    boton('Preparar copia', async () => {
      if (c1.value !== c2.value) throw new Error('Las dos contraseñas no coinciden.');
      const fecha = hoy(), b = await Almacen.copia({ ...app.datos, ultimaCopia: fecha }, c1.value);
      const e = entregar(new File([b], `Libro_de_vuelo_copia_${fecha}.json`, { type: 'application/json' }), 'Guardar copia');
      lista.replaceChildren(h('p', {}, 'La copia está lista. Guárdala y confirma que la tienes.'), e,
        boton('Ya la tengo guardada', async () => { await app.cambiar((d) => { d.ultimaCopia = fecha; }); app.seccion = 'copia'; guardado(); }));
    }, 'principal'), lista);

  seccion('historico', 'Cargar un libro en Excel', h('p', {}, 'Lee tu libro de vuelo actual y añade sus salidas. No cambia ningún dato: te señala las filas que parecen tener un error.'),
    boton('Elegir archivo Excel', async () => { const f = await elegirArchivo('.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); if (f) await cargarExcel(new Uint8Array(await f.arrayBuffer())); }, 'principal'),
    app.datos.filas.some((f) => f.origen === 'historico') && boton('Elegir cuáles fueron del Servicio', () => app.ir('operadores')));

  const n1 = h('input', { type: 'password', autocomplete: 'new-password' }), n2 = h('input', { type: 'password', autocomplete: 'new-password' });
  seccion('codigo', 'Cambiar el código de acceso', campo('Código nuevo', n1), campo('Repite el código', n2), boton('Cambiar código', async () => {
    if (n1.value !== n2.value) throw new Error('Los dos códigos no coinciden.');
    await app.cambiarCodigo(n1.value); app.seccion = ''; guardado();
  }, 'principal'));
  return pagina('Ajustes', [], h('div', { clase: 'secciones' }, cuerpo), boton('Bloquear ahora', () => app.bloquear(), 'borde'));
}
