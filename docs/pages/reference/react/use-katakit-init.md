---
documentationMaturity:
  level: reviewed
featureMaturity:
  level: beta
---

# useKatakitInit

`useKatakitInit(() => makeKatakit(config))` creates a component-owned Katakit
instance and manages its lifetime. The hook returns `null` until startup and the
running instance afterward. See [Manage a runtime](README.md#manage-a-runtime)
to choose between Katakit's runtime hooks.

## Usage

```tsx
import { makeKatakit } from '@katakit/core';
import { useKatakitInit } from '@katakit/react';

function RuntimeStatus() {
  const running = useKatakitInit(() => makeKatakit({ plugins: [] }));
  return <p>{running ? 'Runtime started' : 'Starting runtime…'}</p>;
}
```

The initializer is a React state initializer: keep it free of side effects, since
React may invoke it twice in development Strict Mode. Startup happens in the
hook's effect, not in the initializer.

## Retaining the instance

The hook retains the chosen instance across renders. Changing the initializer or
values it captures does not reconfigure that instance. Use
[`useKatakit`](use-katakit.md) with a fresh instance when the owner needs to replace
the runtime.

## Lifecycle

The hook starts the instance in an effect and passes its `stop` function to React
as cleanup. Do not stop that same instance a second time. Katakit determines the
order of [plugin cleanups](../core.md#ownership-and-shutdown).

Startup waits until after the initial mount effects, so Strict Mode's
development-only effect replay leaves the runtime running. Unmounting stops it
once. A stopped instance cannot be reused.
