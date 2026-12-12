# useTranscriber

`useTranscriber({ adapter, input, sampleRate })` from
`@katakit/transcription/react` owns an adapter and reads an optional PCM stream.
It starts the adapter on mount even without input, so model loading can begin
before a user grants microphone permission. The hook returns `{ state, emitter }`:
`state` is `idle`, `{ status: 'loading', progress }`, or `active`. `active` is
currently inferred from download progress, not a separate worker-ready
acknowledgement; it is not a general readiness protocol for other adapters.

When `input` is available and the hook considers the adapter active, it takes
the stream reader and submits chunks with `sampleRate`. Replacing or removing
the input cancels the reader (which may release a microphone source), but does
not stop the adapter. Unmounting or changing the adapter's `key` stops the old
adapter; a new key starts its replacement. The hook does not offer a
pause/resume or shared model-cache lifecycle.

```tsx
import { useMemo } from 'react';
import { moonshine } from '@katakit/transcription/adapters/moonshine';
import { useMicrophone, useTranscriber } from '@katakit/transcription/react';

function Recognition({
  input,
  sampleRate,
}: {
  input?: ReadableStream<Float32Array>;
  sampleRate?: number;
}) {
  const adapter = useMemo(() => moonshine({ arch: 'small' }), []);
  const transcriber = useTranscriber({ adapter, input, sampleRate });
  return <output>{transcriber.state.status}</output>;
}

function Recorder() {
  const microphone = useMicrophone();
  return (
    <>
      <button onClick={() => void microphone.enable()}>Enable microphone</button>
      <button onClick={() => microphone.disable()}>Stop microphone</button>
      <Recognition input={microphone.stream} sampleRate={microphone.sampleRate} />
    </>
  );
}
```

`Recognition` stays mounted while the microphone is off and does not request
capture permission. [`useMicrophone`](use-microphone.md) owns capture;
[`useTranscriberListeners`](use-transcriber-listeners.md) lets a consumer
subscribe to the returned emitter. For direct adapter use outside React, see
[`TranscriberAdapter`](transcriber-adapter.md#direct-adapter-use-and-limits).
