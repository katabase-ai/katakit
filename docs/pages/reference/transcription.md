---
featureMaturity:
  level: experimental
---

# @katakit/transcription

Capture and recognition are separate. A browser microphone supplies mono `Float32Array` samples at its `AudioContext` sample rate. You can also supply PCM from another source. Import `TranscriberAdapter`, `TranscriberEvents`, and `LoadingEventData` from `@katakit/transcription` for the shared types without loading a provider or React.

## Browser capture

```ts
import { createMicrophoneStream } from '@katakit/transcription/browser';

const microphone = await createMicrophoneStream(); // Call from a user action.
const stream = microphone.getStream();
const { sampleRate } = microphone;
// Hand stream and sampleRate to a consumer. To end capture:
await microphone.stop();
```

Call `microphone.getStream()` once per consumer. Cancelling one reader leaves the others listening. `microphone.stop()` releases the microphone and closes all streams. Readers can still consume queued samples. `getLevel()` samples the current RMS level independently of the PCM readers. Stopping capture does not stop the recognizer.

## Moonshine

**Wait for `adapter.start()` to resolve before sending audio.** The worker loads the model and starts the recognizer before resolving. Download progress can reach 100% before the recognizer is ready. Startup can also succeed without a progress event.

This example transcribes a sequence of PCM chunks at their original sample rate. The segment listener stays attached while the recognizer stops so it can receive a final line emitted during shutdown.

```ts
import { moonshine } from '@katakit/transcription/adapters/moonshine';

async function transcribe(chunks: Iterable<Float32Array>, sampleRate: number) {
  const adapter = moonshine({ arch: 'small' });
  adapter.emitter.on('segment', ({ text, startMs, endMs }) => {
    console.log(startMs, endMs, text);
  });
  adapter.emitter.on('error', ({ error }) => console.error(error));

  await adapter.start();
  try {
    for (const samples of chunks) {
      await adapter.addAudioChunk(samples, sampleRate);
    }
  } finally {
    await adapter.stop();
  }
}
```

`MoonshineModelArch` selects an English streaming model: `tiny`, `small`, or `medium`. Moonshine 0.1.6's English catalog has no Base Streaming model.

After the last chunk, call `stop()` once and await it before closing anything that consumes the transcript. The worker stops and closes the recognizer, and the adapter terminates the worker. Calling `stop()` during startup is not a reliable way to cancel a download.

### Events and failures

`MoonshineEvents` maps each `adapter.emitter` event to its payload:

- `loading`: `loaded` and `total` are byte counts. Use their ratio for a progress display.
- `provisionalSegment`: `text` is a draft that can change as more audio arrives.
- `segment`: `text` is final for this line. `startMs` and `endMs` are offsets in milliseconds.
- `error`: `error` is an `Error` reported by the recognizer.

Moonshine sends commands to the worker through Comlink. A failed command can reject without emitting `error`. Handle rejections from `transcribe` as well as recognition events.

Moonshine returns a promise for `addAudioChunk` at runtime, although the shared `TranscriberAdapter` type declares a `void` return. A successful submission does not mean a transcript line is complete.

`MoonshineWorkerMessage` describes the worker's event messages. The adapter strips `workerMessage: true` and `type` before delivering the payload. Even wildcard listeners receive only recognition events, never Comlink replies.

### Browser requirements

The browser must support microphone access and AudioWorklet for capture. Serve over HTTPS or localhost. Moonshine imports its WASM SDK from jsDelivr; model weights also download on first use. Its threaded runtime requires cross-origin isolation: configure `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` on the host. Content security policies must allow the inline worker, worklet, SDK, WASM execution, and model downloads.

## React ownership

`useTranscriber` starts the adapter when the component mounts, even before a microphone stream exists. To prepare speech recognition before asking for microphone permission, enable your Start button when `state.status === 'active'`.

```ts
import { moonshine } from '@katakit/transcription/adapters/moonshine';
import {
  useMicrophone,
  useTranscriber,
  useTranscriberListeners,
} from '@katakit/transcription/react';

function useSpeech() {
  const microphone = useMicrophone();
  const transcriber = useTranscriber({
    adapter: moonshine({ arch: 'small' }),
    input: microphone,
    sampleRate: microphone.sampleRate,
  });
  useTranscriberListeners(transcriber, {
    segment: ({ text }) => console.log(text),
  });
  return { microphone, state: transcriber.state };
}
```

`TranscriberState` starts at `idle`. During `loading`, `state.progress` is the download fraction. The hook switches to `active` when `adapter.start()` completes. **`active` means the recognizer is ready; `microphone.enabled` tells you whether capture is on.** The hook reads the stream only when active.

Call `microphone.enable()` from a user action and handle permission failures. `getStream` is undefined while capture is off. `useTranscriber` tracks `input.getStream` directly, so you can pass the microphone without memoizing it. Multiple transcribers can share one microphone; each gets its own stream. `useMicrophoneLevel(microphone)` samples the active microphone for display. `microphone.disable()` pauses input without asking the recognizer to finalize unfinished speech. The same recognizer can serve the next recording.

The hook requests shutdown when `adapter.key` changes or the component unmounts. React cleanup does not wait for shutdown, and the hook does not catch rejected worker calls. If you need to wait for shutdown or handle command failures, use the [Moonshine adapter](#moonshine) directly.

See the [streaming transcription demo](https://github.com/katabase-ai/katakit/blob/main/internal/examples/demos/transcription/src/transcription/transcription.tsx) for model selection and transcript ingestion. Use [Katakit's observable hooks](react/README.md#react-integration-hooks) separately for subscriptions to runtime observables.
