# @katakit/react

`@katakit/react` has three responsibilities:

1. Provide hooks for integrating a Katakit runtime and its observable values into a React application.
2. Provide developer tools for inspecting a running Katakit application.
3. Export reusable widgets you can embed in your own application. See [Developer components](../../developer-components.md) for their scope and architecture.

The developer tools and widgets share a focus on presenting application data. The
DevTools panel connects to observable-delivery capture; the standalone widgets
accept host-supplied data and callbacks.

## In this section

### Reusable widgets

- [Transcript turns](transcript-turns.md): show completed and in-progress conversation text; optionally bind it to transcript ingestion.
- [Microphone indicator](microphone-indicator.md): show host-supplied capture state and audio level.
- [Audio capture controls](audio-capture-controls.md): add a host-wired button, status, and error display to the indicator.

### Runtime and diagnostics

- [Runtime ownership](#runtime-ownership): start and stop a component-owned Katakit instance with `useKatakit` or `useKatakitInit`.
- [Observable message history](#observable-message-history) and [latest observable message](#latest-observable-message): subscribe to runtime values from React.
- [Observable timeline](#observable-timeline): inspect deliveries with `KatakitDevTools` during development.
- [React-RxJS bindings](#react-rxjs-bindings) and [microphone input](#connect-microphone-input): alternative subscriptions and a separately owned input hook.

## Runtime ownership

`useKatakit(kit)` starts a component-owned Katakit instance in a React effect;
`useKatakitInit(() => makeKatakit(config))` also creates the instance. The hooks
return `null` until startup and pass the running instance's `stop` to React as
the effect cleanup. A component using either hook should not stop the same
instance a second time. Katakit, rather than React, determines the order of
[plugin cleanups](../core.md#ownership-and-shutdown).

Pass a stable, unstarted instance to `useKatakit`. Both hooks wait until after
the initial mount effects before starting the runtime, so Strict Mode's
development-only effect replay leaves it running. Unmounting stops it once.
Passing a fresh instance to `useKatakit` stops the previous one; a stopped
instance cannot be reused.

## Observable message history

Use `useObservable` when a component needs every delivery from a stream:

```tsx
import { useObservable } from '@katakit/react';
import type { Observable } from 'rxjs';

function MessageLog({ messages$ }: { messages$: Observable<string> }) {
  const messages = useObservable(messages$);
  return <pre>{messages.join('\n')}</pre>;
}
```

The array starts empty and grows with each delivery, including duplicates. Earlier
values appear only if the source replays them. Pass a stable observable: changing
it releases the old subscription and starts a new history. Completion leaves the
final array available; unmounting releases the subscription. History has no size limit.

## Latest observable message

Use `useObservableLatest` when a component needs only the current value:

```tsx
import { useObservableLatest } from '@katakit/react';
import { BehaviorSubject } from 'rxjs';

const status$ = new BehaviorSubject('Ready');

function Status() {
  return <p>{useObservableLatest(status$)}</p>;
}
```

The observable must emit **synchronously on every subscription**. A seeded
`BehaviorSubject` or a `ReplaySubject` with a buffered message meets that contract.
If several messages replay, the hook returns the last one. An emitted `undefined`
is a valid message; a source that stays silent or completes empty causes an error.

The hook briefly subscribes during the first render (including server rendering)
to read the value, then subscribes again after mount for live updates. Use a stable
source that is safe to subscribe to more than once. Switching sources reads the
replacement immediately; unmounting releases the live subscription.

## Observable timeline

Gate the component with your bundler’s development flag (shown here for Vite):

```tsx
import { KatakitDevTools } from '@katakit/react';

export const App = () => (
  <>
    {import.meta.env.DEV && <KatakitDevTools />}
    <MyApplication />
  </>
);
```

Capture starts in the component’s layout effect. Create the runtime’s observable
collections after that point, for example in an application effect or an event
handler. Placing the panel first in JSX does not capture collections created at
module scope or during render: the runtime caches each collection on first access.

Expand **Katakit devtools** and hover, tap, or keyboard-focus a dot. Each lane is
a named observable in one runtime. Each dot is one `next` delivery to an existing
subscriber; two subscribers get two dots. The panel does not subscribe to sources.
Subscriptions made inside a plugin before it returns its observables are not observed.

**Stack at delivery** shows application frames first, with the full stack one click
away. Same-origin source maps are resolved on inspection. For replayed values the
stack may show the subscription; for scheduled work it may show the scheduler.
The panel keeps the last 500 deliveries, even while collapsed. Object previews
read current fields rather than taking a deep snapshot. In the value preview, open an object
or array to explore its children. Large collections show 32 fields per page;
accessor properties are labeled rather than invoked. Mounted panels share a
recording. When replacing a demo and its runtime, key the panel or its parent
by demo ID so the new visit starts with a fresh timeline. After the last panel unmounts, the recording is discarded without
stopping the runtime. A later mount records newly created observable collections;
it does not reconnect to collections cached by an earlier recording.

When zoomed in, scroll the wheel down to pan right or up to pan left; no Shift key
is needed. Dragging and horizontal trackpad scrolling also pan. Ctrl/Cmd-wheel zooms under the pointer. **Fit**
shows the full recording, and **Follow** keeps the latest deliveries in view.
Click a marker to pin it; numbered markers cycle through nearby deliveries.
Use **Lanes** to search and toggle observable visibility without changing capture.
Drag the top or left edge (or the top-left corner) to resize the panel. Its minimum is
360 × 320 px, capped by the available viewport. Collapsing and reopening preserves the size.
The package ships its compiled UnoCSS theme inside an isolated shadow root.
The panel loads Inter for interface text and JetBrains Mono for code and values
from Google Fonts. If the provider is unavailable, it uses system fallbacks.

## React-RxJS bindings

[React-RxJS](https://react-rxjs.org/docs/getting-started) is an alternative to the
Katakit observable hooks. Install `@react-rxjs/core`, `rxjs`, `react`, and `react-dom` in the
application alongside its Katakit packages.

`@react-rxjs/core` supplies the `bind` and `Subscribe` APIs used below; it is an external
library, not a subpath or feature of `@katakit/react`. Applications using this
alternative do not need `@katakit/react` for view subscriptions.

Create the runtime and its bindings outside rendering. Call `bind(source$)` once per stable observable to obtain a hook and a shared stream. Place a `Subscribe` boundary around the components that call that hook, passing the **bound stream** as `source$`.

### Minimal example

This complete client entry point expects an HTML element with `id="root"`:

```tsx
import { createRoot } from 'react-dom/client';
import { bind, Subscribe } from '@react-rxjs/core';
import { filter, scan, shareReplay, startWith } from 'rxjs';
import { EventLogPlugin, makeKatakit, makeKatakitPlugin, property } from '@katakit/core';
const Counter = makeKatakitPlugin({
  type: 'Counter',
  configure: (options: {}) => options,
  observables: ({ getObservables }) => ({
    count$: property(
      getObservables(EventLogPlugin).events$.pipe(
        filter(event => event.type === 'increment'),
        scan(count => count + 1, 0),
        startWith(0),
        shareReplay({ bufferSize: 1, refCount: true })
      )
    ),
  }),
  methods: ({ getMethods }) => ({
    increment: () => getMethods(EventLogPlugin).emitEvent({ type: 'increment' }),
  }),
});
const running = makeKatakit({
  plugins: [Counter.configure({})],
}).start();
const { count$ } = running.getObservables(Counter);
const { increment } = running.getMethods(Counter);
const [useCount, countState$] = bind(count$);

const CounterView = () => {
  const count = useCount();
  return <button onClick={increment}>Count: {count}</button>;
};

const root = createRoot(document.getElementById('root')!);
root.render(
  <Subscribe source$={countState$}>
    <CounterView />
  </Subscribe>
);
```

`shareReplay` supplies the current count to new subscribers. The hook renders that value
and updates when `increment()` records another event; calling `count$.get()` alone in a component
would not subscribe it to changes.

### Subscription ownership

[`Subscribe`](https://react-rxjs.org/docs/api/core/subscribe) establishes the bound subscription before rendering its children and releases it when the boundary unmounts. For example, `root.unmount()` removes the UI subscription; remounting a boundary subscribes again and reads the source's latest replayed value. Several views under one boundary can share the hook. Do not recreate the runtime or call `bind` on every render.

This cleanup covers React's subscriptions. It does not stop a runtime, release subscriptions created by core helpers, or dispose microphones, workers, or other application resources. Keep those resources under application control; see [ownership and shutdown](../core.md#ownership-and-shutdown).

For a view that reads several bound streams, create a stable
`combineLatest([firstState$, secondState$])` from RxJS and pass it to the boundary's `source$`.

For a source without a synchronous initial emission, [`bind`](https://react-rxjs.org/docs/api/core/bind) accepts a default value, or `Subscribe` can display a `fallback` while waiting. Choose an intentional initial UI. The example above uses a replaying property and needs neither a fabricated default nor custom Suspense handling.

## Connect microphone input

For component-owned capture, `useMicrophoneTranscriber` from `@katakit/transcription/react`
owns the microphone transcriber. Pass its return value to `useMicrophoneTranscriberCallbacks`
to receive final segments and provisional text, or to `useMicrophoneLevel` for a meter.
The microphone hook releases capture and the model on unmount; it does not own Katakit.
See the [transcription guide](../transcription.md)
and [package example](https://github.com/katabase-ai/katakit/blob/main/pkgs/transcription/README.md#react).

This hook manages microphone ownership; `@katakit/react` hooks or React-RxJS manage
view subscriptions to runtime observables.
The [React web starter](../../starters/react-web.md) shows the complete input-to-view setup.
Use `@katakit/transcription/react` for optional microphone ownership regardless of
the view subscription binding.
