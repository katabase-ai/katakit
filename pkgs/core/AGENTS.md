# Core runtime and reactive helpers

Core is a framework-independent runtime. Read [the core reference](../../docs/pages/reference/core.md)
for API behavior and [library guidance](../AGENTS.md) for publishing and verification.

- Preserve the boundary between construction and starting: `makeKatakit()` registers the
  built-in `EventLogPlugin`; `getObservables()` can reconstruct content from `existingEvents`
  before `start()`. Starting once makes methods available and subscribes effects. Do not
  start effects just to read projections or add implicit input/resource acquisition.
- The built-in log appends `meta.seq` and `meta.timestamp` to events emitted by methods.
  It replays `existingEvents` as supplied, without validating or replacing their metadata;
  the application validates external history before passing it in.
- Keep complete history available to projections. `skipReplay()` is for an effect that
  must ignore synchronous subscription-time values; it is not a runtime-wide replay
  mode and cannot decide whether pending work should resume. `latest` backpressure
  coalesces pending triggers but does not cancel the active handler; use `queue` when
  every trigger must be handled.
- Do not promise a general runtime stop/dispose API. Changes to subscriptions, effects,
  or reactive helpers must account for eager subscriptions, error handling, and who
  releases owned resources. Test behavior before and after `start()`, restored history,
  synchronous emissions, and the affected failure/backpressure paths.
