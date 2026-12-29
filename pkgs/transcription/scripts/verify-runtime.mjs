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
        import { faceDetector, gestureRecognizer, poseLandmarker } from '@katakit/transcription/adapters/mediapipe';
        import { moonshine } from '@katakit/transcription/adapters/moonshine';
        import { vosk } from '@katakit/transcription/adapters/vosk';
        import { createMicrophoneSession, createMicrophoneStream, createCameraStream } from '@katakit/transcription/browser';
        export { createMicrophoneInput, createTabAudioInput, createFileAudioInput } from '@katakit/transcription/browser';
        export { faceDetector, gestureRecognizer, poseLandmarker, moonshine, vosk, createMicrophoneSession, createMicrophoneStream, createCameraStream };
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
assert.ok(entry.exports.includes('createMicrophoneInput'));
assert.ok(entry.exports.includes('createTabAudioInput'));
assert.ok(entry.exports.includes('createFileAudioInput'));
assert.ok(entry.exports.includes('createMicrophoneSession'));
assert.ok(entry.exports.includes('createCameraStream'));
assert.ok(entry.exports.includes('gestureRecognizer'));
assert.ok(entry.exports.includes('faceDetector'));
assert.ok(entry.exports.includes('poseLandmarker'));
assert.ok(entry.exports.includes('moonshine'));
assert.ok(entry.exports.includes('vosk'));
const voskSdk = chunks.find(chunk =>
  chunk.moduleIds.some(id => id.includes('/vosk-browser/dist/'))
);
assert.ok(voskSdk && !voskSdk.isEntry, 'Vosk must load separately from the adapter catalogue');
const models = [
  'gesture_recognizer.task',
  'blaze_face_short_range.tflite',
  'pose_landmarker_lite.task',
];
const workers = new Set();
for (const model of models) {
  const matches = chunks.filter(chunk => chunk.code.includes(model));
  assert.equal(matches.length, 1, `Expected one worker for ${model}`);
  const [worker] = matches;
  assert.ok(worker.isDynamicEntry, `Load ${model} only on startup`);
  assert.ok(worker.code.includes('@mediapipe/tasks-vision@1.5.0'));
  assert.ok(worker.code.includes('new Worker('));
  workers.add(worker);
}
assert.equal(workers.size, models.length, 'Each MediaPipe model needs its own worker');
assert.ok(
  chunks.some(
    chunk =>
      chunk.code.includes('@moonshine-ai/moonshine-wasm@') && chunk.code.includes('new Worker(')
  )
);
console.log('Verified browser capture and bundling of MediaPipe, Moonshine, and Vosk.');
