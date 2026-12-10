# KatakitDevTools

`KatakitDevTools` from `@katakit/react` displays a browser timeline of observable
deliveries. Mount it alongside your application to inspect values and their
delivery stacks. It captures deliveries to existing subscribers rather than
subscribing to sources or taking ownership of the runtime.

## Observable timeline

Gate the component with your bundler’s development flag (shown here for Vite):

```tsx
import { KatakitDevTools } from '@katakit/react';

export const App = () => (
  <>
    {import.meta.env.DEV && <KatakitDevTools />}
    <MyApplication />
  </>
);
```

## Capture and lifetime

Capture starts in the component’s layout effect. Create the runtime’s observable
collections after that point, for example in an application effect or an event
handler. Placing the panel first in JSX does not capture collections created at
module scope or during render: the runtime caches each collection on first access.

Expand **Katakit devtools** and hover, tap, or keyboard-focus a dot. Each lane is
a named observable in one runtime. Each dot is one `next` delivery to an existing
subscriber; two subscribers get two dots. The panel does not subscribe to sources.
Subscriptions made inside a plugin before it returns its observables are not observed.

The panel keeps the last 500 deliveries, even while collapsed. Mounted panels share
a recording. When replacing a demo and its runtime, key the panel or its parent by
demo ID so the new visit starts with a fresh timeline. After the last panel unmounts,
the recording is discarded without stopping the runtime. A later mount records
newly created observable collections; it does not reconnect to collections cached
by an earlier recording.

## Inspect deliveries

**Stack at delivery** shows application frames first, with the full stack one click
away. Same-origin source maps are resolved on inspection. For replayed values the
stack may show the subscription; for scheduled work it may show the scheduler.
Object previews read current fields rather than taking a deep snapshot. In the
value preview, open an object or array to explore its children. Large collections
show 32 fields per page; accessor properties are labeled rather than invoked.

When zoomed in, scroll the wheel down to pan right or up to pan left; no Shift key
is needed. Dragging and horizontal trackpad scrolling also pan. Ctrl/Cmd-wheel
zooms under the pointer. **Fit** shows the full recording, and **Follow** keeps the
latest deliveries in view. Click a marker to pin it; numbered markers cycle through
nearby deliveries. Use **Lanes** to search and toggle observable visibility without
changing capture.

## Presentation

By default, the panel is a collapsed floating overlay. Use
`<KatakitDevTools placement="inline" defaultOpen />` to put the timeline in normal
page layout and expand it initially. Collapse and reopen it with the same controls;
an inline panel spans its container and scrolls within its own bounded height. Keep
it mounted before the observed runtime starts, even if CSS places it visually below
the application.

For floating placement, drag the top or left edge (or the top-left corner) to resize the panel. Its minimum
is 360 × 320 px, capped by the available viewport. Collapsing and reopening
preserves the size.

The package ships its compiled UnoCSS theme inside an isolated shadow root.
The panel loads Inter for interface text and JetBrains Mono for code and values
from Google Fonts. If the provider is unavailable, it uses system fallbacks.
