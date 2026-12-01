# Transcription utilities

**A universal adapter for local streaming models.** Connect speech, sound, and other inputs to
your app through one consistent interface. This is the direction for the adapter; the released
package currently supports Moonshine and Whisper speech recognition, not general sound analysis
or other input adapters.

`@katakit/transcription` supplies framework-independent speech recognition, browser microphone
capture, and the WASM/worker assets needed to run Moonshine and Whisper. Applications own their
UI and consume plain callbacks. Domain types come from the `@katakit/transcript-ingestion` peer;
recognition does not instantiate that plugin or an event log. React is optional. Importing the
base entry creates no microphone, worker, or download. Browser engines load explicitly.

## Browser setup

Install `@katakit/transcription` with its `@katakit/transcript-ingestion` and `@katakit/core`
contract peers. The package includes the runtime JavaScript and WASM files;
you do not need to install provider SDKs or author worker/worklet scripts.

With Vite, add the asset helper once:

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import { transcriptionAssetsPlugin } from '@katakit/transcription/vite';

export default defineConfig({ plugins: [transcriptionAssetsPlugin({ isolate: true })] });
```

The helper serves `/transcription-assets/` in development, copies files to that directory in the
build output. Pass `isolate: true` for Moonshine to set COOP/COEP headers in development and
preview; leave it off for Whisper-only apps or hosts that manage isolation themselves. It preserves
Moonshine's SDK/WASM/pthread sibling layout and supplies bundled Whisper and PCM recognition workers,
ONNX WASM files, and the microphone AudioWorklet. Runtime files are loaded on demand;
model weights download from their providers on first use, using the providers' caches.
Audio is processed locally. Model weights are not included in the package, and first use
requires network access.

For another bundler or static server, copy the same packaged assets during your build:

```js
import { copyTranscriptionAssets } from '@katakit/transcription/assets';
await copyTranscriptionAssets('./public/transcription-assets');
```

Serve JavaScript as `text/javascript` and WASM as `application/wasm`. Configure production
hosting yourself: Moonshine's default threaded SDK needs HTTPS (or localhost),
`Cross-Origin-Opener-Policy: same-origin`, and `Cross-Origin-Embedder-Policy: require-corp`.
Whisper uses one inference thread and does not require cross-origin isolation. A host's
CSP must allow the selected runtime's workers, WASM execution, and model-provider requests.
The utility reports unsupported environments and missing isolation before model loading.

`assetsBaseUrl` defaults to `/transcription-assets/`. For deployment under a Vite subdirectory,
pass `${import.meta.env.BASE_URL}transcription-assets/`. To customize the directory, configure
`transcriptionAssetsPlugin({ assetsPath: 'runtime/transcription' })` and pass the corresponding
`assetsBaseUrl`. Asset hosting is the only provider-independent build integration needed.
In this workspace, run `pnpm --filter @katakit/transcription build` before starting a consumer;
the demo development commands do this automatically. Published packages include built assets.

## Microphone transcription

This example works in a plain browser application; no UI framework or plugin is required.
Call `start()` from a user action, such as a button click.

```ts
import { createMicrophoneTranscriber } from '@katakit/transcription/browser';

const input = createMicrophoneTranscriber({
  model: 'moonshine-small',
  onState: state => console.log(state.phase, state.progress, state.error?.message),
  onLevel: level => console.log('activity', level), // 0–1, roughly ten updates/second
  onAudioSource: source => console.log('source', source),
  onUtteranceAdded: utterance => console.log('draft', utterance),
  onUtteranceUpdated: utterance => console.log('replacement', utterance),
  onUtteranceFinalized: utterance => console.log('final', utterance),
  onStop: () => console.log('session ended'),
});

await input.load(); // Optional preload; does not request microphone permission.
await input.start(); // Also loads lazily when load() was omitted.
// Later, from a Stop button:
await input.stop();
// When the application releases this owner:
await input.dispose();
```

The helper requests mono 16 kHz microphone audio, maintains the audio graph, reports
levels, and delivers the last worklet buffer before draining recognition. Browser support
for microphone access, AudioContext, and AudioWorklet is required. Microphone permission
is requested only on `start()`. Construction has no side effects.

## React

`@katakit/transcription/react` exports `useMicrophoneTranscriber`,
`useMicrophoneTranscriberCallbacks`, and `useMicrophoneLevel`. React is an optional peer
dependency; the other entry points do not import it.

```tsx
import { useMicrophoneTranscriber, useMicrophoneLevel } from '@katakit/transcription/react';

