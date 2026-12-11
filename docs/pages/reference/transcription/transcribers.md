# Transcribers and listeners

A transcriber consumes one PCM stream with one selected model. A
`TranscriberAdapter` supplies the recognizer-specific implementation through
`key`, `start()`, `addAudioChunk(chunk, sampleRate)`, `stop()`, and `emitter`.
These shared types come from `@katakit/transcription`; a provider adapter, such
as [Moonshine](moonshine.md), supplies the actual implementation and event
types. The adapter may use a worker internally; applications do not have to
manage worker messages.

The emitter distributes **transient notifications** to multiple listeners.
They are not Katakit events and are not replayed by the adapter. An application
decides which results to admit into its own
[event log](../plugins/transcript-ingestion.md).

## React ownership

`useTranscriber({ adapter, input, sampleRate })` starts its adapter when the
component mounts, even if `input` is not yet available. Model loading can thus
begin before a user grants microphone permission. When the adapter reports
loading progress, the hook exposes `{ status: 'loading', progress }`; it also
returns `idle` and `active` states and the adapter's `emitter`. `active` is
currently inferred from reported download progress, not from a separate
worker-ready acknowledgement; do not treat it as a general readiness protocol
for other adapters.

Once the input is available and the hook considers the adapter active, it
reads that stream and passes chunks with `sampleRate` to the adapter. The hook
owns this reader, not the source itself. Replacing or removing the input
cancels the reader (which may also release a microphone source), but does not
stop the adapter. Unmounting the hook or changing the adapter's `key` stops
the old adapter; a new key starts the replacement. This version does not
expose a pause/resume or shared model-cache lifecycle.

```tsx
import { useMemo } from 'react';
import { moonshine } from '@katakit/transcription/adapters/moonshine';
import {
  useMicrophone,
  useTranscriber,
  useTranscriberListeners,
} from '@katakit/transcription/react';

function Recognition({
  input,
  sampleRate,
}: {
  input?: ReadableStream<Float32Array>;
  sampleRate?: number;
}) {
  const adapter = useMemo(() => moonshine({ arch: 'small' }), []);
  const transcriber = useTranscriber({ adapter, input, sampleRate });
  useTranscriberListeners(transcriber, {
    segment: ({ text }) => console.log('Final:', text),
    provisionalSegment: ({ text }) => console.log('Preview:', text),
  });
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

`Recognition` stays mounted when the microphone is off, so it can start
loading the model on page entry. It does not request capture permission.
`useTranscriberListeners(transcriber, handlers)` attaches listeners in a
descendant that needs the results, rather than forcing the capture owner to
know its consumer. Unmount that listener before the receiving application
runtime stops or restarts; otherwise late messages can target the wrong
runtime. See the [ingestion connection](../plugins/transcript-ingestion.md)
for adapting final segments into recorded events.

## Direct adapter use and limits

Outside React, create an adapter, subscribe to its emitter, call `start()`, and
pass PCM chunks via `addAudioChunk(samples, sampleRate)`. `start()` starts its
worker and requests model loading; it does **not** wait for a model-ready
acknowledgement. Stop sending audio and call `stop()` when finished. The
current Moonshine adapter's `stop()` sends a worker message without waiting
for a stop acknowledgement; it does not promise that every pending final
result has reached a consumer when that call returns. Do not close a receiving
Katakit runtime on the assumption that an awaited adapter stop has drained it.

Each Moonshine adapter instance creates its own worker/model; repeating the
same configuration for multiple streams works at the cost of separate
instances. It does not yet share a loaded model or pause a worker for reuse.
Keep capture, recognizer, listener, and runtime lifetimes explicit when
building comparisons or switching sessions.
