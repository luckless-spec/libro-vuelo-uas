/** Dibujos propios de los drones, vistos de frente: ancho de brazos, alto de patas, cuerpo y tonos */
const FORMAS = { mini: [58, 18, 17, '#c9ced4', '#7b828b'], termico: [64, 20, 22, '#8d949c', '#3c4147'], mavic: [56, 16, 18, '#a2a8af', '#50565d'], matrice: [74, 32, 28, '#666c73', '#202327'] } as const;
const cual = (nombre: string): keyof typeof FORMAS => (/mini|neo|flip/i.test(nombre) ? 'mini' : /matrice|m\d{3}|inspire/i.test(nombre) ? 'matrice' : /thermal|enterprise|mavic ?3/i.test(nombre) ? 'termico' : 'mavic');
let n = 0;
export function dron(nombre: string): SVGSVGElement {
  const k = cual(nombre), [w, patas, c, claro, oscuro] = FORMAS[k], g = `dron${++n}`, y = 34, gran = k === 'termico' || k === 'matrice';
  const brazo = (q: 1 | -1) => {
    const x = 100 + q * w, b = 100 + q * c * 0.8;
    return `<path d="M${b} ${y - 1}L${x} ${y - 7}v7L${b} ${y + 10}Z" fill="url(#${g})"/><rect x="${x - 5}" y="${y - 15}" width="10" height="15" rx="3" fill="url(#${g})"/><path d="M${x - 3} ${y}h6l${q * 2} ${patas}h-6Z" fill="${oscuro}"/><path d="M${x} ${y - 17}q-17-5-33 0q16 4 33 1q17 4 33-1q-16-5-33 0Z" fill="${oscuro}"/><circle cx="${100 + q * (w + 3)}" cy="${y - 3}" r="1.7" fill="#3ddc6a"/>`;
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 110" aria-hidden="true"><defs><linearGradient id="${g}" x2="0" y2="1"><stop stop-color="${claro}"/><stop offset="1" stop-color="${oscuro}"/></linearGradient></defs><g transform="translate(0 16)">${brazo(-1)}${brazo(1)}
<path d="M${100 - c} ${y + 5}q0-17 ${c * 0.7}-20h${c * 0.6}q${c * 0.7} 3 ${c * 0.7} 20q0 9-8 9h${16 - 2 * c}q-8 0-8-9Z" fill="url(#${g})"/><circle cx="${100 - c * 0.55}" cy="${y}" r="2.6" fill="#0c0e11"/><circle cx="${100 + c * 0.55}" cy="${y}" r="2.6" fill="#0c0e11"/>
<rect x="90" y="${y + 9}" width="20" height="${gran ? 21 : 15}" rx="5" fill="#1b1e22"/><circle cx="100" cy="${y + (gran ? 24 : 16.5)}" r="5" fill="#33465c"/><circle cx="98.6" cy="${y + (gran ? 22.4 : 15)}" r="1.7" fill="#b9d4ef"/>${gran ? `<circle cx="96" cy="${y + 14}" r="2.4" fill="#33465c"/><circle cx="104" cy="${y + 14}" r="2.4" fill="#33465c"/>` : ''}</g></svg>`;
  return document.importNode(new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement, true) as unknown as SVGSVGElement;
}
