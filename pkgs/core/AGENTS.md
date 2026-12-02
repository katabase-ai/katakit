# Core runtime and reactive helpers

Read [the core reference](../../docs/pages/reference/core.md) for API behavior.

- Preserve the boundary between construction and `start()`: reading projections from
  `getObservables()` must not start effects or acquire application inputs. Test that
  boundary when changing runtime initialization or observable lookup.
