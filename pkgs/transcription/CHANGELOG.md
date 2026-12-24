# Changelog

## 0.3.0

- **Breaking:** Replace `createTranscriber`, `createBrowserTranscriber` and `createMicrophoneTranscriber` with adapter sessions. Call `adapter.create()`, subscribe to `session.emitter`, await `session.start(signal)`, then pass PCM to `addAudioChunk(samples, sampleRate)`. Stop capture separately. Aborting the session can discard unfinished speech.
- **Breaking:** Replace the model catalog, `/moonshine` and `/whisper` with `moonshine({ arch: 'small' })` from `/adapters/moonshine` or `vosk()` from `/adapters/vosk`. Whisper is removed. Remove `/vite` and `/assets` setup and `/package.json` imports. Models download on first use. Moonshine loads its SDK from jsDelivr and still requires cross-origin isolation.
- **Breaking:** In React, replace `useMicrophoneTranscriber` and its callbacks with `useMicrophone`, `useTranscriber` and `useTranscriberListeners`. Use `MicrophoneContext` for shared capture and pass the microphone to `useMicrophoneLevel`.
- Listen for `provisionalSegment`, `segment` and `turnEnd`. Supply IDs and speaker labels when forwarding final segments to ingestion. Vosk emits one timed segment per final word. Both adapters default to 1,400 ms between final segments before ending a turn.
- Share microphone input with `createMicrophoneStream`, which requests echo cancellation and noise suppression. Use `createCameraStream` with `/adapters/mediapipe` for hand gestures, face detection and body pose landmarks.

## 0.2.0

- **Breaking change in `@katakit/transcription/react`:** `useMicrophoneTranscriber` no longer takes `createSink` or returns `sink` and `level`. Pass the returned transcriber to `useMicrophoneTranscriberCallbacks` for segment and lifecycle handlers, and to `useMicrophoneLevel` for meter updates.
- Share the transcriber across components with `MicrophoneTranscriberContext`.

## 0.1.0

- Initial release of callback-based PCM and browser microphone transcription using Moonshine and Whisper.
- Ship worker, AudioWorklet, and WASM assets with copying and Vite integration helpers.
- Provide an optional React microphone hook and explicit loading, start, stop, and disposal APIs.
- Download model weights on first use; weights are not bundled.
