import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    {
      name: 'test-devtools-stylesheet',
      resolveId(id) {
        if (id === 'virtual:katakit-stylesheet') return '\0test-devtools-stylesheet';
      },
      load(id) {
        if (id === '\0test-devtools-stylesheet')
          return 'export default "data:text/css,"; export const fontStylesheet = "data:text/css,";';
      },
    },
  ],
  esbuild: { jsx: 'automatic' },
  resolve: { conditions: ['source'] },
  ssr: { resolve: { conditions: ['source'] } },
  test: {
    name: 'react',
    environment: 'happy-dom',
    include: ['src/**/*.test.{ts,tsx}'],
    server: { deps: { inline: ['@katakit/core'] } },
  },
});
