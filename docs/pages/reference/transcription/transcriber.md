# Transcriber configuration and lifecycle

Use `createMicrophoneTranscriber` when the browser owns the microphone, `createBrowserTranscriber` when the application supplies PCM audio, or the base `createTranscriber` API with an application-supplied engine. These adapters produce recognition callbacks; the application decides how to admit their results into [Katakit](../core.md) or another consumer.

## Configuration and output

- `model` selects a recognizer; the default is `moonshine-small`. `moonshine-tiny` and `moonshine-medium` also support streaming provisional results. `whisper-tiny` delivers final results from audio chunks.
- `assetsBaseUrl` locates the packaged worker and WASM assets; it defaults to `/transcription-assets/`. See [browser setup](browser.md) for Vite and hosting requirements.
- `onFinal(segment)` receives `{ id, sourceId, text, startMs?, endMs? }`. Times are milliseconds relative to the recognition session.
- `onProvisional(text)` receives mutable interim text where the model supports it. Keep this separate from finalized segments.
- `onState(state)` reports phase, optional loading progress, and errors. `onLevel(level)` reports microphone activity from 0 to 1.
- `onStop()` marks the end of a capture session after pending recognition has drained, including when recognition ends with an error.

## Lifecycle

Construction does not request microphone permission or download a model. `load()` optionally preloads the model. `start({ sourceId? })` loads as needed and starts a session; call it from a user action. If omitted, the source ID is generated for that session.

`stop()` closes capture and drains accepted recognition work, including remaining final results. It keeps the model loaded for another start. `dispose()` releases capture, model, and worker resources and is terminal. Call `stop()` before `dispose()` when you need final results. Awaited operations can reject; handle failures in the application's event handlers.

Model weights download on first use; recognition processes audio locally. For model capabilities, PCM and custom-engine examples, and non-Vite asset setup, see the [package guide](https://github.com/katabase-ai/katakit/blob/main/pkgs/transcription/README.md).
