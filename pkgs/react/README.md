# @katakit/react

**Realtime applications deserve realtime tools.** Start a Katakit runtime from React with
`useKatakit` or `useKatakitInit`, and inspect observable deliveries with `KatakitDevTools`.

Render `<KatakitDevTools />` from `@katakit/react` alongside your app in development.
See the [observable timeline guide](../../docs/pages/reference/react/README.md#observable-timeline)
and [Transcript turns widget](../../docs/pages/reference/react/transcript-turns.md).
The passive [microphone indicator](../../docs/pages/reference/react/microphone-indicator.md)
renders host-supplied capture state and audio levels without taking over capture.
The [audio capture controls](../../docs/pages/reference/react/audio-capture-controls.md)
compose that indicator with a host-wired button and status.

For a production-facing interval plot, render `KatakitDurationTimeline` with your own
lanes and millisecond intervals. It shares DevTools' viewport interactions without
installing an observable recorder. See the [duration timeline guide](../../docs/pages/reference/react/README.md#duration-timeline).

When developing in the workspace, run `pnpm -F @katakit/react build` before
starting a consumer. UnoCSS compiles utilities directly from JSX `className`
attributes into the distributed bundle. Consumers need no styling plugin.

Use [`useObservable(source$)`](../../docs/pages/reference/react/README.md#observable-message-history)
to render an array of all values delivered to a component, or
[`useObservableLatest(source$)`](../../docs/pages/reference/react/README.md#latest-observable-message)
to render the latest value from a source that emits immediately on subscription.
The optional microphone lifecycle hook is available from `@katakit/transcription/react`
as `useMicrophoneTranscriber`.
