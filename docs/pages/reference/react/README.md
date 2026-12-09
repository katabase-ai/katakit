# @katakit/react

`@katakit/react` has three responsibilities:

1. Provide hooks for integrating a Katakit runtime and its observable values into a React application.
2. Provide developer tools for inspecting a running Katakit application.
3. Export developer widgets you can embed in your own application.

The developer tools and developer widgets share a focus on presenting application data. The
DevTools panel connects to observable-delivery capture; the standalone widgets
accept host-supplied data and callbacks.

## React integration hooks

Katakit provides hooks for managing a runtime from React and subscribing to its
observable values. You can use them together, or use just the subscription hooks
when your application manages the runtime outside React.

### Manage a runtime

Use `useKatakit` with an existing, unstarted instance, or `useKatakitInit` to create
an instance within the component. Both start the runtime and stop it when the
owning component unmounts.

- [`useKatakit`](use-katakit.md)
- [`useKatakitInit`](use-katakit-init.md)

### Subscribe to observable values

Use `useObservable` to collect values delivered since subscription, or
`useObservableLatest` to read the current value from a source that emits
synchronously on subscription.

Both release their view subscriptions when the component unmounts. They do not
stop the runtime or take ownership of microphones and other application resources.

- [`useObservable`](use-observable.md)
- [`useObservableLatest`](use-observable-latest.md)

## Developer tools

We provide a standard developer tool for debugging Katakit applications.
[`KatakitDevTools`](katakit-dev-tools.md) displays observables and their
call stacks in a panel you mount during development. It helps you see which
streams are delivering values, when those deliveries happen, and where they come
from. Its reference explains capture setup, inspection, navigation, and recording
lifetime.

## Developer widgets

Developer widgets are ready-to-render views for common interface needs in
voice-to-visual applications. Supply your application's data and callbacks to use
them alongside your own interface.

- [`TranscriptTurns`](transcript-turns.md): show completed, current, and provisional conversation text; optionally connect it to transcript ingestion.
- [`MicrophoneIndicator`](microphone-indicator.md): show host-supplied capture state and audio level.
- [`AudioCaptureControls`](audio-capture-controls.md): add a host-wired button, status, and error display to the indicator.

See [Developer widgets](../../developer-widgets.md) for their scope and architecture,
and the individual references above for usage and configuration.
