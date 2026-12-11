---
documentationMaturity:
  level: reviewed
featureMaturity:
  level: beta
---

# makeKatakit

`makeKatakit` connects configured plugins in one runtime. Each runtime has its own built-in [event log](../core.md#built-in-event-log); the integration layer owns external inputs and calls `running.stop()` when the session ends. See the [Core example](../core.md#example) for a runtime that records messages and derives a count.

`makeKatakit({ plugins })` accepts **configured** plugins and returns `getObservables(plugin)` and `start()`. Observable collections are created on first lookup and cached within that runtime. Reading them does not construct methods or subscribe effects.

`start()` initializes plugin methods and calls their optional `[START]()` hooks in registration order. After all hooks have run, it subscribes the effects. The running instance exposes `getObservables(plugin)`, `getMethods(plugin)`, and `stop()`. A runtime can start only once, even after it has stopped. Method collections are cached per runtime.

Both lookup functions match by plugin `type`. Missing types throw on lookup; duplicate types throw on runtime construction. Core registers the event log automatically.

For plugin-owned setup, cleanup order, and integration-layer responsibilities, see [ownership and shutdown](../core.md#ownership-and-shutdown).
