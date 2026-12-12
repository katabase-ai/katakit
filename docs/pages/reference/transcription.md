---
featureMaturity:
  level: experimental
---

# @katakit/transcription

`@katakit/transcription` turns audio samples into recognition results. It does not
create a Katakit runtime, record application events, or own a transcript. Capture
and recognition have different owners:

```text
audio source ── PCM stream + sample rate ──> transcriber adapter ── results ──> application
microphone or another source                    Moonshine today                 optional transcript ingestion
```

An **input source** supplies mono `Float32Array` samples and their sample rate.
The browser [`createMicrophoneStream`](transcription/create-microphone-stream.md)
and React [`useMicrophone`](transcription/use-microphone.md) provide one such
source; an application may supply its own PCM stream. A
[`TranscriberAdapter`](transcription/transcriber-adapter.md) accepts audio chunks
for one model and publishes transient notifications. In React,
[`useTranscriber`](transcription/use-transcriber.md) manages its lifetime and
[`useTranscriberListeners`](transcription/use-transcriber-listeners.md) connects
consumers. [`moonshine`](transcription/moonshine.md) is the currently provided adapter.

Use `@katakit/transcription/browser` for microphone capture,
`@katakit/transcription/adapters/moonshine` to select a recognizer, and
`@katakit/transcription/react` for optional component ownership and listeners.
The root entry point exports shared adapter types without loading a browser
runtime or React. A page may mount a transcriber before the user enables the
microphone: model loading starts when the transcriber hook mounts, while
microphone permission is requested only when capture is enabled.

The notifications from an adapter are transient pub/sub messages, **not**
Katakit's recorded events. If the application needs replayable segments or
conversation turns, it connects the results to
[@katakit/transcript-ingestion](plugins/transcript-ingestion.md). The application
owns that connection and the Katakit runtime receiving results; neither the
recognizer nor the plugin implicitly owns the other.

Start with <a id="browser-capture"></a>[`createMicrophoneStream`](transcription/create-microphone-stream.md)
or [`useMicrophone`](transcription/use-microphone.md), then
<a id="react-ownership"></a>[`useTranscriber`](transcription/use-transcriber.md)
and [`useTranscriberListeners`](transcription/use-transcriber-listeners.md).
See [`TranscriberAdapter`](transcription/transcriber-adapter.md) for direct
integration and <a id="moonshine"></a>[`moonshine`](transcription/moonshine.md)
for the provided model.
The package
[README](https://github.com/katabase-ai/katakit/blob/main/pkgs/transcription/README.md)
lists its public entry points.
