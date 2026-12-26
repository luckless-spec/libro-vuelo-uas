import { Almacen } from './almacen';
import { vistaVacia } from './filtros';
import { proponer } from './reglas';
import { datosVacios, type Datos } from './tipos';

export type Pantalla = 'acceso' | 'libro' | 'horas' | 'pegar' | 'traer' | 'revisar' | 'editar' | 'operadores' | 'excel' | 'ajustes';
/** El libro se bloqueó mientras se esperaba: no hay que mostrar nada más */
export class Bloqueado extends Error { override name = 'Bloqueado'; constructor() { super('El libro está bloqueado.'); } }

let cola: Promise<unknown> = Promise.resolve();
let abierto = false;
/** Estado vivo de la app. Las pantallas cambian los datos solo con `cambiar`. */
export const app = {
  almacen: new Almacen(),
  datos: datosVacios() as Datos,
  pantalla: 'acceso' as Pantalla,
  /** id de la fila en edición; null si es nueva */
  fila: null as string | null,
  filtro: 'todo' as 'todo' | 'personal' | 'servicio',
  /** Filtros del libro, salida desplegada y salida a la que volver después de corregirla */
  vista: vistaVacia(), abierta: '', volverA: '',
  seccion: '' as string,
  pintar: (): void | Promise<void> => {},
  /** Guarda ya lo escrito en el formulario abierto */
  volcar: null as (() => void) | null,
  /** Salidas propuestas con los vuelos sin revisar, siempre sobre el libro actual */
  propuestas: () => proponer(app.datos.pendientes, app.datos.filas, app.datos.ajustes, app.datos.ignorados),
  ir(p: Pantalla, fila: string | null = null) {
    if (!abierto && p !== 'acceso') return;
    app.volcar?.(); app.volcar = null;
    app.pantalla = p; app.fila = fila; app.pintar(); window.scrollTo(0, 0);
  },
  /** Todo lo que lee o escribe el libro pasa por aquí, de uno en uno */
  enCola<T>(f: () => Promise<T>): Promise<T> {
    const p = cola.then(f, f);
    cola = p.catch(() => undefined);
    return p;
  },
  entrar(d: Datos) { abierto = true; app.datos = d; },
  /** Aplica el cambio a una copia, lo guarda cifrado y solo entonces lo muestra */
  async cambiar(f: (d: Datos) => void) {
    if (!abierto) throw new Bloqueado();
    await app.enCola(async () => {
      const d = structuredClone(app.datos);
      f(d);
      await app.almacen.guardar(d);
      app.datos = d;
    });
    if (!abierto) throw new Bloqueado();
  },
  async cambiarCodigo(codigo: string) {
    if (!abierto) throw new Bloqueado();
    await app.enCola(() => app.almacen.cambiarCodigo(codigo, app.datos));
    if (!abierto) throw new Bloqueado();
  },
  /** Tapa el libro al momento; la clave y los datos se borran cuando acaba lo que se esté guardando */
  bloquear() {
    if (!abierto) return;
    app.volcar?.(); app.volcar = null;
    abierto = false;
    app.vista = vistaVacia(); app.abierta = app.volverA = ''; app.filtro = 'todo';
    void app.enCola(async () => { app.almacen.bloquear(); app.datos = datosVacios(); });
    app.ir('acceso');
  },
};
