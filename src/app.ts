import { Almacen } from './almacen';
import { datosVacios, type Datos } from './tipos';

export type Pantalla = 'acceso' | 'libro' | 'pegar' | 'revisar' | 'editar' | 'operadores' | 'excel' | 'ajustes';
/** Estado vivo de la app. Las pantallas cambian los datos solo con `cambiar`. */
export const app = {
  almacen: new Almacen(),
  datos: datosVacios() as Datos,
  pantalla: 'acceso' as Pantalla,
  /** id de la fila en edición; null si es nueva */
  fila: null as string | null,
  filtro: 'todo' as 'todo' | 'personal' | 'servicio',
  seccion: '' as string,
  pintar: () => {},
  ir(p: Pantalla, fila: string | null = null) { app.pantalla = p; app.fila = fila; app.pintar(); window.scrollTo(0, 0); },
  /** Aplica el cambio a una copia, lo guarda cifrado y solo entonces lo muestra */
  async cambiar(f: (d: Datos) => void) {
    const d = structuredClone(app.datos);
    f(d);
    await app.almacen.guardar(d);
    app.datos = d;
  },
};
