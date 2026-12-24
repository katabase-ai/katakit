---
documentationMaturity:
  level: reviewed
featureMaturity:
  level: beta
---

# @katakit/core

`@katakit/core` connects configured plugins in a framework-independent runtime. Plugins can expose streams of values, callable methods, and effects that react to streams. Every runtime includes an event log: methods can record events, and projections derive application content from those events. The application owns the UI, inputs, storage, external connections, and the runtime's lifetime.

For a guided application, start with the [Tutorial](../concepts/README.md). The [Event Sourcing guide](../event-sourcing/README.md) covers domain events and projection design.

## Example

This runtime records messages and derives a count from their history:

```ts
import { EventLogPlugin, makeKatakit, makeKatakitPlugin, property } from '@katakit/core';
import { filter, scan, shareReplay, startWith } from 'rxjs';

const MessageCountPlugin = makeKatakitPlugin({
  type: 'MessageCount',
  configure: (options: {}) => options,
  observables: ({ getObservables }) => ({
    count$: property(
      getObservables(EventLogPlugin).events$.pipe(
        filter(event => event.type === 'message'),
        scan(count => count + 1, 0),
        startWith(0),
        shareReplay({ bufferSize: 1, refCount: true })
      )
    ),
  }),
});
const running = makeKatakit({
  plugins: [MessageCountPlugin.configure({})],
}).start();

running.getMethods(EventLogPlugin).emitEvent({ type: 'message', text: 'Hello' });
console.log(running.getObservables(MessageCountPlugin).count$.get()); // 1
```

`MessageCountPlugin` derives its count from the built-in log's event stream. The runtime registers the configured plugin, and `emitEvent` records the message; the projection updates without keeping a second writable count. See the [API references](#api-reference) for the runtime, plugin, effect, and reactive helper contracts.

## Built-in event log

Each `makeKatakit` runtime has its own in-memory `EventLogPlugin`. Methods record events; [reactive projections](core/reactive-helpers.md) derive content from the history. The log is registered automatically—do not register another `EventLog` plugin.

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

For event choices, replay-safe effects, and storage boundaries, see [designing event-sourced applications](../event-sourcing/designing.md).

## Ownership and shutdown

Each runtime caches its own observable and method collections. Configuration values come from `configure`, which runs before registration. If a configuration contains a subject or another mutable resource, reusing that configured value shares the resource. Configure resource-owning plugins separately for independent application instances.

**Do:** put setup and cleanup together. `LogMonitor` starts a timer to report the event count once a minute and clears the timer when the runtime stops:

```ts
import { EventLogPlugin, makeKatakit, makeKatakitPlugin, START } from '@katakit/core';

const LogMonitor = makeKatakitPlugin({
  type: 'LogMonitor',
  configure: (options: {}) => options,
  methods: ({ getObservables }) => ({
    [START]() {
      const { eventCount$ } = getObservables(EventLogPlugin);
      const timer = setInterval(() => console.log(eventCount$.get()), 60_000);
      return () => clearInterval(timer);
    },
  }),
});

const running = makeKatakit({ plugins: [LogMonitor.configure({})] }).start();
// When the application session ends:
running.stop();
```

**Don't:** expose a `close`, `flush`, or `stop` method just so the host can tear down a plugin. For example, `running.getMethods(LogMonitor).close()` would make every host responsible for that timer. The runtime calls `[START]` and the function it returns; application code calls neither. A plugin that has nothing to clean up can omit the return, and a plugin with no lifecycle work can omit the hook.

**Ordering:** if the supplied plugins are `[Persistence, Transcript]`, their hooks run in that order, after the built-in event log's hook. On `running.stop()`, Transcript finalizes its pending turn, Persistence queues the final write, then the log completes. Put dependencies before their consumers; register persistence first among the supplied plugins so it sees events recorded during cleanup. `stop()` is synchronous: it invokes cleanups in reverse order but does not wait for asynchronous writes. A second stop throws.

The host owns resources it creates outside Katakit. For example, it can pause microphone capture while keeping the recognizer and runtime ready for another recording. At the end of the session, stop capture and allow accepted final results to reach the runtime before calling `running.stop()`. Then abort the [recognizer session](transcription/transcriber-adapter.md#direct-adapter-use-and-limits); aborting it can discard unfinished speech and does not drain recognition results.

Unsubscribing a view releases that subscription. It does not release subscriptions made by `property`, `optionalProperty`, `eager`, or runtime effects. A long-lived application must explicitly bound the source streams and external work it owns.

## API reference

- <a id="makekatakit"></a>[`makeKatakit`](core/make-katakit.md) — construct and start a runtime; look up registered plugins.
- <a id="makekatakitplugin"></a>[`makeKatakitPlugin`](core/plugins.md) — configure observables, methods, and effects.
- <a id="makeeffect"></a>[`makeEffect`](core/effects.md) — schedule handlers and choose backpressure for live work.
- <a id="reactive-helpers"></a>[Reactive helpers](core/reactive-helpers.md) — derive current values and handle replayed streams.
