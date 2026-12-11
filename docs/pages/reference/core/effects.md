---
documentationMaturity:
  level: reviewed
featureMaturity:
  level: beta
---

# makeEffect

`makeEffect({ on, backpressure, handler })` creates an effect. `on` is an RxJS observable. `handler(value)` can return `void` or a promise; the runtime subscribes when it starts.

Choose how the effect handles values that arrive while a handler is busy:

- `queue`: handle every value in arrival order, one at a time.
- `latest`: finish the active handler, then handle only the newest pending value. It does not cancel the active handler.
- `none`: start each handler without waiting for earlier handlers. Use this for a one-shot effect or when handler runs may overlap.

Handlers' errors are logged rather than propagated to the caller of `start()`. To avoid repeating external work during history reconstruction, use [`skipReplay()`](reactive-helpers.md) on an effect's event-log input. Keep the full history available to projections.

For example, the [structured notes demo](https://github.com/katabase-ai/katakit/tree/main/examples/demos/notes) uses `latest` to process accumulated turns from its last accepted cursor. It advances that cursor only after validated model output, so replacing pending signals does not discard unprocessed turns. Clear and close abort the active request and discard late results. The demo owns its prompt, validation, and effect-stream closure; its integration layer owns model admission and transport.
