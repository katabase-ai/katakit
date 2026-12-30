---
documentationMaturity:
  level: reviewed
---

# Gallery

We use the gallery to present independently runnable [example demos](example-demos.md)
in one browsing experience. A demo still works when copied on its own; the gallery
adds the navigation, shared input, and host connections needed to explore several
demos together. We keep those concerns outside the demos so a person adapting one
does not need to bring the gallery along.

## Why we have a gallery

A standalone demo is a useful starting point for building an application, but it
does not need to implement navigation between other demos or configure services
for a larger host. The gallery composes demo source instead of moving application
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
- **The consuming host** chooses which demos to show and supplies routing, model
  admission, credentials, service URLs, and publication policy. The gallery does not
  import those private services.

These boundaries let the local gallery and a website host the same demo without
making either host responsible for the demo's application behavior. The
[gallery README](https://github.com/katabase-ai/katakit/blob/main/internal/gallery/README.md)
describes the local host and the portable modules another host can consume.

## How the gallery composes demos

We register a demo's description, requirements, and lazy loader together in one
catalogue. The description is available for navigation before the demo's browser
code loads. Opening a demo then loads its code and attaches a runtime; listing it
must not request a microphone, load a model, or start inference.

Gallery-owned adapters connect the demo's ordinary view to shared hosting. Common
wiring belongs in the gallery's hosting wrapper, while a genuine interaction
difference stays in a demo-specific adapter. For example, Color Clash uses its
Play action to begin capture, so its gallery adapter coordinates that action with
the shared microphone. This does not change how a copied Color Clash demo runs.
For catalogue fields, adapter contracts, and integration steps, follow the
[gallery contributor guidance](https://github.com/katabase-ai/katakit/blob/main/internal/gallery/shared/AGENTS.md)
and [gallery README](https://github.com/katabase-ai/katakit/blob/main/internal/gallery/README.md).

## Sample data

The gallery's [sample data](../sample-data/README.md) is independent of
demo registration. A host can offer discovery and preview without enabling
recorded input. Only offer a destination when that demo can accept the
published media. The demo still owns its Start action and consent flow.
See [Preparing samples](samples.md) for source review and publication checks.

## Adding and verifying a demo

1. Build the independently runnable demo, then register its description, requirements,
   and lazy loader in the gallery catalogue. Keep host-specific wiring in the gallery
   adapter, not the standalone demo.
2. Route consent-bearing primary actions through `GalleryCaptureControls`: Welcome's
   microphone setup and ordinary demos use its speech controls; custom game adapters
   pass Play/Start actions through its controlled `action` prop. A plain game button
   that calls the capture owner directly skips the Terms notice and the first-click
   acceptance callback. Keep Cancel/Stop actions secondary rather than treating them
   as consent. The host supplies `termsUrl` to `Gallery` (or `GalleryTermsContext`
   for an embed) and mounts `GalleryConsentProvider` above its routes and embeds
   with an `onAccept` callback. Without a Terms URL there is no notice or acceptance;
   without `onAccept` the provider remembers the click but does not report it to the
   host. Set `acceptanceKey` when a new policy revision must show a fresh notice.
3. Verify Welcome and each added live demo's first eligible primary click with host
   Terms and consent context: the notice is visible before the click, the click reaches
   the host `onAccept` callback, and the action still runs. Check the custom game's
   Play/Start path as well as the ordinary speech-control path. Confirm secondary
   actions do not accept consent. Test the standalone demo and the gallery copy
   separately; builds alone cannot verify live microphone or host receipt storage.
   The callback is best-effort and does not wait for storage: verify delivery and
   retries in the consuming host rather than treating the local accepted flag as a receipt.

For a game that supplies its Play action to a gallery-owned adapter, the action must
pass through the shared control (illustrative adapter code):

```tsx
// Do: preserve the game's click handler and the gallery's consent presentation.
renderAction={action => <GalleryCaptureControls action={action} />}

// Don't: a plain button bypasses the consent notice and acceptance callback.
renderAction={action => <button onClick={action.onClick}>{action.label}</button>}
```

## Publication and verification

### Choose the right checkout

Run `pnpm build:pkgs` and `pnpm -F @katakit/gallery-dev dev` to work on
`internal/gallery/`. It imports editable demos and workspace libraries. Hosted PR previews
use this same host. Switching the preview UI to public mode changes its connection policy;
the code still comes from development.

The public application is `gallery/`. It owns copies of the selected demo sources under
`sources/`, shared CSS under `styles/`, and exact direct dependency versions in its manifest.
`pnpm examples:copy gallery <new-directory>` copies this snapshot. Publishing a package or
promoting a standalone demo leaves it unchanged. Use `pnpm -F @katakit/gallery build` and
`pnpm -F @katakit/gallery preview` to inspect it locally.

The first snapshot uses the host and seven public demo sources from `3f83b22`, the
website's pin at migration time. Six of those demos were selected by the website.
The migration used the new build configuration to remove workspace alias discovery.
Development already includes Topic Detection, Transcript Cleanup and newer settings.
Expect the next dry run to show those differences; review them before adoption.

### Promote a gallery

1. Choose a reviewed Katakit commit. Check that each demo selected in
   `scripts/gallery-demo-sources.mjs` has a compatible **public** `examples/demos/<name>/src`.
   For example, a new adapter may work with the editable demo while the published view still
   expects different props. Promote any required [standalone demos](example-demos.md) first.
   Publish any required library APIs before changing `scripts/gallery-pins.json`. A host-only
   fix can reuse existing pins. Commit the inputs before generating output.
2. On a clean branch at that revision, run `pnpm gallery:promote` to review the list of
   additions, updates and deletions. Run `pnpm gallery:promote --write` to generate the snapshot.
   If the manifest changed, run `pnpm install --lockfile-only` and reinstall with
   `pnpm install --frozen-lockfile`. Stage `gallery/` and any lockfile changes and review
   `git diff --cached`, including the catalogue, new files, removals and dependency changes.
3. Check `gallery/promotion.json` for the input commit, demo selection, versions and digests.
   `pnpm gallery:check` checks the frozen files against the recorded digest, even if development
   has advanced. Run `pnpm check` and `pnpm gallery:copy-check --registry`. In a browser,
   visit the affected demos, navigate away and back, and exercise changed controls. Record
   which inputs, permissions, model calls and error paths were actually tested.
4. Commit the generated changes separately and open a promotion PR with that evidence.
   Run the dry run again on the clean result; it should report no changes. If verification
   fails, correct the source inputs and regenerate. Never fix a generated file by hand.

### Adopt or roll back a revision

Inspect the website deployment's `pkgs/website/katakit-source.json` to identify the live
Katakit commit. Read `gallery/promotion.json` **at that commit** for snapshot provenance.
The promotion input SHA identifies the development inputs; the website needs the merged
commit **containing the output**. Check the website's selected entries in
`pkgs/website/src/gallery/websiteGalleryDemos.ts` and confirm the deployed routes.

In Protozoa, propose the exact merged revision in a separate website PR. The manual
**Update Katakit Gallery** workflow proposes the latest merged Katakit `main`; review its
SHA before adoption. The pin also updates documentation. Verify both with
`pnpm -F website build:verify`, check the website preview including navigation and the
homepage embed, and follow the website's deployment procedure. A Katakit promotion alone
does not deploy anything.

For a website rollback, restore the prior verified pin and compatible host selection in a
website PR and repeat verification. To roll back the public snapshot itself, revert the
promotion commit, including its lockfile change, and verify the restored copy.
All changes to public demos and the public gallery, including hotfixes, go through
promotion. When the current development revision contains changes that are not ready
for publication, maintainers determine the appropriate source revision and integration
strategy on a case-by-case basis.

### Website selection

Adding a demo to Katakit's gallery catalogue makes it eligible for selection; it
does **not** publish it on a consuming website. That host must adopt a pinned Katakit
source revision and explicitly select the demo for publication. Source links and
copy commands should refer to the same revision visitors are using, rather than
silently offering a different version. Gallery changes can be adopted without a
new library release, but hosts still need to verify the revision they adopt.

We check the standalone demo, the gallery's independent copy, and the consuming
host as separate paths. A workspace build can hide missing files or dependencies
in a copied demo; a passing copy build cannot prove live microphone or model
behavior. The [gallery README](https://github.com/katabase-ai/katakit/blob/main/internal/gallery/README.md)
owns the copy and verification commands. Host-specific checks belong with that
host.

## Microphone ownership when switching demos

The gallery keeps one microphone input owner across navigation, while each demo
visit owns its own runtime and history. When someone leaves a demo, the gallery
keeps the outgoing runtime attached until the capture adapter's stop operation
finishes. It then closes that runtime before attaching the next demo. The loaded speech model can remain
available, but listening and application content do not carry over. Cancelling
pending setup prevents an abandoned demo from requesting permission later.

In workspace development, the [streaming hooks](../reference/transcription/use-transcriber.md)
keep Moonshine running across pauses. Stopping capture clears the draft without
asking the worker to finalize unfinished speech. A demo that needs the last words
must distinguish a provisional draft from an already delivered final segment.

The [gallery's lifecycle guidance](https://github.com/katabase-ai/katakit/blob/main/internal/gallery/shared/AGENTS.md)
and [runtime setup](https://github.com/katabase-ai/katakit/blob/main/internal/gallery/README.md#shared-input-and-separate-demo-runtimes)
own the exact implementation and checks.
