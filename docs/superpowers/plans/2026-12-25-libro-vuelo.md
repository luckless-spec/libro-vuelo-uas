# Libro de vuelo UAS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Pasar los vuelos de AirData al libro de vuelo del piloto y exportarlo en su formato Excel, sin que los datos salgan del iPhone.

**Architecture:** Un favorito de Safari lee la lista y las fichas de AirData y deja un JSON en el portapapeles. Una web app instalable lo recibe, propone filas, las guarda cifradas en IndexedDB y rellena una plantilla Excel vacía. Las reglas son funciones puras, separadas de pantallas y almacenamiento.

**Tech Stack:** TypeScript, Vite, Vitest, ExcelJS, WebCrypto, IndexedDB, esbuild (favorito), Playwright preinstalado (pruebas completas), GitHub Pages.

**Spec:** docs/superpowers/specs/2026-12-25-libro-vuelo-design.md

## Global Constraints
- Interfaz en español; pantalla de referencia 390 x 844 (iPhone 13), Safari 16 o posterior.
- Ningún dato real en el repositorio, incluidas pruebas, mensajes de commit y capturas. El nombre del Servicio tampoco: se configura en el teléfono.
- CSP de la app: `default-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`. Sin recursos externos.
- El favorito solo hace peticiones GET al mismo origen, de una en una.
- Todos los vuelos cuentan, también los de segundos. Sin distinción día/noche en ningún sitio.
- Nada entra en el libro sin que el piloto pulse «Guardar en el libro».

## Review Focus
- Vuelo que cruza la medianoche: la llegada es menor que la salida; la fila lleva la fecha del despegue y no se marca como error (Tarea 2).
- Horas 12:xxAM y 12:xxPM: son 00:xx y 12:xx (Tarea 1).
- `*` seguido de espacios, o carpeta sin fecha delante: el operador y el lugar salen bien (Tarea 2).
- Pegar dos veces, o pegar texto ajeno o cortado: no duplica ni pierde nada y explica el problema (Tarea 2).
- iOS borra o niega el almacenamiento: la app lo dice y ofrece restaurar una copia; nunca muestra un libro vacío como normal (Tarea 4).

## Tipos compartidos (`src/tipos.ts`)
```ts
export type Operador = 'personal' | 'servicio';
export interface Vuelo { id: string; carpeta: string | null; salida: string /* 'YYYY-MM-DDTHH:mm' local */; segundos: number; modelo: string }
export interface Lote { formato: 'libro-vuelo'; version: 1; vuelos: Vuelo[]; fallos: string[] }
export interface Dron { modelo: string; texto: string; registro: string }
export interface Fila { id: string; fecha: string; lugar: string; salida: string; llegada: string; dronTexto: string; registro: string; aterrizajes: number; segundos: number; actividad: string; observaciones: string; operador: Operador | null; vuelos: string[]; origen: 'airdata' | 'historico' | 'manual' }
export interface Ajustes { nombre: string; direccion: string; licencia: string; numeros: Record<Operador, string>; nombreServicio: string; drones: Dron[]; actividad: string; observaciones: string }
```

---

### Task 0: Diagnóstico (hecho; pendiente del resultado del piloto)
**Files:** `boton/diagnostico.js`, `boton/construir.mjs`, `tests/diagnostico.mjs`
- [x] Favorito que copia la estructura de la página con el texto tapado, probado con una página inventada.
- [x] Diagnóstico 1: el favorito y `fetch` al mismo origen funcionan. La descarga de `/flight/ID` trae la tabla `#item_list_dt` (30 filas `tr.init_tr` de 14 celdas), pero no la duración ni el dron, que se cargan aparte.
- [x] Diagnóstico 2: averiguar qué petición trae la ficha, qué hay en las 14 celdas y cómo se pasa de página.
- [x] **Decisión:** si `DESCARGA` contiene duración y modelo, la Tarea 1 usa `fetch`. Si solo los contiene `PAGINA`, abre cada vuelo en la propia página y espera a que cambie. Si el favorito no se ejecuta, se prueba el mismo código como Atajo de iOS. Si nada funciona, parar y volver al piloto.

### Task 1: Botón «Pasar al libro»
**Files:** Create `boton/leer.js`, `boton/pasar.js`, `tests/fixtures/airdata.html` (estructura según el diagnóstico, datos inventados), `tests/leer.test.ts`, `tests/pasar.mjs`. Modify `boton/construir.mjs`.

