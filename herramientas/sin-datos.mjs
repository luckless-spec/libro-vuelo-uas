// Impide publicar datos personales: revisa todos los archivos que irían a GitHub
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';

const PLANTILLA = 'plantilla/plantilla-vacia.xlsx';
const FORMAS = [
  ['un número de operador', /\bESP[a-z0-9]{13}\b/i],
  ['un número de licencia', /\bESP-[A-Z]{2,4}-\w*\d{4,}/i],
  ['un número de serie DJI', /\b1581[A-Z0-9]{10,}\b/],
  ['un correo', /[\w.+-]+@(?!users\.noreply\.github\.com|anthropic\.com|ejemplo\.invalid)(?:[\w-]+\.)+[a-z]{2,}\b/i],
  ['una copia de seguridad', /"formato"\s*:\s*"libro-vuelo-copia"/],
];
export function problemas(nombre, bytes) {
  let textos = [strFromU8(bytes, true)];
  const mal = [];
  if (/\.(xlsx?|csv|zip)$/i.test(nombre)) {
    if (nombre !== PLANTILLA) return [`${nombre}: no se permiten hojas de cálculo ni archivos de datos`];
    const z = unzipSync(bytes);
    textos = Object.values(z).map((x) => strFromU8(x));
    const filas = strFromU8(z['xl/worksheets/sheet2.xml']).match(/<row r="[567]".*?<\/row>/gs) ?? [];
    if (filas.some((f) => /<v>|<is>/.test(f))) mal.push(`${nombre}: la plantilla tiene vuelos anotados`);
  }
  for (const [que, forma] of FORMAS) if (textos.some((t) => forma.test(t))) mal.push(`${nombre}: contiene ${que}`);
  return mal;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const archivos = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\0').filter((f) => f && existsSync(f));
  const mal = archivos.flatMap((f) => problemas(f, readFileSync(f)));
  if (mal.length) { console.error('No se puede publicar:\n' + mal.join('\n')); process.exit(1); }
  console.log(`Sin datos personales en ${archivos.length} archivos.`);
}
