# moonshine

`moonshine({ arch })` from `@katakit/transcription/adapters/moonshine`
configures one English streaming recognizer. The available architecture names
are `tiny`, `small`, and `medium`. Moonshine's SDK defines a `base` architecture,
but its English catalog does not provide a model for it.

```ts
import { moonshine } from '@katakit/transcription/adapters/moonshine';

const adapter = moonshine({ arch: 'small' });
const onSegment = ({ text, startMs, endMs }: { text: string; startMs: number; endMs: number }) => {
  console.log(text, startMs, endMs);
};
adapter.emitter.on('segment', onSegment);

await adapter.start(); // Starts the worker and requests loading, not model readiness.
// Submit mono Float32Array chunks with their actual sample rate after loading.
// On shutdown, stop the source and remove listeners as well as stopping the adapter.
adapter.emitter.off('segment', onSegment);
await adapter.stop();
```

The adapter's emitter reports `loading` with `loaded` and `total` byte counts;
`provisionalSegment` with mutable `{ text }`; `segment` with final `{ text,
startMs, endMs }`; and `error` with `{ error }`. Times are milliseconds on the
recognizer's audio clock. These provider notifications have no application
segment ID or speaker label. Supply those at the application boundary if
feeding [transcript ingestion](../plugins/transcript-ingestion.md). The shared
adapter contract only requires the `loading` notification; other adapters may
publish different result types.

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
failure needs an application-level error path; the present React state does
not provide a full error contract.

See [`createMicrophoneStream`](create-microphone-stream.md) or
[`useMicrophone`](use-microphone.md) for capture and permission, and
[`TranscriberAdapter`](transcriber-adapter.md) for listener and worker ownership. An
application with its own PCM source can use the same adapter without a
microphone.