**Interfaces — Produces:** `leerFecha(t: string): string`, `leerDuracion(t: string): number`, `leerLista(doc: Document): {id, carpeta, salida, url}[]`, `leerFicha(doc: Document): {segundos, modelo}`; un `Lote` en el portapapeles.
- [x] Pruebas que fallan:
```ts
expect(leerFecha('Dec 1st, 2026 10:59AM')).toBe('2026-12-01T10:59');
expect(leerFecha('Jan 2nd, 2030 12:05AM')).toBe('2030-01-02T00:05');
expect(leerFecha('Jan 2nd, 2030 12:05PM')).toBe('2030-01-02T12:05');
expect(leerDuracion('00m 04s')).toBe(4);
expect(leerDuracion('1h 02m 03s')).toBe(3723);
expect(() => leerDuracion('--')).toThrow();
```
- [x] Implementar; `npx vitest run tests/leer.test.ts` en verde.
- [x] Prueba en navegador: fecha «desde», dos páginas de lista, progreso, una ficha con error (aparece en `fallos` y en pantalla, el resto se copia) y página irreconocible («No reconozco esta página de AirData», no copia nada).
- [x] Implementar `pasar.js`; `node tests/pasar.mjs` termina en `OK`. Commit.

### Task 2: Reglas del libro
**Files:** Create `package.json` (Vite, Vitest, TypeScript), `src/tipos.ts`, `src/reglas.ts`, `tests/reglas.test.ts`

**Interfaces — Produces:** `leerLote(texto: string): Lote`, `leerCarpeta(n: string | null): {lugar: string; operador: Operador | null}`, `proponer(vuelos: Vuelo[], libro: Fila[], a: Ajustes): {filas: Fila[]; repetidos: number; avisos: {filaId: string; texto: string}[]}`, `puedeGuardar(f: Fila): string[]` (campos que faltan)
- [x] Pruebas que fallan, con estas afirmaciones:
```ts
expect(leerCarpeta('20300115 - Laguna* ')).toEqual({ lugar: 'Laguna', operador: 'servicio' });
expect(leerCarpeta('20300115-18 - Laguna')).toEqual({ lugar: 'Laguna', operador: 'personal' });
expect(leerCarpeta('Laguna*')).toEqual({ lugar: 'Laguna', operador: 'servicio' });
expect(leerCarpeta(null)).toEqual({ lugar: '', operador: null });
```
  - 09:18 (600 s), 09:38 (900 s), 10:39 (300 s), 10:59 (4 s) → una fila, salida `09:18`, llegada `10:59`, 4 aterrizajes, 1804 s.
  - Misma carpeta en dos días → dos filas; misma carpeta y día con dos modelos → dos filas.
  - Salida 23:50 con 1200 s → llegada `00:10`, fecha del despegue, sin aviso.
  - Segunda pasada con los mismos vuelos → 0 filas y `repetidos` igual al total.
  - Fila histórica el mismo día → aviso. Modelo sin asociar → aviso y `registro` vacío.
  - `leerLote('hola')` y un JSON cortado lanzan «Esto no son vuelos copiados con el botón».
  - Sin lugar u operador, `puedeGuardar` los devuelve.
- [x] Implementar; `npx vitest run` en verde. Commit.

### Task 3: Excel e histórico
**Files:** Create `herramientas/hacer_plantilla.py` (se ejecuta en local con el original, que nunca entra en el repositorio), `plantilla/plantilla-vacia.xlsx`, `src/excel.ts`, `tests/excel.test.ts`

**Interfaces — Consumes:** tipos. **Produces:** `exportar(filas: Fila[], a: Ajustes, filtro: {operador: Operador | 'todo'; desde?: string; hasta?: string}): Promise<Uint8Array>`, `importarHistorico(b: ArrayBuffer): Promise<{filas: Fila[]; ajustes: Partial<Ajustes>; dudas: {fila: number; texto: string}[]}>`
- [x] La herramienta vacía los datos, une Aterrizajes en la columna J, quita la K, y desplaza celdas combinadas, anchos y fórmulas. También limpia autor y metadatos.
- [x] Pruebas que fallan: la plantilla no contiene ningún valor en la zona de datos ni en la portada; 3 filas y 80 filas conservan estilos, y los totales suman exactamente las filas escritas; una suma de 3723 s se escribe 1 h, 2 min, 3 s en «Tiempo de vuelo» y en «Piloto al mando»; no aparecen «DÍA» ni «NOCHE»; filtro Servicio → portada con ese número y solo sus filas; «todo» → número personal y Observaciones empieza por `Operador: `; filas por fecha y hora; un texto que empieza por `=` se guarda como texto.
- [x] Pruebas del histórico con un libro inventado: año 2923, orden roto, 55 min en una franja de 51, fila casi vacía y llegada muy anterior a la salida aparecen en `dudas`, sin que cambie ningún valor; día + noche se suman.
- [x] Implementar; `npx vitest run` en verde.
- [x] En local, cargar el Excel real y exportarlo, y comparar estructura y estilos con el original. Resultado fuera del repositorio. Commit.

