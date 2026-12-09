# @katakit/react

`@katakit/react` has three responsibilities:

1. Provide hooks for integrating a Katakit runtime and its observable values into a React application.
2. Provide developer tools for inspecting a running Katakit application.
3. Export reusable widgets you can embed in your own application. See [Developer components](../../developer-components.md) for their scope and architecture.

The developer tools and widgets share a focus on presenting application data. The
DevTools panel connects to observable-delivery capture; the standalone widgets
accept host-supplied data and callbacks.

## React integration hooks

`useKatakit` and `useKatakitInit` own a component's runtime lifetime;
`useObservable` and `useObservableLatest` own only subscriptions used to render
values. Choose a runtime hook when React should start and stop the runtime. A view
of an application-owned runtime can use the observable hooks without either runtime hook.

### Runtime ownership

Use [`useKatakit`](use-katakit.md) with an existing unstarted instance, or
[`useKatakitInit`](use-katakit-init.md) to create a component-owned instance.

Both runtime hooks return `null` until startup and return the running instance
afterward. They start the instance in an effect and pass its `stop` function to
React as cleanup. Do not stop that same instance a second time. Katakit determines
the order of [plugin cleanups](../core.md#ownership-and-shutdown).

Both hooks wait until after the initial mount effects before starting the runtime,
so Strict Mode's development-only effect replay leaves it running. Unmounting
stops it once. A stopped instance cannot be reused.

### Observable message history

[`useObservable`](use-observable.md) renders all values delivered since the
view subscribed.

### Latest observable message

[`useObservableLatest`](use-observable-latest.md) renders the current value
from an observable that emits synchronously on subscription.

### Subscription ownership

The observable hooks release their view subscriptions. They do not call
`running.stop()` or dispose microphones, workers, or other application resources.
Keep those resources under their runtime or application owner; see
[ownership and shutdown](../core.md#ownership-and-shutdown).

For microphone ownership, use the separate
[`@katakit/transcription/react` hooks](../transcription.md#react-ownership).

## Developer tools

### Observable timeline

[`KatakitDevTools`](katakit-dev-tools.md) displays observable deliveries and their
stacks in a development-only panel. Its reference explains capture setup,
inspection, navigation, and recording lifetime.

## Reusable widgets

- [`TranscriptTurns`](transcript-turns.md): show completed, current, and provisional conversation text; optionally connect it to transcript ingestion.
- [`MicrophoneIndicator`](microphone-indicator.md): show host-supplied capture state and audio level.
- [`AudioCaptureControls`](audio-capture-controls.md): add a host-wired button, status, and error display to the indicator.
