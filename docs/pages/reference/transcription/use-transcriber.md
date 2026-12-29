# useTranscriber

`useTranscriber({ adapter, input, sampleRate })` from
`@katakit/transcription/react` owns a recognizer session and reads an optional
PCM source with `getStream()`. It starts the adapter on mount even without
input, so model loading can begin before microphone permission. The hook
returns `{ state, emitter, finish }`: `state` is `idle`, `{ status: 'loading', progress }`,
`active`, or `error`. The emitter is `null` until the session is created.
`active` means `session.start(signal)` has resolved; download progress alone
does not mean the model is ready. Providers without progress events can stay
`idle` until startup completes.

When `input.getStream` is available and the session is active, the hook takes
its own stream reader and submits chunks with `sampleRate`. Replacing or
removing the input cancels that reader, but does not stop shared microphone
capture or the adapter. Unmounting or changing `adapter.key` aborts the old
session; a new key starts its replacement.

For an input you control, close the producer so its readers reach end of
stream, then `await transcriber.finish?.()` **before** removing the input or
unmounting. The hook waits for queued audio and the last write, then asks the
adapter to finalize the recording. If the producer stays open, that wait can
continue indefinitely. `finish` is available when the active adapter supports
it. A simple microphone toggle below only attaches and detaches capture.

```tsx
import { moonshine } from '@katakit/transcription/adapters/moonshine';
import { useMicrophone, useTranscriber } from '@katakit/transcription/react';

function Recorder() {
  const microphone = useMicrophone();
  const transcriber = useTranscriber({
    adapter: moonshine({ arch: 'small' }),
    input: microphone,
    sampleRate: microphone.sampleRate,
  });
  return (
    <>
      <button onClick={() => void microphone.enable()}>Enable microphone</button>
      <button onClick={() => microphone.disable()}>Stop microphone</button>
      <output>{transcriber.state.status}</output>
    </>
  );
}
```

The transcriber remains mounted while the microphone is off and does not
request capture permission. [`useMicrophone`](use-microphone.md) owns capture;
[`useTranscriberListeners`](use-transcriber-listeners.md) lets a consumer
subscribe to the returned emitter. For direct adapter use outside React, see
[`TranscriberAdapter`](transcriber-adapter.md#direct-adapter-use-and-limits).
