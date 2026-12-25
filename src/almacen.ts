import type { Datos } from './tipos';

const ITERACIONES = 600_000;
const MARCA = 'lv-creado';
interface Sobre { rev?: number; sal: Uint8Array<ArrayBuffer>; iv: Uint8Array<ArrayBuffer>; iteraciones: number; cifrado: ArrayBuffer }

async function derivar(codigo: string, sal: Uint8Array<ArrayBuffer>, iteraciones: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(codigo.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iteraciones }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const azar = (n: number) => crypto.getRandomValues(new Uint8Array(n));
async function cifrar(d: Datos, clave: CryptoKey, sal: Uint8Array<ArrayBuffer>): Promise<Sobre> {
  const iv = azar(12);
  return { sal, iv, iteraciones: ITERACIONES, cifrado: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, clave, new TextEncoder().encode(JSON.stringify(d))) };
}
async function descifrar(s: Sobre, clave: CryptoKey): Promise<Datos> {
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: s.iv }, clave, s.cifrado)));
}
const a64 = (b: Uint8Array) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
const de64 = (t: string) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

function conectar(): Promise<IDBDatabase> {
  return new Promise((ok, mal) => {
    const r = indexedDB.open('libro-vuelo', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('datos');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  });
}
async function leer(): Promise<Sobre | undefined> {
  const db = await conectar();
  try {
    return await new Promise((ok, mal) => { const q = db.transaction('datos').objectStore('datos').get('libro'); q.onsuccess = () => ok(q.result); q.onerror = () => mal(q.error); });
  } finally { db.close(); }
}
/** Escribe solo si lo guardado sigue siendo la revisión `esperada` (0 = nada guardado; null = da igual) */
async function escribir(s: Sobre, esperada: number | null): Promise<number> {
  const db = await conectar();
  try {
    return await new Promise((ok, mal) => {
      const t = db.transaction('datos', 'readwrite'), o = t.objectStore('datos'), q = o.get('libro');
      let rev = 0, choque = false;
      q.onsuccess = () => {
        const actual = q.result ? (q.result.rev ?? 1) : 0;
        if (esperada !== null && actual !== esperada) { choque = true; t.abort(); return; }
        rev = actual + 1; o.put({ ...s, rev }, 'libro');
      };
      t.oncomplete = () => ok(rev);
      t.onerror = t.onabort = () => mal(choque ? new Error(esperada === 0 ? 'Ya hay un libro guardado en este iPhone. Cierra la app y vuelve a abrirla.' : 'El libro se ha cambiado en otra ventana. Cierra esta, vuelve a abrir la app y repite el último cambio.') : t.error);
    });
  } finally { db.close(); }
}
const marcado = () => { try { return localStorage.getItem(MARCA) === '1'; } catch { return false; } };

export class Almacen {
  #clave: CryptoKey | null = null;
  #sal: Uint8Array<ArrayBuffer> | null = null;
  #rev = 0;
  #cola: Promise<unknown> = Promise.resolve();

  async estado(): Promise<'nuevo' | 'bloqueado' | 'perdido' | 'sin-almacen'> {
    try { return (await leer()) ? 'bloqueado' : marcado() ? 'perdido' : 'nuevo'; } catch { return 'sin-almacen'; }
  }
  async crear(codigo: string, d: Datos): Promise<void> {
    this.#rev = 0;
    await this.cambiarCodigo(codigo, d);
    try { localStorage.setItem(MARCA, '1'); } catch { /* solo sirve para avisar de una pérdida */ }
    await navigator.storage?.persist?.().catch(() => false);
  }
  /** Sustituye todo lo guardado: restaurar una copia o empezar de cero */
  async reemplazar(codigo: string, d: Datos): Promise<void> { await this.cambiarCodigo(codigo, d, true); }
  async cambiarCodigo(codigo: string, d: Datos, forzar = false): Promise<void> {
    if (codigo.length < 6) throw new Error('El código debe tener al menos 6 caracteres.');
    const sal = azar(16), clave = await derivar(codigo, sal, ITERACIONES);
    await this.#encolar(async () => { this.#rev = await escribir(await cifrar(d, clave, sal), forzar ? null : this.#rev); this.#clave = clave; this.#sal = sal; });
  }
  async abrir(codigo: string): Promise<Datos> {
    const s = await leer();
    if (!s) throw new Error('No encuentro tus datos en este iPhone.');
    const clave = await derivar(codigo, s.sal, s.iteraciones);
    let d: Datos;
    try { d = await descifrar(s, clave); } catch { throw new Error('Código incorrecto'); }
    this.#clave = clave; this.#sal = s.sal; this.#rev = s.rev ?? 1;
    return d;
  }
  async guardar(d: Datos): Promise<void> {
    const clave = this.#clave, sal = this.#sal, foto = structuredClone(d);
    if (!clave || !sal) throw new Error('El libro está bloqueado.');
    await this.#encolar(async () => { this.#rev = await escribir(await cifrar(foto, clave, sal), this.#rev); });
  }
  bloquear(): void { this.#clave = null; this.#sal = null; }
  #encolar<T>(f: () => Promise<T>): Promise<T> {
    const p = this.#cola.then(f, f);
    this.#cola = p.catch(() => undefined);
    return p;
  }

  static async copia(d: Datos, contrasena: string): Promise<Uint8Array<ArrayBuffer>> {
    if (contrasena.length < 8) throw new Error('La contraseña de la copia debe tener al menos 8 caracteres.');
    const sal = azar(16), s = await cifrar(d, await derivar(contrasena, sal, ITERACIONES), sal);
    return new TextEncoder().encode(JSON.stringify({ formato: 'libro-vuelo-copia', version: 1, iteraciones: s.iteraciones, sal: a64(s.sal), iv: a64(s.iv), cifrado: a64(new Uint8Array(s.cifrado)) }));
  }
  static async restaurar(b: Uint8Array, contrasena: string): Promise<Datos> {
    let s: Sobre;
    try {
      const j = JSON.parse(new TextDecoder().decode(b));
      if (j.formato !== 'libro-vuelo-copia' || j.version !== 1 || !(j.iteraciones <= 5_000_000)) throw 0;
      s = { iteraciones: j.iteraciones, sal: de64(j.sal), iv: de64(j.iv), cifrado: de64(j.cifrado).buffer };
    } catch { throw new Error('Este archivo no es una copia de Libro de vuelo.'); }
    try { return await descifrar(s, await derivar(contrasena, s.sal, s.iteraciones)); } catch { throw new Error('La contraseña no es correcta o la copia está dañada.'); }
  }
}
