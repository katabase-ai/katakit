---
documentationMaturity:
  level: reviewed
---

# Gallery

We use the gallery to present independently runnable [example demos](example-demos.md)
in one browsing experience. A demo still works when copied on its own; the gallery
adds the navigation, shared input, and service connections needed to explore several
demos together. We keep those concerns outside the demos so a person adapting one
does not need to bring the gallery along.

## Why we have a gallery

A standalone demo is a useful starting point for building an application, but it
does not need to implement navigation between other demos or configure services
for a gallery or consuming website. The gallery composes demo source instead of moving application
behavior into a shared gallery package. It can give visitors a consistent way to
discover demos while leaving each demo's behavior, UI, and standalone setup local
to that example. The dependency goes one way: the gallery imports demos, never the
reverse. A copied gallery includes the demo source and styles it uses as local files.

## Who owns what

- **The demo** owns its feature behavior, application state, local UI, and standalone
  entry point. Its view can accept application-level inputs without knowing it is
  being hosted in the gallery.
- **The gallery** owns the catalogue, shared presentation and microphone input, and
  adapters that connect demos to those services. A gallery-only wrapper stays here
  even if it serves just one demo.
- **The consuming website's integration layer** chooses which demos to show and
  supplies routing, model admission, credentials, service URLs, and publication
  policy. The gallery does not import those private services.

When run on its own, the local gallery supplies that integration layer. A consuming
website can instead supply its own while reusing the portable gallery modules.

These boundaries let the local gallery and a website host the same demo without
making either integration layer responsible for the demo's application behavior. The
[gallery README](https://github.com/katabase-ai/katakit/blob/main/gallery/README.md)
describes the local integration layer and the portable modules a website can consume.

## How the gallery composes demos

We register a demo's description, requirements, and lazy loader together in one
catalogue. The description is available for navigation before the demo's browser
code loads. Opening a demo then loads its code and attaches a runtime; listing it
must not request a microphone, load a model, or start inference.

Gallery-owned adapters connect the demo's ordinary view to shared services. Common
wiring belongs in the gallery's integration wrapper, while a genuine interaction
difference stays in a demo-specific adapter. For example, Color Clash uses its
Play action to begin capture, so its gallery adapter coordinates that action with
the shared microphone. This does not change how a copied Color Clash demo runs.
For catalogue fields, adapter contracts, and integration steps, follow the
[gallery contributor guidance](https://github.com/katabase-ai/katakit/blob/main/gallery/shared/AGENTS.md)
and [gallery README](https://github.com/katabase-ai/katakit/blob/main/gallery/README.md).

## Adding and verifying a demo

1. Build the independently runnable demo, then register its description, requirements,
   and lazy loader in the gallery catalogue. Keep gallery-specific wiring in the gallery
   adapter, not the standalone demo.
2. Route consent-bearing primary actions through `GalleryCaptureControls`: Welcome's
   microphone setup and ordinary demos use its speech controls; custom game adapters
   pass Play/Start actions through its controlled `action` prop. A plain game button
   that calls the capture owner directly skips the Terms notice and the first-click
   acceptance callback. Keep Cancel/Stop actions secondary rather than treating them
   as consent. The integration layer supplies `termsUrl` to `Gallery` (or `GalleryTermsContext`
   for an embed) and mounts `GalleryConsentProvider` above its routes and embeds
   with an `onAccept` callback. Without a Terms URL there is no notice or acceptance;
   without `onAccept` the provider remembers the click but does not report it to the
   integration layer. Set `acceptanceKey` when a new policy revision must show a fresh notice.
3. Verify Welcome and each added live demo's first eligible primary click with the integration layer's
   Terms and consent context: the notice is visible before the click, the click reaches
   integration layer's `onAccept` callback, and the action still runs. Check the custom game's
   Play/Start path as well as the ordinary speech-control path. Confirm secondary
   actions do not accept consent. Test the standalone demo and the gallery copy
   separately; builds alone cannot verify live microphone or receipt storage in the integration layer.
   The callback is best-effort and does not wait for storage: verify delivery and
   retries in the consuming website's integration layer rather than treating the local accepted flag as a receipt.

For a game that supplies its Play action to a gallery-owned adapter, the action must
pass through the shared control (illustrative adapter code):

```tsx
// Do: preserve the game's click handler and the gallery's consent presentation.
renderAction={action => <GalleryCaptureControls action={action} />}

// Don't: a plain button bypasses the consent notice and acceptance callback.
renderAction={action => <button onClick={action.onClick}>{action.label}</button>}
```

## Publication and verification

Adding a demo to Katakit's gallery catalogue makes it eligible for selection; it
does **not** publish it on a consuming website. Its integration layer must adopt a pinned Katakit
source revision and explicitly select the demo for publication. Source links and
copy commands should refer to the same revision visitors are using, rather than
silently offering a different version. Gallery changes can be adopted without a
new library release, but consuming websites still need to verify the revision they adopt.

We check the standalone demo, the gallery's independent copy, and the consuming
website's integration layer as separate paths. A workspace build can hide missing files or dependencies
in a copied demo; a passing copy build cannot prove live microphone or model
behavior. The [gallery README](https://github.com/katabase-ai/katakit/blob/main/gallery/README.md)
owns the copy and verification commands. Website-specific checks belong with that
integration layer.

## Microphone ownership when switching demos

The gallery keeps one microphone input owner across navigation, while each demo
visit owns its own runtime and history. When someone leaves a demo, the gallery
stops capture and drains its final results to the outgoing runtime before closing
that runtime and attaching the next demo. The loaded speech model can remain
available, but listening and application content do not carry over. Cancelling
pending setup prevents an abandoned demo from requesting permission later.

This handoff avoids losing final transcript results or letting input from one
demo appear in another. The [gallery's lifecycle guidance](https://github.com/katabase-ai/katakit/blob/main/gallery/shared/AGENTS.md)
and [runtime setup](https://github.com/katabase-ai/katakit/blob/main/gallery/README.md#shared-input-and-separate-demo-runtimes)
own the exact implementation and checks.
