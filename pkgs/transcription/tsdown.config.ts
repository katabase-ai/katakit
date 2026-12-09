import { defineConfig } from 'tsdown';
import workerPlugin from 'tsdown-plugin-worker';

export default defineConfig({
  entry: [
    // 'src/index.ts',
    'src/adapters/moonshine/moonshine.ts',
  ],
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  dts: { sourcemap: true },
  sourcemap: true,
  clean: true,
  deps: { neverBundle: true },
  plugins: [workerPlugin({ format: 'es' })],
});
