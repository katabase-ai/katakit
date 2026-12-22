import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Prebundle the CommonJS SDK separately so the adapter can import Model in dev.
  optimizeDeps: {
    exclude: ['@katakit/transcription/adapters/vosk'],
    include: ['@katakit/transcription > vosk-browser'],
  },
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
  resolve: { conditions: ['source'] },
  ssr: { resolve: { conditions: ['source'] } },
});
