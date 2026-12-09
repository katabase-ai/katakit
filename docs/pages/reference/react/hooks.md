# React hooks

`@katakit/react` exports four hooks. `useKatakit` and `useKatakitInit` own a
component's runtime lifetime; `useObservable` and `useObservableLatest` own only
subscriptions used to render values. Choose a runtime hook when React should
start and stop the runtime. A view of an application-owned runtime can use the
observable hooks without either runtime hook.

## Runtime ownership

Both runtime hooks return `null` until startup and return the running instance
afterward. They start the instance in an effect and pass its `stop` function to
React as cleanup. Do not stop that same instance a second time. Katakit determines
the order of [plugin cleanups](../core.md#ownership-and-shutdown).

Both hooks wait until after the initial mount effects before starting the runtime,
so Strict Mode's development-only effect replay leaves it running. Unmounting
stops it once. A stopped instance cannot be reused.

### useKatakit

Pass a stable, unstarted Katakit instance to `useKatakit(kit)`. Passing a fresh
instance stops the previous one and starts the replacement. Do not create a new
instance on every render or share one instance between runtime-owning components.

```tsx
import type { Katakit } from '@katakit/core';
import { useKatakit } from '@katakit/react';

function RuntimeStatus({ kit }: { kit: Katakit }) {
  const running = useKatakit(kit);
  return <p>{running ? 'Runtime started' : 'Starting runtime…'}</p>;
}
```

The caller supplies the configured instance; this component owns starting and
stopping it.

### useKatakitInit

Use `useKatakitInit(() => makeKatakit(config))` when the component should also
create the instance. The initializer is a React state initializer: keep it free
of side effects, since React may invoke it twice in development Strict Mode.
Startup still happens in the hook's effect, not in the initializer.

```tsx
import { makeKatakit } from '@katakit/core';
import { useKatakitInit } from '@katakit/react';

function RuntimeStatus() {
  const running = useKatakitInit(() => makeKatakit({ plugins: [] }));
  return <p>{running ? 'Runtime started' : 'Starting runtime…'}</p>;
}
```

The hook retains the chosen instance across renders. Changing the initializer or
values it captures does not reconfigure that instance. Use `useKatakit` with a
fresh instance when the owner needs to replace the runtime.

## Observable message history

### useObservable

Use `useObservable(source$)` when a component needs every delivery from a stream:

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
final array available; unmounting releases the subscription. History has no size
limit. A source error is thrown during rendering. Server rendering returns an
empty history without subscribing to the source.

## Latest observable message

### useObservableLatest

Use `useObservableLatest(source$)` when a component needs only the current value:

```tsx
import { useObservableLatest } from '@katakit/react';
import { BehaviorSubject } from 'rxjs';

const status$ = new BehaviorSubject('Ready');

function Status() {
  return <p>{useObservableLatest(status$)}</p>;
}
```

The observable must emit **synchronously on every subscription**. A seeded,
active `BehaviorSubject` or a `ReplaySubject` with a buffered message meets that
contract. If several messages replay, the hook returns the last one. An emitted
`undefined` is a valid message; a source that stays silent or completes empty
causes an error. Source errors are also thrown during rendering.

The hook briefly subscribes during the first render (including server rendering)
to read the value and immediately releases that subscription. It subscribes again
after mount for live updates. Use a stable source that is safe to subscribe to
more than once. Switching sources reads the replacement immediately; completion
retains the last value, and unmounting releases the live subscription.

## Subscription ownership

The observable hooks release their view subscriptions. They do not call
`running.stop()` or dispose microphones, workers, or other application resources.
Keep those resources under their runtime or application owner; see
[ownership and shutdown](../core.md#ownership-and-shutdown).

[React-RxJS bindings](react-rxjs.md) are an alternative for view subscriptions.
For microphone ownership, use the separate
[`@katakit/transcription/react` hooks](../transcription.md#react-ownership).
