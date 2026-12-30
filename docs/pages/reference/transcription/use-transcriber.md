# useTranscriber

`useTranscriber({ adapter, input, sampleRate })` from
`@katakit/transcription/react` owns a recognizer session and reads an optional
PCM source with `getStream()`. It starts the adapter on mount even without
input, so model loading can begin before microphone permission. The hook
returns `{ state, emitter }`: `state` is `idle`, `{ status: 'loading', progress }`,
`active`, or `error`. The emitter is `null` until the session is created.
`active` means `session.start(signal)` has resolved; download progress alone
does not mean the model is ready. Providers without progress events can stay
`idle` until startup completes.

## Switching models and audio sources

Changing `adapter.key` aborts the old session and starts a new one. For example,
switching Moonshine from `small` to `tiny` or switching to Vosk replaces the
recognizer. Recreating `moonshine({ arch: 'small' })` on each render keeps the
same key and session. Unmounting aborts the session. Either kind of cancellation
can discard unfinished speech.

When `input.getStream` is available and the session is active, the hook takes
its own reader. Supply `sampleRate` with the input. Changing `getStream` or
`sampleRate` cancels the reader, not the recognizer or shared microphone.
Vosk requires the same sample rate throughout a session.
If the input stream fails or the recognizer rejects a chunk, the hook reports
`error`. Supplying a new input subscription lets a ready recognizer resume.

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

Stopping the microphone here stops input without requesting a final result.
The recognizer can remain `active` while the microphone is off. Check
[`useMicrophone`](use-microphone.md) for capture and permission state.

## Handling failures

The hook sets `state.status` to `error` if `session.start()` fails for a
reason other than cancellation. Provider `error` events are separate:
[`useTranscriberListeners`](use-transcriber-listeners.md) lets a consumer
subscribe to the returned emitter. The hook does not turn a rejected
`addAudioChunk` call into an `error` state. To handle each submission
directly, see
[`TranscriberAdapter`](transcriber-adapter.md#direct-adapter-use-and-limits).
