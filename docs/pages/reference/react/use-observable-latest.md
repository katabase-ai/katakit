---
documentationMaturity:
  level: reviewed
featureMaturity:
  level: beta
---

# useObservableLatest

`useObservableLatest(source$)` returns the current value of an observable that
emits synchronously on every subscription. Use it when a component needs the
latest value rather than the delivery history supplied by
[`useObservable`](use-observable.md).

## Usage

```tsx
import { useObservableLatest } from '@katakit/react';
import { BehaviorSubject } from 'rxjs';

const status$ = new BehaviorSubject('Ready');

function Status() {
  return <p>{useObservableLatest(status$)}</p>;
}
```

## Synchronous value requirement

The observable must emit **synchronously on every subscription**. A seeded,
active `BehaviorSubject` or a `ReplaySubject` with a buffered message meets that
contract. If several messages replay, the hook returns the last one. An emitted
`undefined` is a valid message; a source that stays silent or completes empty
causes an error. Source errors are also thrown during rendering.

## Subscription behavior

The hook briefly subscribes during the first render (including server rendering)
to read the value and immediately releases that subscription. It subscribes again
after mount for live updates. Use a stable source that is safe to subscribe to
more than once. Switching sources reads the replacement immediately; completion
retains the last value, and unmounting releases the live subscription.

The hook owns only its view subscription; see
[Subscribe to observable values](README.md#subscribe-to-observable-values) for the application's
resource responsibilities.
