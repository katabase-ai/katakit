---
documentationMaturity:
  level: reviewed
---

# Restore and save history

The list can now rebuild itself, but its history still disappears on reload. Supply a batch writer to the persistence plugin. Here the application owns a browser storage key and its JSON format.

Keep `eventLog.ts` and `messageList.ts` from the [plugin step](plugins.md). Add `@katakit/persistence` to your application's available Katakit packages and run this replacement `main.ts` in a browser on a stable origin:

```ts
import { makeKatakit, type KatakitEvent } from '@katakit/core';
import { makeEventPersistencePlugin } from '@katakit/persistence';
import type { MessageEvent } from './eventLog';
import { MessageListPlugin } from './messageList';

const key = 'katakit-message-tutorial-v2';
const existingEvents = JSON.parse(localStorage.getItem(key) ?? '[]', (field, value) =>
  field === 'timestamp' ? new Date(value) : value
) as MessageEvent[];
// This example has one writer. Update its copy only after storage accepts the batch.
let history: KatakitEvent[] = [...existingEvents];
const PersistencePlugin = makeEventPersistencePlugin({
  appendEvents: batch => {
    const next = [...history, ...batch];
    localStorage.setItem(key, JSON.stringify(next));
    history = next;
  },
});
const running = makeKatakit({
  existingEvents,
  plugins: [PersistencePlugin.configure({}), MessageListPlugin.configure({})],
}).start();

const { messages$ } = running.getObservables(MessageListPlugin);
console.log(messages$.get()); // First visit: []
running.getMethods(MessageListPlugin).addMessage('Saved message');

// No more messages: persistence queues its final write during runtime shutdown.
running.stop();
console.log(messages$.get()); // First visit: ['Saved message']
```

Reload once. The first read now contains `Saved message`; the second contains it twice because this example adds one new event on every visit. Restored events are not appended again. The effect prints only the newly added message.

## Loading and flushing

The application reads the same records it wrote. JSON stores each `meta.timestamp` as a string, so the loader restores it to a `Date` before passing the history to Katakit.

The persistence plugin writes batches every five seconds by default. Calling `running.stop()` queues the final write and stops the timer. In an interactive application, drain capture and other event producers before stopping the runtime. A browser closing abruptly can lose events that have not reached storage.

Write errors are logged. Runtime stop does not wait for storage acknowledgement. The [persistence reference](../reference/plugins/persistence.md) explains acknowledgements and retries.

To repeat the first-visit check, remove only the `katakit-message-tutorial-v2` key in your browser's storage inspector.

Next: [connect the behavior to an input and a view](templates.md).
