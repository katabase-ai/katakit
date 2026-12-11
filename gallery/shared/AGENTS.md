# Shared gallery presentation

These modules run in the local gallery and can be consumed by another website from a pinned
source checkout. They do not own application bootstraps, routing, or private services.

- Follow the [Gallery guide](../../docs/pages/contributing/gallery.md) for composition and
  ownership boundaries; the detailed authoring contract is below.
  `galleryDemoDetails.ts` declares React demo metadata and lazy loaders once;
  `galleryDemos.tsx` derives components generically, without per-demo branches.
  Use one `requiredCapabilities` declaration for requirement/data-handling consumers and
  separate descriptive tags. Keep extension information pages out. `#gallery-react-catalogue`
- Keep common integration wiring and custom adapters gallery-owned. Reuse `GalleryDemo` leases/readiness;
  preserve Notes error adaptation, transcription introductions, and game capture coordination.
  Catalogue imports must not invoke loaders or create runtimes. Preserve explicit integration-layer selection.
- `GalleryRunLocally` copies a demo with `npx degit` from its `sourcePath` on public `main`.
  Give an entry `copyDirectory` only when that path is a standalone example a
  plain `pnpm install` and `pnpm dev` can run; check a real `degit` copy before adding one.
  The prompt must not ask an agent to handle an API key without asking the person first.
  `#gallery-run-locally`
- Keep metadata and `Gallery.tsx` free of eager recognizer/runtime imports. Welcome loads lazily. Accept links
  and children rendered by the integration layer instead of importing its router. `#gallery-portable-presentation`
- `Gallery` wraps Welcome and active demo content in one persistent `GalleryDemoFrame`; it owns one loading view across
  lazy imports/hydration and runtime handoff. `GalleryDemo` reports a settled lease before reveal.
  Reserve only the outgoing dimensions while loading, release the height when ready, and disconnect
  size observers on transition/unmount. Keep stop/drain/close ordering and gameplay behavior unchanged.
  `#gallery-demo-transitions`
- `GalleryDemoHeader` renders metadata titles/descriptions and the privacy badge independently of
  lazy code and runtime readiness. Adapters suppress embedded introductions only when that header
  is present. Keep the 36px/28px title scale and shared spacing in gallery CSS. The body reserves space
  immediately and shows activity only after 250ms; clear the timer on completion/navigation/unmount,
  respect reduced motion, and keep status announcements outside the busy incoming content.
  `#gallery-demo-header`
- Welcome uses the same header and delayed frame; its page readiness follows code/hydration.
  Keep microphone setup, permission, and download feedback in the visible page, independent of
  navigation loading. Keep its immediate copy free of eager microphone imports. `#gallery-welcome-loading`
- Scope portable gallery CSS beneath `.katakit-gallery`; the shared tooltip's own `.gallery-tooltip`
  root also scopes its header presentation outside that grid. Import only `internal/site-ui/components.css`.
  Own inner typography, spacing, and control rules here so surrounding website CSS and demo-local button
  defaults cannot change the composition. The integration layer supplies font/palette tokens. The local gallery opts
  into `theme.css`, the website-aligned Cobalt skin, with locally served licensed fonts; other integrations
  may use their own tokens. Never import a global reset from portable gallery modules. `#gallery-scoped-styles`
- `createGallerySpeech` wraps the delivered microphone transcriber. Keep a single active sink
  through awaited stop/drain, then close its runtime before creating the next. Keep only the model
  across navigation. Hiding the tab stops capture; root teardown disposes it. `#gallery-input-lifecycle`
- Instantiate demos only from a granted lease. Keep integration-layer capture and view subscriptions
  under their respective owners; stop Katakit through its running instance. Plugin-owned
  cleanup belongs in `[START]`, not in the gallery adapter. `#gallery-runtime-cleanup`

