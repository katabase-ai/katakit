# moonshine

`moonshine({ arch, turnSilenceMs? })` from `@katakit/transcription/adapters/moonshine`
configures one English streaming recognizer. The available architecture names
are `tiny`, `small`, and `medium`. Moonshine's SDK defines a `base` architecture,
but its English catalog does not provide a model for it.

```ts
import { moonshine } from '@katakit/transcription/adapters/moonshine';

async function transcribe(chunks: Iterable<Float32Array>, sampleRate: number) {
  const controller = new AbortController();
  const session = moonshine({ arch: 'small' }).create();
  session.emitter.on('segment', ({ text, startMs, endMs }) => console.log(text, startMs, endMs));
  session.emitter.on('error', ({ error }) => console.error(error));

  try {
    const started = await session.start(controller.signal); // Model is ready.
    for (const samples of chunks) {
      await started.addAudioChunk(samples, sampleRate);
    }
    await started.finish?.();
  } finally {
    controller.abort();
  }
}
```

`chunks` and `sampleRate` come from the application's PCM source. Awaiting
`addAudioChunk` confirms submission, not completion of a transcript line.
`finish()` stops the current SDK stream and delivers its final line before
closing the stream. The worker retains the model for the next recording.
Aborting can discard unfinished speech; handle rejections from `start`, `finish`
and audio submission as well as emitted errors. Download progress can reach 100%
before the model is ready, and startup may succeed without a progress event.

The adapter's emitter reports `loading` with `loaded` and `total` byte counts;
`provisionalSegment` with mutable `{ text }`; `segment` with final `{ text,
startMs, endMs }`; `turnEnd` at a [turn boundary](transcriber-adapter.md#turn-boundaries);
and `error` with `{ error }`. Times are milliseconds on the
recognizer's audio clock. These provider notifications have no application
segment ID or speaker label. Supply those at the application boundary if
feeding [transcript ingestion](../plugins/transcript-ingestion.md). The shared
adapter event type includes `loading`, but other adapters may not emit
download progress and may publish different result types.

## Browser and hosting requirements

The provided adapter runs Moonshine in an inline worker. The worker imports
Moonshine WASM SDK 0.1.6 from jsDelivr; model weights download on first use.
Recognition processes audio locally, but first use is **not offline**. The
threaded WASM runtime needs a secure context (HTTPS or localhost) and a
cross-origin-isolated page. Configure the production host to send
`Cross-Origin-Opener-Policy: same-origin` and
`Cross-Origin-Embedder-Policy: require-corp`; ensure CDN resources permit this
loading under your site's CORS/CORP and content security policies. The
microphone path also needs browser microphone and AudioWorklet support. A
missing permission, unsupported environment, blocked resource, or model
failure needs an application-level error path. The React hook reports startup
failures with `error` status but does not report every rejected audio submission.

See [`createMicrophoneStream`](create-microphone-stream.md) or
[`useMicrophone`](use-microphone.md) for capture and permission, and
[`TranscriberAdapter`](transcriber-adapter.md) for listener and worker ownership. An
application with its own PCM source can use the same adapter without a
microphone.
