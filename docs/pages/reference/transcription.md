---
featureMaturity:
  level: experimental
---

# @katakit/transcription

`@katakit/transcription` recognizes speech from mono `Float32Array` PCM
samples and detects faces, hand gestures, and body poses in camera frames.
Your application owns the input source and decides how to use or record the results.

Connect [`createCameraStream`](transcription/create-camera-stream.md) to
[`gestureRecognizer`](transcription/gesture-recognizer.md),
[`faceDetector`](transcription/face-detector.md), or
[`poseLandmarker`](transcription/pose-landmarker.md). To run multiple models
on one camera, call `camera.getStream()` once per session. Each worker loads
its own model and processes frames at its own pace.

## Speech recognition

The browser [`createMicrophoneStream`](transcription/create-microphone-stream.md)
and React [`useMicrophone`](transcription/use-microphone.md) provide a source;
applications can supply their own PCM instead. A
[`TranscriberAdapter`](transcription/transcriber-adapter.md) creates a
recognizer session. Wait for its `start(signal)` promise before submitting
audio. The root entry point exports shared adapter types without importing a
provider, browser runtime, or React.

Use [`processAudio`](transcription/process-audio.md) or `useProcessedAudio` to
send noise-suppressed audio to recognition while retaining the original capture.

### Choose a speech adapter

Both adapters stream audio locally, emit provisional text, and work without
credentials. Choose Moonshine for completed lines of text or Vosk for individual
word timings. If you can't set cross-origin isolation headers, use Vosk.

| Capability                                     | [`moonshine`](transcription/moonshine.md) | [`vosk`](transcription/vosk.md) |
| ---------------------------------------------- | ----------------------------------------- | ------------------------------- |
| Language                                       | English                                   | US English                      |
| Model download on first use, excluding runtime | 51–305 MB, depending on model             | 41 MB                           |
| Download progress                              | Byte counts when available                | None                            |
| Final `segment` and its timestamps             | One line                                  | One word                        |
| Cross-origin isolation                         | Required                                  | Not required                    |

### Connect a session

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