const Recorder = () => {
  const microphone = useMicrophoneTranscriber();
  const level = useMicrophoneLevel(microphone);
  return (
    <>
      <button disabled={microphone.busy} onClick={() => void microphone.toggle()}>
        {microphone.listening ? 'Stop listening' : 'Start listening'}
      </button>
      <output>Audio level: {level}</output>
    </>
  );
};
```

The hook owns the microphone transcriber and returns `state`, `listening`, `busy`, `toggle`,
and `emitter`. Pass the returned value to `useMicrophoneTranscriberCallbacks` to handle
final utterances, provisional text, flush, and close events in the application. Use
`useMicrophoneLevel` for a live activity meter. On unmount, the hook stops capture and
releases the model; the application owns its transcript and any connected runtime.
Changing `model` replaces the transcriber without discarding that application state.

For drain-safe runtime ownership, pass a stable `createSink` factory returning
`{ callbacks, flush?, close }` and read `microphone.sink`. Evidence reaches that owned sink
through asynchronous unmount drain; it closes after model disposal. Changing the model or
factory replaces the owned sink. Callback-hook subscriptions alone end on React cleanup.

## Models and results

`transcriptionModels` from `@katakit/transcription/browser` is the shared catalog for application model
pickers. Its entries include `id`, `label`, `language`, and `provisional`.
`defaultTranscriptionModel` identifies the model used when `model` is omitted.

| Model ID                    | Language | Behavior                                                                                              |
| --------------------------- | -------- | ----------------------------------------------------------------------------------------------------- |
| `moonshine-tiny`            | English  | Streaming, provisional and final results                                                              |
| `moonshine-small` (default) | English  | Streaming, provisional and final results                                                              |
| `moonshine-medium`          | English  | Streaming, provisional and final results                                                              |
| `whisper-tiny`              | English  | `Xenova/whisper-tiny.en`, quantized; ten-second chunks and a partial tail on stop; final results only |

`TranscriptCallbacks` receives complete `Word`, `Utterance`, or `Turn` snapshots through
Added/Updated/Finalized callbacks. Moonshine emits identified utterances using its SDK line
segmentation. Whisper emits finalized words with provider word-timestamp estimates, preserving
unknown offsets; processing chunks do not establish utterances. Neither reports speakers or
turns. See the [capability reference](../../docs/pages/reference/transcription.md#recognizer-capabilities)
for the exact mapping and verification limits.

`onAudioSource` registers the timeline before its evidence. Supply `audioSource` to `start`
for a known recording origin; otherwise the utility creates an estimated live origin with
explanatory metadata. Microphone estimates begin at the first PCM buffer, after permission.
Unit `audio` fields reference that source with optional `startMs` / `endMs`. New recordings
need new sources; reprocessing the same audio preserves source identity. Switch models by
stopping and disposing the old owner before constructing a replacement.

## Lifecycle and errors

Both microphone and PCM utilities share `load()`, `start({ sourceId?, audioSource? })`, `stop()`, and
`dispose()`. Lifecycle operations are serialized. `stop()` closes capture, drains accepted
recognition work, delivers remaining final results, and calls `onStop` once for that
session. It keeps the model loaded for another start. If recognition fails, `onStop` still
marks the end of the session, but some audio may not have been recognized.

`dispose()` is idempotent and terminal. It waits for pending startup/loading to settle,
releases capture/model/worker resources, and suppresses late recognition results. An active
session still receives its `onStop` cleanup notification. Call `stop()` first when you need
all final results. `start()`, `load()`, and `write()` after disposal fail with code `disposed`.

`onState` receives phases `idle`, `loading`, `ready`, `starting`, `running`, `stopping`,
`error`, or `disposed`. State callbacks begin when operations run, rather than at
construction. Progress is a provider-reported fraction when available. State errors are
`TranscriptionError` objects with `code`, `message`, and optional `cause`.

Awaited operations reject on failure; `write()` throws synchronously. Catch those errors
in application event handlers, and use `onState` to render asynchronous recognition errors.
Examples of error codes are `unsupported-environment`, `cross-origin-isolation-required`,
`microphone-permission-denied`, `microphone-unavailable`, `audio-format-unsupported`,
`model-load-failed`, and `recognition-failed`. Errors release failed recognition resources;
a later start can retry after the cause is addressed. For a raw PCM source, the host must
also stop that source when an asynchronous recognition error arrives.

## Existing PCM and custom hosts

For mono `Float32Array` samples you already own, `createBrowserTranscriber` owns model
loading and background recognition without microphone capture. Moonshine runs in the packaged
PCM worker; Whisper uses its packaged inference worker. Both expose the same callbacks and
lifecycle. Worker messages, SDK-specific types, batching, and startup/stop acknowledgments
are private utility implementation details; applications do not author a protocol or worker:

```ts
import { createBrowserTranscriber } from '@katakit/transcription/browser';

