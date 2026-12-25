import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';
const r = await build({ entryPoints: ['boton/pasar.js'], bundle: true, format: 'iife', minify: true, write: false, target: 'safari16', charset: 'ascii' });
const url = 'javascript:' + encodeURIComponent(r.outputFiles[0].text.trim()).replace(/%(2C|3A|3B|3D|40|24|2F|2B)/g, (m) => decodeURIComponent(m));
writeFileSync('src/boton.txt', url);
console.log('Botón:', url.length, 'caracteres');
