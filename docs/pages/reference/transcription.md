# @katakit/transcription

`@katakit/transcription` provides Moonshine and Whisper recognition through plain callbacks,
without instantiating a Katakit runtime. Its public types reuse the domain vocabulary from
`@katakit/transcript-ingestion`. React applications can use the optional
`useMicrophoneTranscriber` hook from `@katakit/transcription/react`. Browser applications can use its microphone helper;
applications with their own PCM source can use `createBrowserTranscriber` or supply an engine
to the base `createTranscriber` API. The [transcript ingestion plugin](plugins/transcript-ingestion.md)
can record that evidence and run an explicitly selected assembly policy.

See [Conversations and transcripts](../concepts/conversations-and-transcripts.md) for words, utterances,
turns, and speakers, and [Speech recognition](../concepts/speech-recognition.md) for sources,
adapters, and text finality. The [capability table](#recognizer-capabilities) describes what
the current adapters expose for each configuration.

## Browser quick start

Install `@katakit/transcription` and its `@katakit/transcript-ingestion` / `@katakit/core` contract
peers. React and Vite are optional peers for their respective subpaths. With Vite, serve and
copy the packaged runtime assets:

```ts
import { defineConfig } from 'vite';
import { transcriptionAssetsPlugin } from '@katakit/transcription/vite';

export default defineConfig({ plugins: [transcriptionAssetsPlugin({ isolate: true })] });
```

Moonshine runs WebAssembly on multiple threads and uses `SharedArrayBuffer` to share memory
between them. Browsers restrict shared memory to **cross-origin isolated** pages, which enforce
stricter rules for interacting with other sites. The page must also use HTTPS or localhost.

`isolate: true` enables this isolation in Vite's development and preview servers by adding two
HTTP response headers:

- **Cross-Origin-Opener-Policy (COOP)**: `Cross-Origin-Opener-Policy: same-origin` separates the
  page from windows opened on other origins. See [COOP on MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Opener-Policy).
- **Cross-Origin-Embedder-Policy (COEP)**: `Cross-Origin-Embedder-Policy: require-corp` requires
  resources loaded from other origins to permit that use through CORS or a Cross-Origin-Resource-Policy
  response header. Resources without that permission are blocked. See [COEP on MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy).

For production, configure your web server or hosting provider to send these headers too;
Vite's setting does not configure the deployed host. Check `window.crossOriginIsolated` in
the browser console on the running page: it should be `true` before starting Moonshine.
Whisper does not require cross-origin isolation. Omit `isolate: true` for Whisper-only applications
or when your host already supplies the headers.

```ts
import { createMicrophoneTranscriber } from '@katakit/transcription/browser';

const input = createMicrophoneTranscriber({
  model: 'moonshine-small',
  onAudioSource: source => console.log(source),
  onUtteranceFinalized: utterance => console.log(utterance),
});
await input.start(); // From a user action.
// Later: await input.stop(); await input.dispose();
```

## Configuration and output

- `model` selects a recognizer; the default is `moonshine-small`. `moonshine-tiny` and `moonshine-medium` also support streaming provisional utterances. `whisper-tiny` delivers finalized words from audio chunks.
- `assetsBaseUrl` locates the packaged worker and WASM assets; it defaults to `/transcription-assets/`.
- `TranscriptCallbacks` provides `onWordAdded/Updated/Finalized`, `onUtteranceAdded/Updated/Finalized`, and `onTurnAdded/Updated/Finalized`. Each receives a complete identified domain snapshot. A configured adapter emits only the kinds it supports.
- `onAudioSource(source)` supplies `{ id, startedAt: Date, meta? }` before evidence refers to that source. `audio: { audioSourceId, startMs?, endMs? }` locates units on its timeline; missing offsets and `speakerId` remain absent.
- Moonshine emits text-bearing utterances with source-scoped IDs. Whisper emits words, preserving provider whitespace and punctuation. Neither adapter reports turns or speaker identity. Corrections use the same ID; they do not create replacement units.
- `onState(state)` reports phase, optional loading progress, and errors. `onLevel(level)` reports microphone activity from 0 to 1.
- `onStop()` marks the end of a capture session after pending recognition has drained, including when recognition ends with an error.

## Recognizer capabilities

Capabilities depend on the configured recognizer, including its selected model where applicable.
The table describes what the **current Katakit adapters expose**, not every capability of the
upstream models. It is based on output contracts, not a recognition-quality benchmark.

| Configuration                                                             | Text lifecycle                       | Words / timing                                                                      | Utterance rule                                                          | Turns / speakers |
| ------------------------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------- |
| Moonshine Tiny Streaming (`moonshine-tiny`, English)                      | Added, Updated, Finalized utterances | No words; SDK line start/duration                                                   | SDK line segmentation; completed-line signal finalizes that span        | Not exposed      |
| Moonshine Small Streaming (`moonshine-small`, default, English)           | Same as Tiny                         | Same as Tiny                                                                        | Same as Tiny                                                            | Not exposed      |
| Moonshine Medium Streaming (`moonshine-medium`, English)                  | Same as Tiny                         | Same as Tiny                                                                        | Same as Tiny                                                            | Not exposed      |
| Whisper Tiny (`whisper-tiny`, quantized `Xenova/whisper-tiny.en`, 16 kHz) | Finalized words                      | Provider word chunks and word-aligned timestamp estimates; absent ends stay unknown | None; ten-second processing chunks and the stop tail are not utterances | Not exposed      |

Moonshine retains provider IDs within the source and accepts changed post-final snapshots;
identical completed-line retransmissions are ignored. Its SDK decides line segmentation;
Katakit adds no punctuation-based splitting or speaker inference. Whisper requests
`return_timestamps: 'word'`, offsets known chunk-relative word times onto the source timeline,
and assigns source/chunk/word IDs. It never uses chunk edges as word times. These timestamps
are model estimates, not validated ground truth; silent input can hallucinate text and times
outside the input duration. Invalid or out-of-chunk offsets are left unknown, never clamped to
chunk edges. Actual quantized-model execution with synthesized speech has been checked on
Node CPU and Chrome 156 using the packaged worker without isolation. It returned the expected
words with punctuation differences; the final timestamp exceeded the clip duration. This is
execution evidence, not a microphone or alignment-accuracy benchmark. “Not exposed” describes this adapter
contract; it does not mean an upstream model could never support the capability.
Any additional provider or configuration needs its own verification before being listed as
supported. See [provisional vs finalized text](../concepts/speech-recognition.md#provisional-vs-finalized-text)
for the distinction between committed text and speech boundaries.

## Lifecycle

Construction does not request microphone permission or download a model. `load()` optionally
preloads the model. `start({ sourceId?, audioSource? })` loads as needed; call it from a user
action for capture. An omitted ID is generated. Supply `audioSource` with the original
`startedAt` when reprocessing an existing recording. Without it, raw PCM uses provider-start
time as an approximate live origin. Microphone capture estimates offset zero from the first
PCM delivery minus its buffer duration, after permission and loading; capture/messaging latency
is not measured and the source metadata says so. Use a new source for a new recording or reset
origin. A source identifies audio, never a person.

`stop()` closes capture and drains accepted recognition work, including remaining final results. It keeps the model loaded for another start. `dispose()` releases capture, model, and worker resources and is terminal. Call `stop()` before `dispose()` when you need final results. Awaited operations can reject; handle failures in the application's event handlers.

Model weights download on first use; recognition processes audio locally.

## React ownership

`useMicrophoneTranscriber` owns microphone resources. `useMicrophoneTranscriberCallbacks`
subscribes a mounted consumer to the domain callbacks plus `onFlush`, `onClose`, and
`onLevelChange`; `useMicrophoneLevel` supplies a display meter. `getAudioSource()` makes the
current source available to a newly attached sink during a recording. A sink attached mid-unit
must explicitly decide whether an unknown Updated snapshot introduces content for its visit.

For a runtime that must receive the drain tail on unmount, pass a stable `createSink` factory
returning `{ callbacks, flush?, close }`. The hook exposes it as `sink`, forwards evidence
directly, drains active capture, disposes the model, then closes that sink. A model/factory
change creates a new sink. Ordinary callback subscriptions end on component cleanup and do
not provide this lifetime guarantee.

This manages capture resources. Use [React-RxJS](react.md#react-rxjs-bindings) separately for subscriptions to runtime observables. The [React starter](../starters/react-web.md) shows a complete application.

See the [package guide](https://github.com/katabase-ai/katakit/blob/main/pkgs/transcription/README.md)
for model capabilities, PCM and custom-engine examples, lifecycle and error handling,
non-Vite asset setup, production hosting, and application support boundaries.
