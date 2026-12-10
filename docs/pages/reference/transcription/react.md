# React microphone integration

The optional `@katakit/transcription/react` hooks manage browser capture for a React component. They do not create or own a Katakit runtime.

## React ownership

`useMicrophoneTranscriber({ model })` owns capture for a component's lifetime. It returns `state`, `listening`, `busy`, `toggle`, and an event emitter. Pass the result to `useMicrophoneTranscriberCallbacks` for final segments (`onTranscriptionSegment`), provisional text, and capture lifecycle notifications, or to `useMicrophoneLevel` for a meter. `onFlush` means recognition has drained, not that the Katakit runtime has stopped. The hook releases its transcriber on unmount; the application owns the runtime receiving its results.

This manages capture resources. Use [Katakit's observable hooks](../react/README.md#react-integration-hooks) separately for subscriptions to runtime observables. The [React starter](../../starters/react-web.md) shows a complete application. For the underlying recognition callbacks and lifecycle, see [transcriber configuration](transcriber.md).
