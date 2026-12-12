# TranscriberAdapter

A transcriber consumes one PCM stream with one selected model. A
`TranscriberAdapter` supplies the recognizer-specific implementation through
`key`, `start()`, `addAudioChunk(chunk, sampleRate)`, `stop()`, and `emitter`.
These shared types come from `@katakit/transcription`; a provider adapter, such
as [Moonshine](moonshine.md), supplies the actual implementation and event
types. The adapter may use a worker internally; applications do not have to
manage worker messages.

The emitter distributes **transient notifications** to multiple listeners.
The shared contract requires a `loading` notification with `loaded` and `total`
byte counts; [Moonshine](moonshine.md) adds recognition and error notifications.
These are not Katakit events and are not replayed by the adapter. An
application decides which results to admit into its own
[event log](../plugins/transcript-ingestion.md).

## Direct adapter use and limits

Outside React, create an adapter, subscribe to its emitter, call `start()`, and
pass PCM chunks via `addAudioChunk(samples, sampleRate)`. Moonshine's `start()`
starts its worker and requests model loading; it does **not** wait for a
model-ready acknowledgement. Stop sending audio and call `stop()` when finished.
The current Moonshine adapter's `stop()` sends a worker message without waiting
for a stop acknowledgement; it does not promise that every pending final
result has reached a consumer when that call returns. Do not close a receiving
Katakit runtime on the assumption that an awaited adapter stop has drained it.

Each Moonshine adapter instance creates its own worker/model; repeating the
same configuration for multiple streams works at the cost of separate
instances. It does not yet share a loaded model or pause a worker for reuse.
Keep capture, recognizer, listener, and runtime lifetimes explicit when
building comparisons or switching sessions. In React,
[`useTranscriber`](use-transcriber.md) owns the adapter lifecycle and
[`useTranscriberListeners`](use-transcriber-listeners.md) owns subscriptions.
