import { defineConfig } from 'vitest/config';
export default defineConfig({
  base: './',
  build: { target: 'safari16', assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  assetsInclude: ['**/*.xlsx'],
  test: { environment: 'jsdom', include: ['tests/**/*.test.ts'] },
});
