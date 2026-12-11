---
documentationMaturity:
  level: reviewed
featureMaturity:
  level: beta
---

# makeKatakitPlugin

`makeKatakitPlugin({ type, configure, observables?, methods?, effects? })` creates a plugin factory. Calling its `configure(inputOptions)` transforms the input and produces the configured value registered in a [runtime](make-katakit.md). The callbacks receive that transformed configuration as `options`.

| Callback      | Context                                                           | Result                                       |
| ------------- | ----------------------------------------------------------------- | -------------------------------------------- |
| `observables` | `options`, `getObservables`                                       | Observable collection with `$`-suffixed keys |
| `methods`     | `options`, own `observables`, `getObservables`, `getMethods`      | Collection of callable functions             |
| `effects`     | `options`, own `observables` and `methods`, both lookup functions | Array of effects                             |

Omitted callbacks produce empty collections. A method records an event when it changes replayable application content. An observable derives content from those events. [Effects](effects.md) handle work triggered by streams, including external calls whose accepted results can become new events.

Look up another plugin's methods inside the returned method when dependencies can call each other. Mutually dependent `getMethods` calls during method construction can recurse before either collection is cached.

Put plugin-owned setup in `methods[START]` and return its cleanup; the [runtime owner](../core.md#ownership-and-shutdown) calls `running.stop()` instead of asking each plugin to shut down separately. For a step-by-step example, see [adding a plugin](../../concepts/plugins.md).