- `galleryModel.tsx` owns the integration-layer model contract for `remoteModel` demos. `Gallery` takes one
  `connectModel`; a demo's gallery adapter reads it through `useGalleryModel` and converts connection
  errors to its example's own error class. Keep it free of any one demo's types, and keep
  admission and private service URLs in the integration layer. `galleryInference.ts` owns the optional
  visitor-key transport and local-storage policy; never include keys or endpoint URLs in diagnostics. `#gallery-model-connection`
- `galleryEvents.ts` owns the integration-layer measurement contract. `GallerySpeechProvider` takes one optional
  `onEvent`; `createGallerySpeech` derives speech events from phase changes, adapters report the
  demo actions they own, and `GalleryDemoFrame` reports the kind of control clicked. Events carry
  catalogued keys, error codes, counts, and durations: never audio, recognized or typed text,
  prompts, model output, or labels read from the DOM. Do not add reporting to the copyable
  examples; a finer-grained action reaches the integration layer through its gallery adapter. A callback
  that throws must not interrupt capture. `#gallery-host-events`
- Public mode is the default. `GalleryModeProvider` enables developer tools only when an integration layer explicitly
  opts in through build configuration. Public mode and public preview ignore saved developer keys;
  never enable BYOK through a visitor URL or local-storage flag. `#gallery-developer-mode`
- `developerMode` describes the integration layer's build capability. `GalleryModeProvider` owns `isPublicPreview`
  and derives `isDeveloperView` for every UI/connection decision. Keep environment checks in the
  integration layer; do not create independent mode flags in gallery components. `#gallery-mode-state`
- Keep `GallerySpeechProvider` and `GalleryModeProvider` above the integration layer's header/outlet. The header’s
  `GalleryPreviewToggle` remains visible in developer builds while previewing public mode; it never
  renders in a public build. Mode transitions invalidate inference immediately, preserve saved
  developer settings/local content; a demo that is listening reconnects through the new mode's connection. `#gallery-public-preview`
- Both modes use `GallerySpeechControls` for the shared account and usage
  controls. Settings opens the account/allowance page in public mode and Configure models with
  Configuration/Grid route tabs in developer mode. Integration-layer navigation comes through `onOpenSettings`;
  developer-only inference recovery still uses `onConfigureOperation`.
  `GalleryFooter` measures the footer for mobile spacing; keep these controls outside demo navigation. `#gallery-shared-controls`
- Plain hover text uses `GalleryTooltip` (custom triggers) or its `GalleryTooltipButton` adapter.
  Keep hover/focus/tap/dismissal behavior there. `galleryTooltip.css` owns shared panel/caret styling
  for those tooltips and interactive privacy/account popovers; use side/alignment options and local
  sizing variables instead of copying that CSS. Popovers retain their own interaction/focus rules. `#gallery-hover-panels`
- Developer pages use the current catalogue/capability metadata. Configure models configures local
  transcription and inference; key and model are visible together, endpoint overrides under Advanced.
  Configured indicates a selection, not a successful model/provider check. Do not add simulated signup
  actions, unsupported operations, or disabled demo navigation. `#gallery-operation-pages`
- Testing/listening stays in Welcome or each demo using `GalleryCaptureControls`. Route every
  consent-bearing primary action through it, including Welcome setup and custom game adapters'
  Play/Start actions (use its controlled `action` prop); do not bypass it with a plain button.
  It presents the integration layer's Terms notice when given a Terms URL and remembers the first eligible
  click in `GalleryConsentProvider`; reporting that click to the integration layer requires `onAccept`.
  The callback is best-effort, not proof of receipt. Secondary Cancel/Stop actions do not
  accept consent. See the
  [Gallery guide](../../docs/pages/contributing/gallery.md#adding-and-verifying-a-demo).
  Keep inference admission, verification, and errors inside the demo. Integration-layer-reported allowance
  lives in the shared footer; retain it across demo visits, clear it when the inference source
  is invalidated, and never invent missing usage.
  Account identity/actions come from the integration layer; do not simulate authentication. Navigating to setup is ordinary route
  exit: stop/drain the outgoing demo; retain the loaded model and saved settings. `#gallery-runtime-handoff`
