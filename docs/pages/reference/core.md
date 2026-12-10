---
subjectMaturity:
  kind: feature
  level: unknown
---

# @katakit/core

`@katakit/core` connects typed plugins in a framework-independent runtime. Plugins expose streams of values, callable methods, and effects that react to stream values. The application owns the UI, inputs, storage, and external connections. The built-in event log records accepted facts so projections can reconstruct application content.

Choose the reference for the part you are building:

- [`makeKatakit`](core/make-katakit.md) — construct and start a runtime and look up registered plugins.
- [Plugin definitions](core/plugins.md) — configure observables, methods, and effects.
- [Effects](core/effects.md) — schedule handlers and avoid repeating live work during replay.
- [Reactive helpers](core/reactive-helpers.md) — derive current values and collect stream deliveries.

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

## makeKatakit

See the [`makeKatakit` reference](core/make-katakit.md) for registration, start, and lookup behavior.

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

## makeKatakitPlugin

See [plugin definitions](core/plugins.md) for callback contexts and dependency lookup.

## makeEffect

See [effects](core/effects.md) for handler scheduling, backpressure, and `skipReplay()`.

## Reactive helpers

See [reactive helpers](core/reactive-helpers.md) for `property`, `eager`, `evolve`, and replay utilities.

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

The host owns resources it creates outside Katakit. For example, stopping a microphone recording drains recognition and can leave the runtime available for another recording. At the end of the session, drain the input before stopping Katakit so plugins can process the last words.

Unsubscribing a view releases that subscription. It does not release subscriptions made by `property`, `optionalProperty`, `eager`, or runtime effects. A long-lived application must explicitly bound the source streams and external work it owns.