### Task 4: Almacén cifrado y copias
**Files:** Create `src/almacen.ts`, `tests/almacen.test.ts`

**Interfaces — Produces:** `estado(): Promise<'nuevo' | 'bloqueado' | 'sin-almacen'>`, `crear(codigo: string)`, `abrir(codigo: string): Promise<Datos>`, `guardar(d: Datos)`, `bloquear()`, `copia(contrasena: string): Promise<Uint8Array>`, `restaurar(b: Uint8Array, contrasena: string): Promise<Datos>`, con `Datos = {filas: Fila[]; ajustes: Ajustes; ultimaCopia: string | null}`
- [x] Pruebas que fallan: ida y vuelta; código erróneo lanza «Código incorrecto» sin tocar los datos; lo guardado no contiene un lugar de prueba en claro; copia restaurada en un almacén vacío; copia alterada rechazada; código de menos de 6 caracteres rechazado; IndexedDB no disponible → `sin-almacen`.
- [x] Implementar con PBKDF2-SHA-256 (600 000 iteraciones), AES-GCM de 256 bits, sal e IV aleatorios y `navigator.storage.persist()`. En verde. Commit.

### Task 5: Pantallas
**Files:** Create `index.html`, `src/main.ts`, `src/pantallas/{acceso,libro,pegar,revisar,excel,ajustes}.ts`, `src/estilo.css`, `public/manifest.webmanifest`, `public/sw.js`, iconos, `tests/app.mjs`

**Interfaces — Consumes:** Tareas 2, 3 y 4, con sus firmas exactas.
- [x] Usar la skill frontend-design para el aspecto.
- [x] Prueba completa que falla, a 390 x 844: crear código → ajustes → cargar histórico → confirmar operadores → pegar lote → corregir lugar → cambiar operador → guardar → exportar Servicio → bloquear → abrir. Además: añadir salida a mano; editar y borrar con confirmación; aviso de copia a los 30 días; en «nuevo», ofrecer «Restaurar una copia» junto a «Empezar»; funcionamiento sin red; ninguna petición a otro origen.
- [x] Implementar. Exportar con `navigator.share` y, si no existe, descarga. Bloquear al pasar a segundo plano. `node tests/app.mjs` termina en `OK`. Commit.

### Task 6: Publicación
**Files:** Create `herramientas/sin-datos.mjs`, `tests/sin-datos.test.ts`, `.github/workflows/publicar.yml`, `README.md`
- [x] Prueba que falla: `sin-datos` rechaza cualquier `.xlsx` distinto de la plantilla y textos con forma de operador (`ESP` + 13 alfanuméricos), licencia (`ESP-RP-` + cifras) o serie DJI (`1581` + 10 o más alfanuméricos). Acepta el repositorio actual.
- [x] Implementar. El flujo ejecuta `sin-datos`, las pruebas y la compilación antes de publicar en Pages.
- [x] README: instalación en el iPhone, favorito, copias y límites conocidos.
- [x] El piloto prueba en su iPhone: instalar, histórico, una importación real y exportación. Corregir lo que salga.

## Decisiones tomadas durante la ejecución

- El Excel se escribe con fflate sobre el XML de la plantilla, no con ExcelJS: pesa menos y conserva el formato exacto.
- El botón pide las fichas a `/flight_main` reutilizando los parámetros de la propia página (diagnóstico 2).
- El dron se reconoce por su identificador interno de AirData. Cada fila guarda sus vuelos completos.
- Las salidas por revisar se guardan cifradas; la app se bloquea tras 60 segundos en segundo plano.
- Los vuelos que llegan tarde actualizan la salida existente. Los cambios hechos en AirData solo se avisan.
- Pendiente de comprobar: el botón definitivo y la app en un iPhone real.

## Revisión independiente

Corregidos los hallazgos críticos e importantes (`tests/revision.test.ts` y los dos recorridos). Los vuelos sin revisar se guardan sueltos y las salidas se proponen siempre sobre el libro actual.
Aplazado: el aviso de cambios en AirData no dice qué cambió ni detecta un cambio de dron; no hay control de datos antes de subir (actúa al recibir la subida).
