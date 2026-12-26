// Dibuja los iconos: node herramientas/iconos.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch();
for (const n of [180, 192, 512]) {
  const p = await b.newPage({ viewport: { width: n, height: n } });
  await p.setContent(`<body style="margin:0"><svg viewBox="0 0 100 100" width="${n}" height="${n}" style="display:block"><defs><linearGradient id="c" x2="0" y2="1"><stop stop-color="#0f2238"/><stop offset=".72" stop-color="#56687e"/><stop offset="1" stop-color="#eeb08c"/></linearGradient></defs><rect width="100" height="100" fill="url(#c)"/><g stroke="#fff" stroke-width="5.5" stroke-linecap="round" fill="none"><path d="M31 31L69 69M69 31L31 69"/><circle cx="29" cy="29" r="11.5" stroke-width="4.5"/><circle cx="71" cy="29" r="11.5" stroke-width="4.5"/><circle cx="29" cy="71" r="11.5" stroke-width="4.5"/><circle cx="71" cy="71" r="11.5" stroke-width="4.5"/></g><rect x="40" y="36" width="20" height="28" rx="7" fill="#fff"/><circle cx="50" cy="44" r="3.6" fill="#0070d5"/></svg>`);
  await p.screenshot({ path: `public/icono-${n}.png` });
}
await b.close();
