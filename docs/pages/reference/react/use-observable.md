---
documentationMaturity:
  level: reviewed
featureMaturity:
  level: beta
---

# useObservable

`useObservable(source$)` returns all values delivered by an observable since the
view subscribed, in delivery order. Use it when a component needs message history.
For a current value rather than an accumulating history, use
[`useObservableLatest`](use-observable-latest.md).

## Usage

```tsx
import { useObservable } from '@katakit/react';
import type { Observable } from 'rxjs';

function MessageLog({ messages$ }: { messages$: Observable<string> }) {
  const messages = useObservable(messages$);
  return <pre>{messages.join('\n')}</pre>;
}
```

## Delivery and subscription behavior

The array starts empty and grows with each delivery, including duplicates. Earlier
values appear only if the source replays them. Pass a stable observable: changing
it releases the old subscription and starts a new history. Completion leaves the
final array available; unmounting releases the subscription. History has no size
limit. A source error is thrown during rendering. Server rendering returns an
empty history without subscribing to the source.

The hook owns only its view subscription; see
[Subscribe to observable values](README.md#subscribe-to-observable-values) for the application's
resource responsibilities.
