# @katakit/react

`@katakit/react` has three responsibilities:

1. Provide hooks for integrating a Katakit runtime and its observable values into a React application.
2. Provide developer tools for inspecting a running Katakit application.
3. Export reusable widgets you can embed in your own application. See [Developer components](../../developer-components.md) for their scope and architecture.

The developer tools and widgets share a focus on presenting application data. The
DevTools panel connects to observable-delivery capture; the standalone widgets
accept host-supplied data and callbacks.

## React integration hooks

The [React hooks reference](hooks.md) covers all four hooks and distinguishes
runtime ownership from view subscriptions.

### Runtime ownership

Use [`useKatakit`](hooks.md#usekatakit) with an existing unstarted instance, or
[`useKatakitInit`](hooks.md#usekatakitinit) to create a component-owned instance.
Both start the runtime and stop it when the owning component unmounts.

### Observable message history

[`useObservable`](hooks.md#useobservable) renders all values delivered since the
view subscribed.

### Latest observable message

[`useObservableLatest`](hooks.md#useobservablelatest) renders the current value
from an observable that emits synchronously on subscription.

## Developer tools

### Observable timeline

[`KatakitDevTools`](katakit-dev-tools.md) displays observable deliveries and their
stacks in a development-only panel. Its reference explains capture setup,
inspection, navigation, and recording lifetime.

## Reusable widgets

- [`TranscriptTurns`](transcript-turns.md): show completed, current, and provisional conversation text; optionally connect it to transcript ingestion.
- [`MicrophoneIndicator`](microphone-indicator.md): show host-supplied capture state and audio level.
- [`AudioCaptureControls`](audio-capture-controls.md): add a host-wired button, status, and error display to the indicator.

## Related integrations

### React-RxJS bindings

[React-RxJS bindings](react-rxjs.md) provide an external alternative to the Katakit
observable hooks, with `bind` and `Subscribe` examples and ownership guidance.

#### Minimal example

Follow the [counter example](react-rxjs.md#minimal-example) to bind a runtime
observable to a React view.

#### Subscription ownership

See [React-RxJS subscription ownership](react-rxjs.md#subscription-ownership) for
boundary cleanup and the resources that remain application-owned.

### Connect microphone input

The separate [`@katakit/transcription/react` hooks](../transcription.md#react-ownership)
own microphone capture and expose recognition callbacks and audio levels. They do
not own the Katakit runtime. See the
[package example](https://github.com/katabase-ai/katakit/blob/main/pkgs/transcription/README.md#react)
for hook usage, or the [React web starter](../../starters/react-web.md) for a complete
input-to-view application.
