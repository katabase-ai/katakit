# @katakit/react

**Realtime applications deserve realtime tools.** Start a Katakit runtime from React with
`useKatakit` or `useKatakitInit`, and inspect observable deliveries with `KatakitDevTools`.
The richer workbench vision—live state, execution timelines, and conversation-input testing—is
not part of the released package; see the [workbench availability](../../docs/pages/reference/react.md#developer-workbench).

Render `<KatakitDevTools />` from `@katakit/react` alongside your app in development.
See the [observable timeline guide](../../docs/pages/reference/react.md#observable-timeline).

For a production-facing interval plot, render `KatakitDurationTimeline` with your own
lanes and millisecond intervals. It shares DevTools' viewport interactions without
installing an observable recorder. See the [duration timeline guide](../../docs/pages/reference/react.md#duration-timeline).

When developing in the workspace, run `pnpm -F @katakit/react build` before
starting a consumer. UnoCSS compiles utilities directly from JSX `className`
attributes into the distributed bundle. Consumers need no styling plugin.

Use [`useObservable(source$)`](../../docs/pages/reference/react.md#observable-message-history)
to render an array of all values delivered to a component, or
[`useObservableLatest(source$)`](../../docs/pages/reference/react.md#latest-observable-message)
to render the latest value from a source that emits immediately on subscription.
The optional microphone lifecycle hook is available from `@katakit/transcription/react`
as `useMicrophoneTranscriber`.
