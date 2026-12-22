---
featureMaturity:
  level: experimental
---

# @katakit/transcription

`@katakit/transcription` turns mono `Float32Array` PCM samples and their sample
rate into recognition results. It does not create a Katakit runtime, record
events, or own a transcript. An application owns its audio source and connects
recognition results to its consumers.

The browser [`createMicrophoneStream`](transcription/create-microphone-stream.md)
and React [`useMicrophone`](transcription/use-microphone.md) provide a source;
applications can supply their own PCM instead. A
[`TranscriberAdapter`](transcription/transcriber-adapter.md) creates a
recognizer session. Wait for its `start(signal)` promise before submitting
audio. The root entry point exports shared adapter types without importing a
provider, browser runtime, or React.

Choose [`moonshine`](transcription/moonshine.md) for English streaming
recognition with a `tiny`, `small`, or `medium` model, or
[`vosk`](transcription/vosk.md) for US English recognition with word-timed
final results. Both models run locally after their first-use downloads;
their hosting requirements differ.

In React, [`useTranscriber`](transcription/use-transcriber.md) starts a
recognizer on mount, reports readiness separately from microphone capture,
and reads an available input stream.
[`useTranscriberListeners`](transcription/use-transcriber-listeners.md)
connects the results to the component that consumes them.

<a id="events-and-failures"></a>Recognizer notifications are transient,
**not** Katakit's recorded events. Providers publish errors through their
session emitters; see [`TranscriberAdapter`](transcription/transcriber-adapter.md)
for the shared contract and provider pages for their events.
For replayable segments and conversation turns, the application can forward
results to [@katakit/transcript-ingestion](plugins/transcript-ingestion.md).
The application owns that connection and the receiving runtime.

Start with <a id="browser-capture"></a>[`createMicrophoneStream`](transcription/create-microphone-stream.md)
or [`useMicrophone`](transcription/use-microphone.md), then
<a id="react-ownership"></a>[`useTranscriber`](transcription/use-transcriber.md)
and [`useTranscriberListeners`](transcription/use-transcriber-listeners.md).
See [`TranscriberAdapter`](transcription/transcriber-adapter.md) for direct
integration, <a id="moonshine"></a>[`moonshine`](transcription/moonshine.md)
and <a id="vosk"></a>[`vosk`](transcription/vosk.md) for provider setup.
The package [README](https://github.com/katabase-ai/katakit/blob/main/pkgs/transcription/README.md)
lists public entry points.

For gesture or pose detection, the browser entry point also provides
[`createCameraStream`](transcription/create-camera-stream.md). It delivers
video frames to your model independently of speech recognition.
