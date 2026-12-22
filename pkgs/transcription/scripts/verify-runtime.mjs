import assert from 'node:assert/strict';
import { build } from 'vite';

// Bundle a browser consumer of the published entry points, including the lazy workers.
const result = await build({
  configFile: false,
  logLevel: 'error',
  plugins: [
    {
      name: 'transcription-smoke-consumer',
      resolveId(id) {
        if (id === 'consumer') return '\0consumer';
      },
      load(id) {
        if (id === '\0consumer')
          return `
        import { faceDetector, gestureRecognizer } from '@katakit/transcription/adapters/mediapipe';
        import { moonshine } from '@katakit/transcription/adapters/moonshine';
        import { vosk } from '@katakit/transcription/adapters/vosk';
        import { createMicrophoneStream, createCameraStream } from '@katakit/transcription/browser';
        export { faceDetector, gestureRecognizer, moonshine, vosk, createMicrophoneStream, createCameraStream };
      `;
      },
    },
  ],
  build: {
    write: false,
    minify: false,
    lib: { entry: 'consumer', formats: ['es'], fileName: 'consumer' },
    rollupOptions: { input: 'consumer' },
  },
});
const chunks = result.flatMap(bundle => bundle.output).filter(item => item.type === 'chunk');
const entry = chunks.find(chunk => chunk.isEntry);
assert.ok(entry.exports.includes('createMicrophoneStream'));
assert.ok(entry.exports.includes('createCameraStream'));
assert.ok(entry.exports.includes('gestureRecognizer'));
assert.ok(entry.exports.includes('faceDetector'));
assert.ok(entry.exports.includes('moonshine'));
assert.ok(entry.exports.includes('vosk'));
const voskSdk = chunks.find(chunk =>
  chunk.moduleIds.some(id => id.includes('/vosk-browser/dist/'))
);
assert.ok(voskSdk && !voskSdk.isEntry, 'Vosk must load separately from the adapter catalogue');
const gestureWorker = chunks.find(chunk => chunk.code.includes('gesture_recognizer.task'));
assert.ok(gestureWorker?.isDynamicEntry, 'Load the gesture worker only on startup');
assert.ok(gestureWorker.code.includes('@mediapipe/tasks-vision@1.5.0'));
assert.ok(gestureWorker.code.includes('new Worker('));
assert.ok(!gestureWorker.code.includes('blaze_face_short_range.tflite'));
const faceWorker = chunks.find(chunk => chunk.code.includes('blaze_face_short_range.tflite'));
assert.ok(faceWorker?.isDynamicEntry, 'Load the face worker only on startup');
assert.ok(faceWorker.code.includes('@mediapipe/tasks-vision@1.5.0'));
assert.ok(faceWorker.code.includes('new Worker('));
assert.ok(!faceWorker.code.includes('gesture_recognizer.task'));
assert.ok(
  chunks.some(
    chunk =>
      chunk.code.includes('@moonshine-ai/moonshine-wasm@') && chunk.code.includes('new Worker(')
  )
);
console.log('Verified browser capture and bundling of MediaPipe, Moonshine, and Vosk.');
