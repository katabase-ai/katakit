# React-RxJS bindings

[React-RxJS](https://react-rxjs.org/docs/getting-started) is an alternative to the
[Katakit observable hooks](hooks.md#observable-message-history). Install
`@react-rxjs/core`, `rxjs`, `react`, and `react-dom` in the application alongside its
Katakit packages.

`@react-rxjs/core` supplies the `bind` and `Subscribe` APIs used below; it is an
external library, not a subpath or feature of `@katakit/react`. Applications using
this alternative do not need `@katakit/react` for view subscriptions.

Create the runtime and its bindings outside rendering. Call `bind(source$)` once
per stable observable to obtain a hook and a shared stream. Place a `Subscribe`
boundary around the components that call that hook, passing the **bound stream**
as `source$`.

## Minimal example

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

`shareReplay` supplies the current count to new subscribers. The hook renders that
value and updates when `increment()` records another event; calling `count$.get()`
alone in a component would not subscribe it to changes.

## Subscription ownership

[`Subscribe`](https://react-rxjs.org/docs/api/core/subscribe) establishes the bound
subscription before rendering its children and releases it when the boundary
unmounts. For example, `root.unmount()` removes the UI subscription; remounting a
boundary subscribes again and reads the source's latest replayed value. Several
views under one boundary can share the hook. Do not recreate the runtime or call
`bind` on every render.

This cleanup covers React's subscriptions. It does not stop a runtime, release
subscriptions created by core helpers, or dispose microphones, workers, or other
application resources. Keep those resources under application control; see
[ownership and shutdown](../core.md#ownership-and-shutdown).

For a view that reads several bound streams, create a stable
`combineLatest([firstState$, secondState$])` from RxJS and pass it to the boundary's
`source$`.

For a source without a synchronous initial emission,
[`bind`](https://react-rxjs.org/docs/api/core/bind) accepts a default value, or
`Subscribe` can display a `fallback` while waiting. Choose an intentional initial
UI. The example above uses a replaying property and needs neither a fabricated
default nor custom Suspense handling.

For component-owned microphone capture, use the separate
[`@katakit/transcription/react` hooks](../transcription.md#react-ownership)
regardless of which view subscription binding you choose.
