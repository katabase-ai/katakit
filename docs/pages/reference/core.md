---
subjectMaturity:
  kind: feature
  level: unknown
---

# @katakit/core

`@katakit/core` connects typed plugins in a framework-independent runtime. Plugins expose streams of values, callable methods, and effects that react to stream values. The application owns the UI, inputs, storage, and external connections. The built-in event log records accepted facts so projections can reconstruct application content.

Choose the reference for the part you are building:

- [Runtime and lifecycle](core/runtime.md) — start a runtime, look up plugins, and release plugin-owned resources.
- [Built-in event log](core/event-log.md) — emit and restore events for replayable content.
- [Plugin definitions](core/plugins.md) — configure observables, methods, and effects.
- [Effects](core/effects.md) — schedule handlers and avoid repeating live work during replay.
- [Reactive helpers](core/reactive-helpers.md) — derive current values and collect stream deliveries.

For a guided application, start with the [Tutorial](../concepts/README.md). The [Event Sourcing guide](../event-sourcing/README.md) covers domain events and projection design.

## Example

The [runtime example](core/runtime.md#example) records messages and derives a count from their history.

## makeKatakit

See [runtime construction and lookup](core/runtime.md#makekatakit) for registration, start, and lookup behavior.

## Built-in event log

See the [event log reference](core/event-log.md) for `EventLogPlugin`, `existingEvents`, and event metadata.

## makeKatakitPlugin

See [plugin definitions](core/plugins.md) for callback contexts and dependency lookup.

## makeEffect

See [effects](core/effects.md) for handler scheduling, backpressure, and `skipReplay()`.

## Reactive helpers

See [reactive helpers](core/reactive-helpers.md) for `property`, `eager`, `evolve`, and replay utilities.

## Ownership and shutdown

See [runtime ownership and shutdown](core/runtime.md#ownership-and-shutdown) for `[START]` cleanup order and host responsibilities.
