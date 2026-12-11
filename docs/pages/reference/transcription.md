# @katakit/transcription

Capture and recognition are separate. A browser microphone supplies mono `Float32Array` samples at its `AudioContext` sample rate. An application can also supply PCM from another source.

## Browser capture

```ts
import { createMicrophoneStream } from '@katakit/transcription/browser';

const microphone = await createMicrophoneStream(); // Call from a user action.
const { stream, sampleRate } = microphone;
// Hand stream and sampleRate to a consumer. To end capture:
await microphone.stop();
```

Stopping closes the stream after any queued samples. Cancelling its reader also releases the microphone. `getLevel()` samples the current RMS level independently of the PCM reader.

## Moonshine

```ts
import { moonshine } from '@katakit/transcription/adapters/moonshine';

const adapter = moonshine({ arch: 'small' });
```

The architecture names select streaming models. Moonshine 0.1.6's English catalog provides `tiny`, `small`, and `medium`. The SDK defines Base Streaming (`base`), but its English catalog has no model for that architecture.

Subscribe to `adapter.emitter` for `loading` (`loaded`, `total`), `provisionalSegment` (`text`), `segment` (`text`, `startMs`, `endMs`), and `error` (`error`). Final segment times are milliseconds.

`await adapter.start()` starts the worker and requests model loading. It does not confirm that the model is ready. `addAudioChunk(samples, sampleRate)` submits PCM, and `await adapter.stop()` waits for the worker to finish its stop sequence. The root entry point exposes the shared adapter types without importing a provider or React.

The browser must support microphone access and AudioWorklet for capture. Serve over HTTPS or localhost. Moonshine imports its WASM SDK from jsDelivr; model weights also download on first use. Its threaded runtime requires cross-origin isolation: configure `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` on the host. Content security policies must allow the inline worker, worklet, SDK, WASM execution, and model downloads.

## React ownership

`useMicrophone()` owns capture from `enable()` until `disable()` or unmount. `useMicrophoneLevel(microphone)` polls the active microphone for display. Pass an available stream to `useTranscriber({ adapter, input, sampleRate })` to feed recognition. It returns `{ state, emitter }`. The hook releases its reader and stops recognition on end-of-stream, replacement, or unmount. The caller still owns the input source.
