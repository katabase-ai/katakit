# TranscriberAdapter

`TranscriberAdapter<T>` is the shared contract exported by
`@katakit/transcription`. Its `key` identifies a recognizer configuration.
[`useTranscriber`](use-transcriber.md) replaces the session when the key
changes. Calling `create()` directly always creates a separate session, even
for the same key.

Each session has an `emitter` and `start(signal)`. Await `start()` before
submitting PCM: it resolves to a `StartedTranscriberAdapter` with
`addAudioChunk(chunk, sampleRate)`. Aborting the signal releases the
recognizer's resources; there is no `stop()` method on this contract.

## Shared and provider-specific events

The emitter distributes **transient notifications**. The shared
`TranscriberEvents` type includes `loading` with `loaded` and `total` byte
counts; not every provider emits download progress. [`moonshine`](moonshine.md)
and [`vosk`](vosk.md) publish recognition and error events. Notifications are
not Katakit events: an application decides which results to admit into its
own [event log](../plugins/transcript-ingestion.md).

The type parameter `T` describes the adapter's events. Both built-in adapters
emit `provisionalSegment` for a draft that can change and `segment` for final
text. A final segment covers one Moonshine line or one Vosk word. Its
timestamps locate that text in the audio, not when the callback ran.
Don't use the number of callbacks to count utterances or conversation turns.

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
Cancel by calling `controller.abort()` when the session ends; cancellation may
discard unfinished speech. Capture and recognizer resources have separate
owners: close the microphone separately. See [`moonshine`](moonshine.md) for
a direct-use example.

An audio submission confirms delivery to the recognizer, **not** completion
of a transcript line. If the application sends final results to a Katakit
runtime, allow accepted results to reach it before stopping that runtime;
aborting recognition is not a guarantee that unfinished speech will finalize.
In React, [`useTranscriber`](use-transcriber.md) owns the session lifetime and
[`useTranscriberListeners`](use-transcriber-listeners.md) owns subscriptions.

To implement a provider, see [Transcription adapters](../../contributing/development/transcription-adapters.md)
for worker ownership, startup, and cleanup.
