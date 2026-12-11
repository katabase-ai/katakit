# React-specific APIs

Re-export the observable timeline from the package's `src/index.ts` barrel.

- Preserve and test the package's `useObservable` and `useObservableLatest` hooks for
  React views. The former accumulates deliveries since subscription; the latter
  requires a synchronous value on every subscription. Both release their view
  subscription on unmount, not the runtime or microphone. See the
  [observable hook reference](../../docs/pages/reference/react/use-observable.md).
- The home for DevTools is this package. Keep their UI components
  internal to DevTools rather than exposing a public design system or duplicating them
  into examples.
- DevTools should render only in development by default and ship compiled CSS
  without requiring a consumer Tailwind/UnoCSS setup. Verify production exclusion and
  CSS isolation in a consuming application before claiming either behavior.
- For React DevTools and widgets, prefer the package's bundled UnoCSS utilities for
  static layout and spacing. Keep integration-layer theme tokens, selector-dependent styling, and
  data-driven values in CSS or properties as appropriate; do not turn runtime values
  into constructed utility class names. Preserve DevTools' own palette and the
  public widgets' integration-layer theme behavior. See [React package styling](../../docs/pages/contributing/development/react-styling.md).
- Do not build a component registry or extensibility platform as an incidental cleanup.
