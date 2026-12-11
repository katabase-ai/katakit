# [Component name]

<!-- Contributor template, not a published reference page. Copy to
     docs/pages/reference/react/<component-name>.md; remove these comments and
     replace every bracketed instruction before publishing. Keep the public API
     contract in source JSDoc and caller-facing behavior here. Use only
     sections that help a caller; do not invent integrations or configuration. -->

[In one or two sentences: what the widget renders, who should use it, and what the integration layer owns. Link to the developer-widgets overview for the general distinction, rather than repeating it.]

![Describe the visible widget state, not just its name.](/widgets/[component-name].png)

[Explain what the preview illustrates and whether its input is fixture data, simulated state, or real capture. Identify useful controls when the viewer provides an interactive preview.]

<!-- Capture the actual exported component, not a hand-drawn approximation. Keep
     the screenshot in docs/public/widgets/ so it also works in exported Markdown.
     The local viewer enhances the three existing screenshot paths through
     docs/src/widget-previews.tsx, with a Preview tag in the controls rather than
     a separate page heading. Use deterministic fixtures and user-driven
     controls to demonstrate meaningful states without permissions or downloads.
     Include empty, inactive, loading, or error states where they teach something;
     do not add a state the component cannot render. See docs/EXPORT.md for the
     consumer boundary and docs/templates/README.md for screenshot capture. -->

## Use [component name]

```tsx
import { ComponentName } from '@katakit/react';

// Replace with a runnable, minimal example and concrete data or callbacks.
<ComponentName />;
```

[State where the displayed data comes from and what the integration layer must do to make an interaction work. Define any variables used in the example; label a simulated callback honestly. If a separate public subpath is needed, show that exact import.]

## Configuration

[Explain the useful choices, their defaults, and the props needed to use them: data ordering, layout, sizing, labels, timing, or disabled/error states as applicable. Keep source JSDoc current; do not duplicate every TypeScript field.]

## Presentation and accessibility

[Describe style isolation and supported integration-layer styling, accessible names, keyboard interaction, and announcements. Distinguish what the component supplies from what the integration layer must provide.]

## Ownership and lifecycle

[Describe what mounting/unmounting does and does not own: subscriptions, input, permissions, runtime, timers, and cleanup as relevant. Omit claims that do not apply. Link to the source declaration for further type detail when useful.]

<!-- Add an optional integration section only when the package offers one (for
     example, TranscriptTurnsFromIngestion); keep the plain-data usage first. -->
