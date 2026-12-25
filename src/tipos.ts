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
  observaciones: string;
  operador: Operador | null;
  vuelos: Vuelo[];
  origen: 'airdata' | 'historico' | 'manual';
  /** Algo que conviene comprobar; se quita al guardar la fila */
  duda?: string;
}
/** Salida leída de AirData que espera el visto bueno del piloto */
export interface Pendiente { fila: Fila; avisos: string[] }
export interface Ajustes {
  nombre: string;
  direccion: string;
  licencia: string;
  numeros: Record<Operador, string>;
  nombreServicio: string;
  drones: Dron[];
  actividad: string;
  observaciones: string;
}
export interface Datos {
  filas: Fila[];
  pendientes: Pendiente[];
  ignorados: string[];
  ajustes: Ajustes;
  ultimaCopia: string | null;
}
export const ajustesVacios = (): Ajustes => ({
  nombre: '', direccion: '', licencia: '', numeros: { personal: '', servicio: '' }, nombreServicio: 'Servicio', drones: [], actividad: '', observaciones: '',
});
export const datosVacios = (): Datos => ({ filas: [], pendientes: [], ignorados: [], ajustes: ajustesVacios(), ultimaCopia: null });
