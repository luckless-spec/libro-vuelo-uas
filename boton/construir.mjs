import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
const r = await build({ entryPoints: ['boton/diagnostico.js'], minify: true, write: false, target: 'safari16', charset: 'ascii' });
const url = 'javascript:' + encodeURIComponent(r.outputFiles[0].text.trim()).replace(/%(2C|3A|3B|3D|40|24|2F|2B)/g, (m) => decodeURIComponent(m));
mkdirSync('dist', { recursive: true });
writeFileSync('dist/diagnostico.txt', url);
console.log(url.length, 'caracteres');
