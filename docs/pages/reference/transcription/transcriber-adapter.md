# TranscriberAdapter

`TranscriberAdapter<T>` is the shared contract exported by
`@katakit/transcription`. An adapter has a stable `key` and `create()`, which
returns a session with an `emitter` and `start(signal)`. Await `start()` before
submitting PCM: it resolves to a `StartedTranscriberAdapter` with
`addAudioChunk(chunk, sampleRate)` and an optional `finish()` operation.
Aborting the signal releases the recognizer's resources.

The emitter distributes **transient notifications**. The shared
`TranscriberEvents` type includes `loading` with `loaded` and `total` byte
counts; not every provider emits download progress. [`moonshine`](moonshine.md)
and [`vosk`](vosk.md) publish recognition and error events. Notifications are
not Katakit events: an application decides which results to admit into its
own [event log](../plugins/transcript-ingestion.md).

## Turn boundaries

Moonshine and Vosk emit `turnEnd` with no payload after `turnSilenceMs`
without another final `segment` (default: 1,400 ms). Each session measures
time between deliveries. Drafts and audio timestamps do not affect the
deadline. The delay must be finite and nonnegative; zero schedules the
boundary on the next timer tick.

Pausing capture leaves the timer running. Aborting the session cancels it.
If you replace an adapter while retaining the transcript, call
[`input.completeTurn()`](../plugins/transcript-ingestion/conversation-turn.md)
to finish any pending turn before starting the next session.

## Direct adapter use and limits

Outside React, create an adapter, call `create()`, subscribe to its emitter,
and await `session.start(controller.signal)`. Pass mono PCM chunks to the
returned `addAudioChunk(samples, sampleRate)` method, awaiting submissions
that return promises. `start()` confirms readiness, not a completed utterance.
At the end of a recording, close the capture source and await all writes.
Keep the listeners attached while you `await started.finish?.()`. Moonshine
and Vosk deliver the remaining final segments and emit `turnEnd` if a turn is
pending. Calling `finish()` again without new input adds no events. Wait for
it to resolve before submitting the next recording: the audio clock resets,
and the model stays loaded. Other adapters may omit `finish`.

Call `controller.abort()` to release the model, cancel a pending download, or
interrupt finalization. If finalization fails, abort and start a new session.
See [`moonshine`](moonshine.md) for a direct-use example.

An audio submission confirms delivery to the recognizer, **not** completion
of a transcript line. If the application sends final results to a Katakit
runtime, allow accepted results to reach it before stopping that runtime;
aborting recognition is not a guarantee that unfinished speech will finalize.
In React, [`useTranscriber`](use-transcriber.md) owns the session lifetime and
[`useTranscriberListeners`](use-transcriber-listeners.md) owns subscriptions.
