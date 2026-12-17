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

**Wait for `session.start(signal)` to resolve before sending audio.** The worker loads the model and starts the recognizer before resolving. Download progress can reach 100% before the recognizer is ready. Startup can also succeed without a progress event.

This example sends PCM chunks at their original sample rate. Aborting cancels recognition and can discard unfinished speech.

```ts
import { moonshine } from '@katakit/transcription/adapters/moonshine';

async function transcribe(chunks: Iterable<Float32Array>, sampleRate: number) {
  const controller = new AbortController();
  const session = moonshine({ arch: 'small' }).create();
  session.emitter.on('segment', ({ text, startMs, endMs }) => {
    console.log(startMs, endMs, text);
  });
  session.emitter.on('error', ({ error }) => console.error(error));

  const started = await session.start(controller.signal);
  try {
    for (const samples of chunks) {
      await started.addAudioChunk(samples, sampleRate);
    }
  } finally {
    controller.abort();
  }
}
```

`MoonshineModelArch` selects an English streaming model: `tiny`, `small`, or `medium`. Moonshine 0.1.6's English catalog has no Base Streaming model.

### Events and failures

`MoonshineEvents` maps each `session.emitter` event to its payload:

- `loading`: `loaded` and `total` are byte counts. Use their ratio for a progress display.
- `provisionalSegment`: `text` is a draft that can change as more audio arrives.
- `segment`: `text` is final for this line. `startMs` and `endMs` are offsets in milliseconds.
- `error`: `error` is an `Error` reported by the recognizer.

Moonshine sends commands to the worker through Comlink. A failed command can reject without emitting `error`. Handle rejections from `transcribe` as well as recognition events.

Awaiting `addAudioChunk` confirms submission, not completion of a transcript line.

`MoonshineWorkerMessage` describes the worker's event messages. The adapter strips `workerMessage: true` and `type` before delivering the payload. Even wildcard listeners receive only recognition events, never Comlink replies.

### Browser requirements

The browser must support microphone access and AudioWorklet for capture. Serve over HTTPS or localhost. Moonshine imports its WASM SDK from jsDelivr; model weights also download on first use. Its threaded runtime requires cross-origin isolation: configure `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` on the host. Content security policies must allow the inline worker, worklet, SDK, WASM execution, and model downloads.

## Vosk

Use `vosk()` for streaming US English recognition or `vosk({ grammar: ['red', 'green', 'blue'] })` to restrict recognition to a list of words or phrases. A grammar constrains what the recognizer can return; it does not teach the model new words.

```ts
import { vosk } from '@katakit/transcription/adapters/vosk';

async function transcribe(chunks: Iterable<Float32Array>, sampleRate: number) {
  const controller = new AbortController();
  const session = vosk().create();
  session.emitter.on('provisionalSegment', ({ text }) => console.log('Draft:', text));
  session.emitter.on('segment', ({ text, words }) => console.log(text, words));
  session.emitter.on('error', ({ error }) => console.error(error));

  try {
    const started = await session.start(controller.signal);
    for (const samples of chunks) await started.addAudioChunk(samples, sampleRate);
    await started.finish();
  } finally {
    controller.abort();
  }
}
```

Keep the sample rate constant within a session. `VoskEvents` includes `provisionalSegment`, `segment`, and `error`. Each final `segment` includes `text`, `startMs`, `endMs`, and a `words` array. Each `VoskWord` has `text`, `confidence`, and `startMs` and `endMs` offsets from the start of the audio. The SDK does not report byte progress. Await `start` for readiness and handle rejected calls as well as `error` events.

For finite input, `finish()` delivers any remaining recognition results before releasing the worker. Aborting instead cancels loading or recognition immediately. In React, pass `adapter: vosk()` to `useTranscriber`; unmounting cancels the session.

On first use the browser downloads [vosk-browser 0.0.8](https://github.com/ccoreilly/vosk-browser) from jsDelivr and [Vosk Small US English 0.15](https://alphacephei.com/vosk/models) (about 41 MB) from `ccoreilly.github.io`. Both are Apache-2.0 licensed. The SDK uses IndexedDB for model storage and runs WASM locally in its own Blob worker. Allow those hosts, `blob:` workers, and WASM execution in the site's content security policy. Cross-origin isolation is not required.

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

`TranscriberState` starts at `idle`. During `loading`, `state.progress` is the download fraction. Providers without progress events, including Vosk, stay `idle` until startup completes. The hook switches to `active` when `session.start(signal)` succeeds. **`active` means the recognizer is ready; `microphone.enabled` tells you whether capture is on.** The hook reads the stream only when active.

Call `microphone.enable()` from a user action and handle permission failures. `getStream` is undefined while capture is off. `useTranscriber` tracks `input.getStream` directly, so you can pass the microphone without memoizing it. Multiple transcribers can share one microphone; each gets its own stream. `useMicrophoneLevel(microphone)` samples the active microphone for display. `microphone.disable()` pauses input without asking the recognizer to finalize unfinished speech. The same recognizer can serve the next recording.

The hook aborts the session when `adapter.key` changes or the component unmounts. To handle rejected audio submissions or drain Vosk's final result, use the adapter directly.

See the [streaming transcription demo](https://github.com/katabase-ai/katakit/blob/main/internal/examples/demos/transcription/src/transcription/transcription.tsx) for model selection and transcript ingestion. Use [Katakit's observable hooks](react/README.md#react-integration-hooks) separately for subscriptions to runtime observables.