const speech = createBrowserTranscriber({ model: 'whisper-tiny', onWordFinalized: console.log });
await speech.start({
  audioSource: { id: 'recording-42', startedAt: new Date('2026-11-30T10:00:00Z') },
});
speech.write(new Float32Array(16_000), 16_000); // Replace with your PCM.
await speech.stop();
await speech.dispose();
```

Whisper requires 16 kHz input. Moonshine accepts the input sample rate through its SDK.
`write()` accepts mono float PCM in [-1, 1] between an awaited start and stop; callers retain
buffer ownership. It returns after accepting the samples, and inference may complete later.

The base `createTranscriber({ engine, ...callbacks })` accepts a `TranscriptionEngine` factory.
An engine loads a recognizer and returns `start(sourceId)`, `write(audio, sampleRate)`,
`stop()`, and `close()` methods. It reports progress, identified domain evidence, and
errors through `EngineEvents`. The `moonshine` factory from `@katakit/transcription/moonshine`
accepts `{ model, loadSdk }`; `whisper` from `@katakit/transcription/whisper` accepts a compatible
`{ createWorker }` transport. These advanced entry points support custom asset loading and
host integration. Ordinary browser applications use the convenience entry points instead.

## Application settings

| Setting                      | Support boundary                                                                                                                               |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| React browser app            | Use the browser helper; React owns only the UI.                                                                                                |
| Non-React browser app        | Identical helper and asset setup.                                                                                                              |
| Browser extension            | Existing demo feeds PCM to the browser helper; capture and permissions remain extension-owned.                                                 |
| Electron renderer            | Candidate for browser helpers when runtime APIs, permissions, and asset/isolation requirements are satisfied; no verified Electron recipe yet. |
| Electron main process / Node | The base orchestrator works with an injected compatible engine; no built-in Node model adapter or microphone implementation.                   |
| Obsidian desktop/mobile      | No verified recipe. Embedded runtime capabilities, packaging, microphone access, and Moonshine isolation must be validated for each host.      |

The package does not infer support from a UI framework or desktop application name.
Browser helpers check runtime capabilities. Moving code into a standalone package does
not bypass host security policies or supply missing runtime APIs.

Chromium smoke checks cover Moonshine Tiny and Whisper Tiny loading, synthetic microphone
capture, audio levels, stopping, and disposal. Whisper also runs without cross-origin
isolation. These checks exercise runtime setup and lifecycle, rather than speech accuracy.
Electron and Obsidian have not been exercised.

## Connect to the transcript ingestion plugin

Using an ingestion runtime is optional, even though its public types are a contract dependency.
The application can explicitly choose assembly and forward callbacks:

```ts
import { createTranscriptSession } from '@katakit/transcript-ingestion';
import { createMicrophoneTranscriber } from '@katakit/transcription/browser';

const transcript = createTranscriptSession({
  assembly: { wordGapMs: 500, turnDeliveryGapMs: 1400 },
});
const input = createMicrophoneTranscriber({
  model: 'moonshine-small',
  ...transcript.callbacks,
});
await input.start();
// When finished:
try {
  await input.stop();
} finally {
  await input.dispose();
  transcript.close();
}
```

See the
[transcript ingestion plugin](../transcript-ingestion/README.md) for constructing it and
reading conversation turns. A different application can send callbacks to its own state,
UI, or storage.
