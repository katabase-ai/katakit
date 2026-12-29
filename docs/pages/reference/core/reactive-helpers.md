---
documentationMaturity:
  level: reviewed
featureMaturity:
  level: beta
---

# Reactive helpers

An **observable** is a stream of values. A **projection** accumulates events into a derived value, such as the count in the [Core example](../core.md#example). Keep projections deterministic so replay reconstructs the same content without network requests or new IDs.

| Export                         | Behavior                                                                                        |
| ------------------------------ | ----------------------------------------------------------------------------------------------- |
| `eager(observable)`            | Subscribes immediately and adds `getAll()` for a snapshot of observed values.                   |
| `property(observable)`         | Subscribes immediately and adds `get()`; requires a synchronous, non-`undefined` initial value. |
| `optionalProperty(observable)` | Subscribes immediately and adds `get()`, initially `undefined` if no value has arrived.         |
| `evolve(reducer, seed)`        | Accumulates source values; the seed itself is not emitted.                                      |
| `skipReplay()`                 | Skips values delivered synchronously during subscription, including replayed values.            |
| `collectReplay(observable)`    | Collects values delivered synchronously during a temporary subscription.                        |

`property` tracks a current value; it does not make the underlying stream replay to new subscribers. Use an appropriate replaying source or RxJS `shareReplay`, as in the [example](../core.md#example). `startWith` supplies an initial value for a projection over an empty log. Source errors invalidate synchronous reads rather than returning stale state.

`skipReplay()` belongs on the input to a live [effect](effects.md), not on the projection: a projection must read the full [event history](../core.md#built-in-event-log).
