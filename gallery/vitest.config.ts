import { defineConfig } from 'vitest/config';
import { developmentDemoAlias } from './demoSourceAlias';
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  resolve: { conditions: ['source'], alias: developmentDemoAlias },
  ssr: { resolve: { conditions: ['source'] } },
  test: {
    name: 'gallery',
    environment: 'node',
    include: ['shared/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
  },
});
