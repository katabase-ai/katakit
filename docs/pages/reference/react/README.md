# @katakit/react

`@katakit/react` provides a browser timeline for inspecting observable deliveries,
[Transcript Turns](transcript-turns.md) for embedding a transcript widget, and
observable hooks for rendering runtime state.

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

## Duration timeline

`KatakitDurationTimeline` renders caller-owned intervals inline, including in production.
It reuses DevTools' pan, zoom, Fit, and Follow interactions without installing a recorder,
capturing stacks, or subscribing to runtime observables. Supply data from application-owned
projections; unmounting releases the view's resize observer and input listeners.

```tsx
import { KatakitDurationTimeline } from '@katakit/react';

<KatakitDurationTimeline
  timeLabel="Audio time"
  lanes={[
    {
      id: 'utterances',
      label: 'Utterances',
      intervals: [{ id: 'one', label: 'Utterance 1', text: 'Hello.', startMs: 1000, endMs: 2000 }],
    },
    {
      id: 'turns',
      label: 'Turns',
      intervals: [
        { id: 'one', label: 'Turn 1', text: 'Hello.', startMs: 1000, endMs: 2000, pending: true },
      ],
    },
  ]}
/>;
```

All lanes in one instance use the same nonnegative millisecond clock. An interval's
`endMs` must be at least its `startMs`; invalid intervals are omitted. Equal endpoints
render a point, overlapping hit areas stack, and empty lanes remain visible. Pending
intervals are labeled Pending, have unfilled dashed outlines, and retain the supplied endpoint: the view never invents
an audio duration by extending a bar to wall-clock time.

Set `provisional: true` to show revisable plain text at the supplied start, with a
Provisional lane label. It has no duration bar or word chips. Replace the text and endpoints
as recognition revises them; clear the flag on finalization to replace the text with a
duration bar for that interval. Retain its ID to preserve selection. Provisional takes
precedence over Pending when both flags are set.

Selecting a bar pauses Follow and reveals its text, endpoints, and duration. Stable lane
and interval IDs preserve selection as data changes, including pending-to-complete
transitions. Fit restores the full range and Follow. Key the component when changing
sessions or independent clocks to reset selection and zoom. The transcription demo
selects one recording at a time because restarting recognition resets its audio clock.

Styles ship inside a shadow root, use system fonts, and inherit the host's `--color-paper`,
`--color-paper-2`, `--color-ink`, `--color-muted`, `--color-rule`, `--color-accent`,
`--color-accent-wash`, and `--color-success` tokens with light-theme fallbacks. No CSS or
utility-framework setup is needed in the consumer.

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
