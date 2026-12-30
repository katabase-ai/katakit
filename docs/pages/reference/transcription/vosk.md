# vosk

`vosk()` from `@katakit/transcription/adapters/vosk` creates a Vosk Small US
English recognizer. It emits provisional text and word-timed final segments.
For completed lines of text, see [`moonshine`](moonshine.md).

## Configuration

`vosk()` uses Small US English 0.15. Optionally set `turnSilenceMs` to adjust
the [turn deadline](transcriber-adapter.md#turn-boundaries). Keep the sample
rate constant within a session: the first chunk sets the rate and later
chunks with a different rate throw an error.

## Direct use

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
  } finally {
    controller.abort(); // Unfinished speech may be lost.
  }
}
```

## Recognition events

`VoskEvents` describes the session's notifications. Vosk reports no download
byte counts. Await `start()` for readiness.

- `provisionalSegment`: replace the current draft with `text`. The adapter
  skips consecutive identical drafts within a result.
- `segment`: when Vosk finalizes a result, the adapter emits one event per
  word in order. Each carries `text`, `startMs`, and `endMs`. Several events
  can arrive together even though the words have different timestamps in
  the input audio.
- `turnEnd`: the turn deadline elapsed without another final result. All
  words in one result share a deadline.
- `error`: `error` is the recognition error. Also handle startup failures
  and errors thrown when submitting audio.

## Downloads and caching

The `vosk-browser` SDK downloads the [model archive](https://ccoreilly.github.io/vosk-browser/models/vosk-model-small-en-us-0.15.tar.gz)
(41.2 MB) on first use and stores the model in IndexedDB. Recognition runs
locally. First use requires network access.

## Browser and hosting requirements

The SDK runs WASM in its own Blob worker. Allow `ccoreilly.github.io`,
`blob:` workers, and WASM execution in your content security policy.
Vosk does not require cross-origin isolation. Browser microphone capture
still requires a secure context, permission, and AudioWorklet support.

## Limits and related APIs

Submitting a chunk does not wait for a final result. Aborting can discard
unfinished speech. The adapter exposes neither vocabulary constraints nor
word confidence scores.

In React, pass `adapter: vosk()` to [`useTranscriber`](use-transcriber.md).
The [community browser SDK](https://github.com/ccoreilly/vosk-browser) and
[Small US English 0.15 model](https://alphacephei.com/vosk/models) both use
the Apache 2.0 license.
