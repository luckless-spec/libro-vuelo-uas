export type Operador = 'personal' | 'servicio';
export interface DronVuelo { id: string; nombre: string; modelo: string }
export interface Vuelo {
  id: string;
  carpeta: string | null;
  /** Hora local, 'YYYY-MM-DDTHH:mm' */
  salida: string;
  segundos: number;
  dron: DronVuelo;
}
export interface Lote { formato: 'libro-vuelo'; version: 1; vuelos: Vuelo[]; fallos: string[] }
/** Un dron de AirData y cómo se escribe en el libro */
export interface Dron { id: string; modelo: string; texto: string; registro: string }
export interface Fila {
  id: string;
  fecha: string; // 'YYYY-MM-DD'
  lugar: string;
  salida: string; // 'HH:mm'
  llegada: string;
  dronTexto: string;
  registro: string;
  aterrizajes: number | null;
  segundos: number | null;
  actividad: string;
  /** Categoría elegida en el selector; si falta, se deduce del texto de actividad */
  categoria?: string;
  observaciones: string;
  operador: Operador | null;
  vuelos: Vuelo[];
  origen: 'airdata' | 'historico' | 'manual';
  /** Algo que conviene comprobar; se quita al guardar la fila */
  duda?: string;
}
/** Lo escrito en un formulario sin guardar. `base` es la fila de la que partía. */
export interface Borrador { base: string; fila: Fila }
export interface Ajustes {
  nombre: string;
  direccion: string;
  licencia: string;
  numeros: Record<Operador, string>;
  nombreServicio: string;
  drones: Dron[];
  actividad: string;
  categoria?: string;
  observaciones: string;
}
export interface Datos {
  filas: Fila[];
  /** Vuelos recibidos sin revisar; las salidas se proponen siempre sobre el libro actual */
  pendientes: Vuelo[];
  ignorados: string[];
  ajustes: Ajustes;
  ultimaCopia: string | null;
  borradores: Record<string, Borrador>;
  /** Avisos de la última lectura, hasta que el piloto los dé por vistos */
  avisos: string[];
}
export const ajustesVacios = (): Ajustes => ({
  nombre: '', direccion: '', licencia: '', numeros: { personal: '', servicio: '' }, nombreServicio: 'Servicio', drones: [], actividad: '', observaciones: '',
});
export const datosVacios = (): Datos => ({ filas: [], pendientes: [], ignorados: [], ajustes: ajustesVacios(), ultimaCopia: null, borradores: {}, avisos: [] });
