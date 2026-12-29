import { defineConfig } from 'vitest/config';

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  // The package build replaces this module with the bundled stylesheet URL.
  plugins: [
    {
      name: 'test:katakit-stylesheet',
      resolveId(id) {
        if (id === 'virtual:katakit-stylesheet') return '\0virtual:katakit-stylesheet';
      },
      load(id) {
        if (id === '\0virtual:katakit-stylesheet')
          return "export default 'data:text/css,'; export const fontStylesheet = ''";
      },
    },
  ],
  resolve: { conditions: ['source'] },
  ssr: { resolve: { conditions: ['source'] } },
  test: {
    name: 'react',
    environment: 'happy-dom',
    include: ['src/**/*.test.{ts,tsx}'],
    server: { deps: { inline: ['@katakit/core'] } },
  },
});
