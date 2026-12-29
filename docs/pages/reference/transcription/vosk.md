# vosk

`vosk()` from `@katakit/transcription/adapters/vosk` creates a Vosk Small US
English recognizer. It emits provisional text and word-timed final segments.
Unlike [`moonshine`](moonshine.md), it does not report download byte progress.

```ts
import { vosk } from '@katakit/transcription/adapters/vosk';

async function transcribe(chunks: Iterable<Float32Array>, sampleRate: number) {
  const controller = new AbortController();
  const session = vosk({ turnSilenceMs: 900 }).create();
  session.emitter.on('provisionalSegment', ({ text }) => console.log('Draft:', text));
  session.emitter.on('segment', ({ text, startMs, endMs }) => console.log(text, startMs, endMs));
  session.emitter.on('turnEnd', () => console.log('Turn complete'));
  session.emitter.on('error', ({ error }) => console.error(error));

  try {
    const started = await session.start(controller.signal);
    for (const samples of chunks) {
      await started.addAudioChunk(samples, sampleRate);
    }
    await started.finish?.();
  } finally {
    controller.abort();
  }
}
```

`VoskEvents` includes `provisionalSegment`, `segment`, `turnEnd`, and `error`.
Words in one result share a [turn deadline](transcriber-adapter.md#turn-boundaries). A final
`segment` carries one word's `text`, `startMs`, and `endMs` on the input audio
clock. Keep the sample rate constant within a recording; a mismatch is rejected.
`finish()` waits for queued results and the recognizer's final result, then
releases that recognizer while retaining the model.
Await `start` for readiness and handle rejected calls as well as `error`
events. In React, pass `adapter: vosk()` to
[`useTranscriber`](use-transcriber.md); unmounting aborts the session.

The adapter uses `vosk-browser`; first use downloads the Vosk Small US English
0.15 model (about 41 MB) from `ccoreilly.github.io`. The SDK uses IndexedDB for model
storage and runs WASM locally in its own Blob worker. Allow the model host,
`blob:` workers, and WASM execution in the site's content security policy.
Unlike Moonshine, Vosk does not require cross-origin isolation. First use is
not offline; consult the [package guide](https://github.com/katabase-ai/katakit/blob/main/pkgs/transcription/README.md)
for runtime and hosting requirements.
