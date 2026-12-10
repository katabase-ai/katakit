# Built-in event log

Each `makeKatakit` runtime has its own in-memory `EventLogPlugin`. Methods record events; [reactive projections](reactive-helpers.md) derive content from the history. The log is registered automatically—do not register another `EventLog` plugin.

Pass `existingEvents` to restore history before starting, or omit it to start empty:

```ts
import { EventLogPlugin, makeKatakit } from '@katakit/core';

const kit = makeKatakit({
  plugins: [],
  existingEvents: [{ type: 'opened', meta: { seq: 0, timestamp: new Date(0) } }],
});
const { events$ } = kit.getObservables(EventLogPlugin);
kit.start().getMethods(EventLogPlugin).emitEvent({ type: 'closed' });
console.log(events$.getAll().map(e => e.type)); // ['opened', 'closed']
```

Core appends the payload with `meta.seq` (the prior event count) and `meta.timestamp` (a `Date`). The application validates external input before emitting it and validates complete recorded events before supplying `existingEvents`. The standalone `@katakit/event-log` package is retired.

For event choices, replay-safe effects, and storage boundaries, see [designing event-sourced applications](../../event-sourcing/designing.md). For plugin setup and teardown, see [runtime ownership](runtime.md#ownership-and-shutdown).
