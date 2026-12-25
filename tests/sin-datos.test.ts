import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { problemas } from '../herramientas/sin-datos.mjs';
const t = (s: string) => new TextEncoder().encode(s);
it('rechaza lo que parece un dato personal', () => {
  expect(problemas('a.txt', t('x ESP' + 'a1b2c3d4e5f6g y'))).toHaveLength(1);
  expect(problemas('a.txt', t('ESP-RP-' + '000012345'))).toHaveLength(1);
  expect(problemas('a.txt', t('1581' + 'FABC1234567890'))).toHaveLength(1);
  expect(problemas('a.txt', t('alguien' + '@' + 'correo.com'))).toHaveLength(1);
  expect(problemas('mi libro.xlsx', t(''))).toHaveLength(1);
  expect(problemas('copia.json', t('{"formato":"libro-vuelo-' + 'copia","sal":"AA"}'))).toHaveLength(1);
});
it('no repite el dato encontrado en el mensaje', () => {
  expect(problemas('a.txt', t('ESP' + 'a1b2c3d4e5f6g')).join()).not.toContain('a1b2c3');
});
it('el repositorio actual está limpio', () => {
  expect(execFileSync('node', ['herramientas/sin-datos.mjs'], { encoding: 'utf8' })).toMatch(/Sin datos personales/);
});
