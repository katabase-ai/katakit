# @katakit/transcription

`@katakit/transcription` provides Moonshine and Whisper speech recognition independently of React, RxJS, and the Katakit plugin system. Browser applications can use its microphone helper; applications with their own PCM source can use `createBrowserTranscriber` or supply an engine to the base `createTranscriber` API. The [transcript ingestion plugin](plugins/transcript-ingestion.md) can optionally group finalized text into conversation turns.

Choose the integration you need:

- [Browser setup and microphone capture](transcription/browser.md) — package assets, host requirements, and a first capture.
- [Transcriber configuration and lifecycle](transcription/transcriber.md) — model selection, callbacks, start/stop, and disposal.
- [React microphone integration](transcription/react.md) — hooks, capture ownership, and runtime boundaries.

The [React starter](../starters/react-web.md) wires recognition to a running Katakit application. For PCM and custom-engine examples, see the [package guide](https://github.com/katabase-ai/katakit/blob/main/pkgs/transcription/README.md).

## Browser quick start

See [browser setup](transcription/browser.md#browser-quick-start) to package runtime assets and start microphone capture.

## Configuration and output

See [transcriber configuration](transcription/transcriber.md#configuration-and-output) for models and callback shapes.

## Lifecycle

See [transcriber lifecycle](transcription/transcriber.md#lifecycle) for loading, stopping, and releasing recognition resources.

## React ownership

See [React microphone integration](transcription/react.md#react-ownership) for hook lifetime and separation from Katakit runtime subscriptions.
