// Dibuja los iconos: node herramientas/iconos.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch();
for (const n of [180, 192, 512]) {
  const p = await b.newPage({ viewport: { width: n, height: n } });
  await p.setContent(`<body style="margin:0"><svg viewBox="0 0 100 100" width="${n}" height="${n}" style="display:block"><rect width="100" height="100" fill="#16264a"/><rect x="22" y="18" width="56" height="64" fill="#fbfdf9"/><path d="M34 18V82" stroke="#c4503a" stroke-width="1.6"/><path d="M22 34H78M22 50H78M22 66H78" stroke="#b7ccb6" stroke-width="1.4"/><g fill="#2553a3"><rect x="39" y="26" width="12" height="8"/><rect x="58" y="26" width="16" height="8"/><rect x="42" y="42" width="24" height="8"/><rect x="39" y="58" width="8" height="8"/><rect x="52" y="58" width="10" height="8"/><rect x="67" y="58" width="6" height="8"/></g></svg>`);
  await p.screenshot({ path: `public/icono-${n}.png` });
}
await b.close();
