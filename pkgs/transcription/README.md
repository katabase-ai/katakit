# Transcription utilities

`@katakit/transcription` connects PCM audio to speech recognizers and camera frames to models for hand gestures, faces, and body poses. Import the part your application owns:

- `@katakit/transcription` exports the `TranscriberAdapter`, `TranscriberEvents`, and `LoadingEventData` types.
- `@katakit/transcription/audio` exports `processAudio`, `rnnoise`, and the `AudioSource`, `ProcessedAudio`, `AudioProcessor`, and `AudioProcessorSession` types. [Process a separate audio branch](../../docs/pages/reference/transcription/process-audio.md) with one session per stage. RNNoise loads a browser WASM module from jsDelivr on demand.
- `useProcessedAudio` from `@katakit/transcription/react` owns a pipeline independently of capture and recognition. Request `useMicrophone({ noiseSuppression: false })` to avoid stacking browser and local suppression; check the reported setting.
- `@katakit/transcription/browser` exports `createMicrophoneStream`. Call it from a user action to request microphone access and receive `{ getStream, sampleRate, getLevel, stop }`. Call `getStream()` once per consumer.
- [`createMicrophoneSession`](../../docs/pages/reference/transcription/create-microphone-stream.md#cancel-a-pending-microphone-request) shares pending permission requests and releases late grants after cancellation. `useMicrophone` uses the same session in React.
- The same browser entry point exports [`createCameraStream`](../../docs/pages/reference/transcription/create-camera-stream.md). Call `getStream()` once per model for an independent `ReadableStream<VideoFrame>`. Call `stop()` to release the camera.
- `@katakit/transcription/adapters/mediapipe` exports [`gestureRecognizer()`](../../docs/pages/reference/transcription/gesture-recognizer.md), [`faceDetector()`](../../docs/pages/reference/transcription/face-detector.md), and [`poseLandmarker()`](../../docs/pages/reference/transcription/pose-landmarker.md). Each session loads MediaPipe Tasks Vision and its own model on startup. `await started.addVideoFrame(frame)` transfers the frame to the worker, which processes it locally and closes it.
- `@katakit/transcription/adapters/moonshine` exports `moonshine({ arch })`. Its browser worker loads the Moonshine WASM SDK from jsDelivr and downloads the selected English model on first use. Audio is processed locally.
- `@katakit/transcription/adapters/vosk` exports `vosk()`. Starting a session loads the browser SDK on demand and downloads Vosk Small US English from `ccoreilly.github.io` on first use. The worker runs locally and reports a timed segment for each final word.
- `@katakit/transcription/react` exports `useMicrophone`, `MicrophoneContext`, `useMicrophoneLevel`, `useTranscriber`, `useTranscriberListeners`, and the `TranscriberState` type. React is an optional peer.

## Speech recognition sessions

Call `const session = adapter.create()`, subscribe to `session.emitter`, then call `const started = await session.start(controller.signal)` before sending mono `Float32Array` samples with `await started.addAudioChunk(samples, sampleRate)`. Abort the controller to cancel the session.

Moonshine and Vosk emit `turnEnd` after 1400 ms without another final `segment`. Set `turnSilenceMs` on either adapter to change the delay. With transcript ingestion, connect `session.emitter.on('turnEnd', input.completeTurn)` alongside your segment listener.

## React

`useTranscriber` starts recognition setup on mount. Pass the object returned by `useMicrophone()` as `input` and `microphone.sampleRate` as `sampleRate`. The hook returns `{ emitter, state }`. Use `state.status === 'active'` for recognizer readiness, `microphone.enabled` for capture, and `useTranscriberListeners` for transcript events.

See the [transcription reference](../../docs/pages/reference/transcription.md) for the browser requirements, lifecycle, and events.
To add a speech recognizer, see the [transcription adapter guide](../../docs/pages/contributing/development/transcription-adapters.md).
