# Transcription utilities

`@katakit/transcription` connects a PCM source to a recognition adapter. Import the part your application owns:

- `@katakit/transcription` exports the `TranscriberAdapter`, `TranscriberEvents`, and `LoadingEventData` types.
- `@katakit/transcription/browser` exports `createMicrophoneStream`. Call it from a user action to request microphone access and receive `{ stream, sampleRate, getLevel, stop }`.
- `@katakit/transcription/adapters/moonshine` exports `moonshine({ arch })`. Its browser worker loads the Moonshine WASM SDK from jsDelivr and downloads the selected English model on first use. Audio is processed locally.
- `@katakit/transcription/react` exports `useMicrophone`, `MicrophoneContext`, `useMicrophoneLevel`, `useTranscriber`, `useTranscriberListeners`, and the `TranscriberState` type. React is an optional peer.

## Moonshine

Subscribe to `adapter.emitter`, then call `await adapter.start()` before sending mono `Float32Array` samples with `adapter.addAudioChunk(samples, sampleRate)`. Download progress can reach 100% before the recognizer is ready. After the last chunk, keep listeners attached through `await adapter.stop()` to receive any final segments.
Stopping during startup cancels loading without waiting for a model download.
Repeated stop calls are safe; after stopping, create a new adapter for another recording.

## React

`useTranscriber` starts recognition setup on mount. Pass `microphone.stream` and `microphone.sampleRate` from `useMicrophone()` as `input` and `sampleRate`. The hook returns `{ emitter, state }`. Use `state.status === 'active'` for recognizer readiness, `microphone.enabled` for capture, and `useTranscriberListeners` for transcript events.

See the [transcription reference](../../docs/pages/reference/transcription.md) for the browser requirements, lifecycle, and events.
