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
[gallery README](https://github.com/katabase-ai/katakit/blob/main/gallery/README.md)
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
[gallery contributor guidance](https://github.com/katabase-ai/katakit/blob/main/gallery/shared/AGENTS.md)
and [gallery README](https://github.com/katabase-ai/katakit/blob/main/gallery/README.md).

## Publication and verification

Adding a demo to the gallery catalogue makes it available to a host; it does not
publish the demo on every website. A consuming host selects demos from a pinned
Katakit source revision. Source links and copy commands should refer to the same
revision visitors are using, rather than silently offering a different version.
Gallery changes can be adopted without a new library release, but hosts still need
to verify the revision they adopt.

We check the standalone demo, the gallery's independent copy, and the consuming
host as separate paths. A workspace build can hide missing files or dependencies
in a copied demo; a passing copy build cannot prove live microphone or model
behavior. The [gallery README](https://github.com/katabase-ai/katakit/blob/main/gallery/README.md)
owns the copy and verification commands. Host-specific checks belong with that
host.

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
