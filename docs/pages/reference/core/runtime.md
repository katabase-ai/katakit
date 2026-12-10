# Runtime and lifecycle

`makeKatakit` connects configured plugins in one runtime. Each runtime has its own built-in [event log](event-log.md); the application owns the host inputs and calls `running.stop()` when the session ends.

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

`makeKatakit({ plugins })` accepts **configured** plugins and returns `getObservables(plugin)` and `start()`. Observable collections are created on first lookup and cached within that runtime. Reading them does not construct methods or subscribe effects.

`start()` initializes plugin methods and calls their optional `[START]()` hooks in registration order. After all hooks have run, it subscribes the effects. The running instance exposes `getObservables(plugin)`, `getMethods(plugin)`, and `stop()`. A runtime can start only once, even after it has stopped. Method collections are cached per runtime.

Both lookup functions match by plugin `type`. Missing types throw on lookup; duplicate types throw on runtime construction. Core registers the event log automatically.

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
