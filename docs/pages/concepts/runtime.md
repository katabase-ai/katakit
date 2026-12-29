---
documentationMaturity:
  level: reviewed
---

# Start a runtime

A runtime connects configured plugins and provides an event log. Describe a message with a TypeScript type.

Create `eventLog.ts`:

```ts
import type { KatakitEvent } from '@katakit/core';

export type MessageEvent = KatakitEvent<{ type: 'message'; text: string }>;
```

Use core's built-in log in `main.ts`:

```ts
import { EventLogPlugin, makeKatakit } from '@katakit/core';
import type { MessageEvent } from './eventLog';

const runtime = makeKatakit({
  plugins: [],
});
const { events$ } = runtime.getObservables(EventLogPlugin);
const running = runtime.start();

const message = { type: 'message', text: 'Hello' } satisfies Omit<MessageEvent, 'meta'>;
running.getMethods(EventLogPlugin).emitEvent(message);
console.log(events$.getAll()[0]?.meta.seq); // 0
running.stop();
```

An **observable** is a stream of values you can subscribe to. Here, `events$` emits recorded events in order. Its `$` suffix identifies it as a stream. The event-log plugin also gives it `getAll()` to read the recorded history.

## Before and after start

You can read observables before starting the runtime. `start()` calls plugin start hooks, enables method lookup, and subscribes plugin effects. Use the returned `running` value to call methods. Call `running.stop()` once when the session ends; Katakit runs the plugin cleanups for you.

`emitEvent` adds a sequence number and timestamp to the message and publishes it synchronously. TypeScript checks the message shape when you write the application.

The event exists only in this runtime's memory. Restart the application without supplying history and the log starts empty.

Next: [derive a message list from these events](event-history.md). See [`makeKatakit`](../reference/core/make-katakit.md) for runtime lookup and [Core ownership](../reference/core.md#ownership-and-shutdown) for lifecycle rules.
