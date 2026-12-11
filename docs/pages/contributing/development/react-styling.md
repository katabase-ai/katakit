# React package styling

`@katakit/react` ships its own compiled UnoCSS stylesheet. DevTools and the
public widgets mount it inside their shadow roots, so an application does not
need to install UnoCSS or generate classes for them. This boundary matters
when changing a view: a utility visible in the source is not enough if the
published bundle omits its CSS or the shadow root does not load it.

## Choose a home for each rule

- **Static layout and spacing:** Prefer literal UnoCSS utility classes in the
  React source. Keep them visible to the package build, including classes for
  known variants. Do not assemble a utility class from a runtime value.
- **Colors and stateful rules:** DevTools owns its fixed dark palette. Public
  widgets use color variables supplied by the integration layer with fallbacks; preserve those
  variables rather than replacing them with a DevTools color. Selector-based
  rules such as a recording indicator or hover state can stay in a widget's
  scoped CSS. Not every CSS rule needs to become a utility.
- **Data-driven values:** Keep positions, sizes, and responses calculated from
  inputs in SVG attributes, inline CSS custom properties, or other appropriate
  element properties. A class describes a known presentation; it should not
  encode a new value for each audio level or timeline delivery.

For example, a public microphone view receives the integration layer's `active` state and
normalized `level`. The integration layer may set `--color-muted`; the view should retain
that token and derive its visual response from the level without constructing
a new class at runtime. This illustrative snippet belongs **inside a widget's
shadow root**, after its bundled stylesheet link:

**Do** — keep layout classes literal, the integration layer's color variable available, and
the measured response in a property:

```tsx
import type { CSSProperties } from 'react';

const ExampleIndicator = ({ level }: { level: number }) => {
  const response = Math.sqrt(Math.max(0, Math.min(1, level)));
  const style = { '--response': response } as CSSProperties;
  return (
    <span
      className="grid size-11 place-items-center rounded-full text-[var(--color-muted,#667085)]"
      style={style}
    >
      <span className="opacity-[var(--response)]">●</span>
    </span>
  );
};
```

**Don't** — construct a size utility from a sampled value and replace the integration layer's
color with the DevTools palette:

```tsx
const ExampleIndicator = ({ level }: { level: number }) => (
  <span className={`grid size-${Math.round(level * 11)} text-zinc-400`}>
    <span>●</span>
  </span>
);
```

The package build cannot discover every `size-*` that runtime audio might
produce; `text-zinc-400` also discards the application's `--color-muted`.
The example is a styling distinction, not a new public widget API. Existing
DevTools timeline coordinates have a different owner: the viewport calculation
supplies numeric SVG `x1`/`x2` and `transform` values, while literal classes
style the line and labels. Do not turn those coordinates into generated classes
or treat DevTools' fixed palette as an integration-layer theme contract.

## Verify the shipped result

Build `@katakit/react` and check that the classes used by the change are in
its embedded stylesheet and linked inside the affected shadow root. Run the
focused component tests, then view the result at the relevant viewport and
interaction states. For a styling-only refactor, compare matching before and
after views; public widgets also need their supported integration-layer colors checked in
light and dark themes. If claiming that a consuming application needs no
UnoCSS setup or that DevTools stays out of production, verify those claims
in a consuming application, not just a workspace build. Put review-only
captures in the PR description as [visual review evidence](../how-we-review-prs.md#visual-review-evidence).
