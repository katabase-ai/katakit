# useKatakit

`useKatakit(kit)` starts and stops a component-owned Katakit runtime. Pass a stable,
unstarted instance. The hook returns `null` until startup and the running instance
afterward. See [runtime ownership](README.md#runtime-ownership) for the shared
startup, cleanup, and Strict Mode behavior of Katakit's runtime hooks.

## Usage

```tsx
import type { Katakit } from '@katakit/core';
import { useKatakit } from '@katakit/react';

function RuntimeStatus({ kit }: { kit: Katakit }) {
  const running = useKatakit(kit);
  return <p>{running ? 'Runtime started' : 'Starting runtime…'}</p>;
}
```

The caller supplies the configured instance; this component owns starting and
stopping it. Use [`useKatakitInit`](use-katakit-init.md) when the component should
also create the instance.

## Replacing the runtime

Passing a fresh instance stops the previous one and starts the replacement.
Do not create a new instance on every render or share one instance between
runtime-owning components. A stopped instance cannot be reused.
