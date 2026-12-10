# React widget references

Start with [react-widget-reference.md](react-widget-reference.md). Keep the page
focused on using the exported widget; source JSDoc owns the exhaustive prop contract.

## Visual previews

The widget references use ordinary Markdown images under `docs/public/widgets/`.
The local viewer replaces those specific images with interactive examples in
`docs/src/widget-previews.tsx`, importing the built `@katakit/react` entry point.
The preview controls are documentation UI, not additional widget props. Their
state is local to the page and resets when navigating away.

Build the package before starting the viewer, including after changing a widget:

```sh
pnpm -F @katakit/react build
pnpm -F @katakit/docs dev
```

The exported Markdown retains the screenshots. Interactive examples are local to
the viewer; a website consumer needs its own integration to embed them. See
[the export contract](../EXPORT.md#widget-previews).

## Refresh screenshots

Capture the actual widgets in the viewer with a browser screenshot tool. Each
preview's `[data-widget-screenshot]` element encloses just the widget and its
background, excluding the documentation controls. Use a 1200 × 900 viewport,
light theme, and 2× device scale, and save that element's PNG under
`docs/public/widgets/<component-name>.png`.

Use the initial fixture state after a full page reload:

- `transcript-turns`: Short (3 lines) with one completed turn, one current turn,
  and provisional text; newest first, with timestamps and without durations.
- `microphone-indicator`: active, level `0.36`, default size.
- `audio-capture-controls`: inactive, Ready scenario, Start button.
- `timeline`: Mixed items (two clustered points, completed utterances, draft text,
  a completed turn, and a pending turn), automatic Origin and End, start points
  retained, Relative time labels, Show playhead off, Show details on, and no item selected.

Wait for the widget's shadow-root content to render before capturing. Review the
PNG alongside the page's alt text and caption. Keep the image and fixture in sync
when the visible widget changes; never substitute a mockup for a screenshot.

Check the controls with keyboard and pointer input, narrow layouts, and both
themes. Verify `pnpm docs:export` includes the images and rewrites their links.
These fixture checks establish rendering and interaction, not real capture or
recognition behavior.
