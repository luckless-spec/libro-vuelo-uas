// Genera dist/sw.js: guarda la app completa para abrirla sin conexión
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
const listar = (d) => readdirSync(d).flatMap((f) => (statSync(`${d}/${f}`).isDirectory() ? listar(`${d}/${f}`) : [`${d}/${f}`]));
const archivos = listar('dist').filter((f) => f !== 'dist/sw.js').sort();
const v = createHash('sha256'); for (const f of archivos) v.update(f).update(readFileSync(f));
writeFileSync('dist/sw.js', `const V='lv-${v.digest('hex').slice(0, 12)}',A=${JSON.stringify(['./', ...archivos.map((f) => './' + f.slice(5))])};
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(A.map(u=>new Request(u,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('lv-')&&x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
`);
console.log('sw.js:', archivos.length, 'archivos');
