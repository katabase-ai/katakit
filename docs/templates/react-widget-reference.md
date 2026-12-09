# [Component name]

<!-- Contributor template, not a published reference page. Copy to
     docs/pages/reference/react/<component-name>.md; remove these comments and
     replace every bracketed instruction before publishing. Keep the public API
     contract in source JSDoc, which generates the symbol reference. -->

[In one or two sentences: what the widget renders, who should use it, and what the host owns. Link to the developer-components overview for the general distinction, rather than repeating it.]

## Use [component name]

```tsx
import { ComponentName } from '@katakit/react';

<ComponentName /* minimal working props wired to host data and callbacks */ />;
```

[State where the displayed data comes from, which props are required, and what the host must do to make an interaction work. If a separate public subpath is needed, show that exact import.]

## Presentation and accessibility

[Explain meaningful display options, defaults, empty/loading/error states, and announcements or accessible names. Include details a caller must know, not a second exhaustive listing of TypeScript fields.]

## Ownership and lifecycle

[Describe what mounting/unmounting does and does not own: subscriptions, input, permissions, runtime, timers, and cleanup as relevant. Omit claims that do not apply. Link to the source API reference for the exact prop contract.]

<!-- Add an optional integration section only when the package offers one (for
     example, TranscriptTurnsFromIngestion); keep the plain-data usage first. -->
