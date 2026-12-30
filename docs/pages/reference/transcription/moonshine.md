# moonshine

`moonshine({ arch })` from `@katakit/transcription/adapters/moonshine`
configures an English streaming recognizer. Choose it for completed lines
of text. For individual word timestamps, see [`vosk`](vosk.md).

## Configuration

Set `arch` to one of the three English streaming models. Optionally set
`turnSilenceMs` to adjust the [turn deadline](transcriber-adapter.md#turn-boundaries).
The sizes below
sum the model files in the Moonshine WASM 0.1.6 catalog, excluding the SDK
and WASM runtime. They measure file size, not memory use.

| `arch`   | Model files |
| -------- | ----------: |
| `tiny`   |     51.4 MB |
| `small`  |    165.5 MB |
| `medium` |    304.7 MB |

## Direct use

```ts
import { moonshine } from '@katakit/transcription/adapters/moonshine';

async function transcribe(chunks: Iterable<Float32Array>, sampleRate: number) {
  const controller = new AbortController();
  const session = moonshine({ arch: 'small' }).create();
  session.emitter.on('provisionalSegment', ({ text }) => console.log('Draft:', text));
  session.emitter.on('segment', ({ text, startMs, endMs }) => console.log(text, startMs, endMs));
  session.emitter.on('error', ({ error }) => console.error(error));

  try {
    const started = await session.start(controller.signal); // Model is ready.
    for (const samples of chunks) {
      await started.addAudioChunk(samples, sampleRate);
    }
  } finally {
    controller.abort(); // Unfinished speech may be lost.
  }
}
```

## Recognition events

`MoonshineEvents` describes the session's notifications:

- `loading`: `loaded` and `total` are byte counts. Progress can reach 100%
  before startup completes, or the SDK may report no progress. Await `start()`.
- `provisionalSegment`: replace the current draft with `text` when a line
  starts or changes.
- `segment`: `text` is the completed line. `startMs` and `endMs` mark its
  boundaries in milliseconds on the input audio clock.
- `turnEnd`: the session's turn deadline elapsed without another final line.
- `error`: `error` is the recognition error. Handle rejected `start` and
  `addAudioChunk` calls separately; they need not emit an event.

## Downloads and caching

Katakit creates an inline worker that imports Moonshine WASM SDK 0.1.6 from
`cdn.jsdelivr.net`. The SDK downloads the selected model from
`download.moonshine.ai` and uses the browser's [Cache API](https://cdn.jsdelivr.net/npm/@moonshine-ai/moonshine-wasm@0.1.6/dist/asset-downloader.js)
when available. Recognition runs locally. First use requires network access.

## Browser and hosting requirements

The threaded WASM runtime needs a secure context (HTTPS or localhost) and a
cross-origin-isolated page. Configure the production host to send
`Cross-Origin-Opener-Policy: same-origin` and
`Cross-Origin-Embedder-Policy: require-corp`. Allow the inline worker, SDK,
WASM execution, and model downloads in your content security policy.
Microphone capture also needs permission and AudioWorklet support.

## Limits and related APIs

Awaiting `addAudioChunk` confirms submission, not completion of a line.
Aborting can discard unfinished speech. Results have no application segment
ID or speaker label. Supply those at the application boundary if feeding
[transcript ingestion](../plugins/transcript-ingestion.md).

See [`createMicrophoneStream`](create-microphone-stream.md) or
[`useMicrophone`](use-microphone.md) for capture, and
[`useTranscriber`](use-transcriber.md) for React session ownership.
The [Moonshine project](https://github.com/moonshine-ai/moonshine#license)
documents the MIT license for the SDK and English streaming models.
