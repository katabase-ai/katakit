# Transcription utilities

`@katakit/transcription` connects a PCM source to a recognition adapter. Import the part your application owns:

- `@katakit/transcription` exports the `TranscriptionAdapter`, `TranscriptionEvents`, and `LoadingEventData` types.
- `@katakit/transcription/browser` exports `createMicrophoneStream`. Call it from a user action to request microphone access and receive `{ stream, sampleRate, getLevel, stop }`.
- `@katakit/transcription/adapters/moonshine` exports `moonshine(arch)`. Its browser worker loads the Moonshine WASM SDK from jsDelivr and downloads the selected English model on first use. Audio is processed locally.
- `@katakit/transcription/react` exports `useMicrophone`, `useMicrophoneLevel`, `useTranscriber`, and the `TranscriberState` type. React is an optional peer.

## React

Use `useMicrophone()` to enable or disable capture and `useMicrophoneLevel(microphone)` to display its RMS level. Once a stream and sample rate are available, pass them to `useTranscriber` in a mounted child component. The hook returns the adapter's `emitter` and the session `state`.

See the [transcription reference](../../docs/pages/reference/transcription.md) for the browser requirements, lifecycle, and events.
