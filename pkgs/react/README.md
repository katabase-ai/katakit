# @katakit/react

**Realtime applications deserve realtime tools.** Start a Katakit runtime from React with
`useKatakit` or `useKatakitInit`, and inspect observable deliveries with `KatakitDevTools`.

Render `<KatakitDevTools />` from `@katakit/react` alongside your app in development.
See the [KatakitDevTools reference](../../docs/pages/reference/react/katakit-dev-tools.md)
and [Transcript turns widget](../../docs/pages/reference/react/transcript-turns.md).
The passive [microphone indicator](../../docs/pages/reference/react/microphone-indicator.md)
renders host-supplied capture state and audio levels without taking over capture.
The [audio capture controls](../../docs/pages/reference/react/audio-capture-controls.md)
compose indicators with host-wired actions and status. Microphone and single-source
modes have one capture action; multiple-sources mode shows an indicator and menu
per captured instance. All modes keep selection separate from capture.

When developing in the workspace, run `pnpm -F @katakit/react build` before
starting a consumer. UnoCSS compiles utilities directly from JSX `className`
attributes into the distributed bundle. Consumers need no styling plugin.

Use [`useObservable(source$)`](../../docs/pages/reference/react/use-observable.md)
to render an array of all values delivered to a component, or
[`useObservableLatest(source$)`](../../docs/pages/reference/react/use-observable-latest.md)
to render the latest value from a source that emits immediately on subscription.
For speech input, use [`useMicrophone` and `useTranscriber`](../../docs/pages/reference/transcription.md#react-ownership)
from `@katakit/transcription/react`. The microphone owns capture; the transcriber reports
when the recognizer is ready to accept audio.
