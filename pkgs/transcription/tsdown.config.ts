import { defineConfig } from 'tsdown';
import workerPlugin from 'tsdown-plugin-worker';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    audio: 'src/audio/index.ts',
    browser: 'src/browser/index.ts',
    'adapters/mediapipe': 'src/adapters/mediapipe/mediapipe.ts',
    'adapters/moonshine': 'src/adapters/moonshine/moonshine.ts',
    'adapters/vosk': 'src/adapters/vosk/vosk.ts',
    react: 'src/react/index.ts',
  },
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  dts: { sourcemap: true },
  sourcemap: true,
  clean: true,
  deps: { neverBundle: true, dts: { alwaysBundle: ['@moonshine-ai/moonshine-wasm'] } },
  plugins: [workerPlugin({ format: 'es' })],
});
