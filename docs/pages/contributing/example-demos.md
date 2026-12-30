---
documentationMaturity:
  level: reviewed
---

# Example demos

Example demos are complete applications that show Katakit features in use. This
page explains how we make them available, develop and publish them, and reuse
code between them. [Anatomy of a Katakit App](../concepts/anatomy-of-a-katakit-app.md) explains the usual
application parts and how they connect.

## Packaging demos for deployment

We keep each demo independently copyable so someone can run and adapt it without
taking the rest of this repository along. The same demo can run on its own or
inside a gallery that presents it alongside other demos:

- **Standalone.** Each demo owns its feature behavior, application state, UI,
  assets, setup, and connections to input and models. A copied directory installs
  published package versions without importing a sibling demo, the gallery, or
  private repository code. Someone can change it without learning how we host
  the collection. The [example maintenance guide](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
  explains how to copy and check a demo; each demo's README covers its setup.

- **In the gallery.** The [Gallery](gallery.md) imports demo source and supplies
  shared hosting and gallery-specific connections. Demos never import gallery or
  website code, so the same application can run alone or in a shared host without
  taking that host along in a standalone copy. The Gallery page explains how the
  host composes, publishes, and switches between demos.

These are hosting choices, not separate implementations of the feature. Which
version of a demo each host uses is a separate question.

## Development and published versions

### Current state

`internal/examples/demos/` holds editable demos; `examples/demos/` holds public
copies. Both are private workspace packages with distinct names. Editable demos
use `workspace:*` to link local Katakit libraries. Public demos install their
pinned versions from npm, both inside and outside the workspace.

Standalone copy checks pair editable demos with freshly packed local libraries and
public snapshots with their declared npm versions. Both run outside the workspace.
After a package release, we update example dependencies in a reviewed follow-up
and verify against npm. The [example maintenance guide](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
owns the copy checks; the [release guide](https://github.com/katabase-ai/katakit/blob/main/.github/RELEASING.md)
owns package publication and version updates.

### Split directories and promotion

The demo directories are now separate:

```text
internal/
  examples/demos/<name>/   editable development authority
examples/
  demos/<name>/            reviewed, independently copyable public snapshot
  starters/                unchanged; no second starter tree
internal/gallery/          editable host, consuming editable demos
gallery/                   promoted host with its own frozen demo sources
```

- **Development:** Maintainers edit internal demos against local packages without
  changing the copies visitors download. The two trees need not match.
- **Copying:** `pnpm demos:promote <name>` previews additions, updates and removals;
  `--write` copies a committed development demo into its public directory. Review
  and commit the resulting public diff separately. The tool excludes credentials
  and generated output and preserves the public copy's distinct private package name.
- **Published dependencies:** Promotion resolves each Katakit package's `latest` tag
  on npm before writing any snapshot and pins the exact version returned. After a
  release, promote all demos with `pnpm demos:promote --all --write`. Verify the
  promoted copies with `pnpm demos:copy-check --registry`.
- **Gallery and website:** Local gallery development and PR previews use editable demos;
  [gallery promotion](gallery.md#publication-and-verification) freezes its own copies of selected public demos. A website still chooses
  demos from a pinned Katakit revision, so promotion will not update it
  automatically. Public source links and copy commands will point to the promoted
  snapshots at the revision the website adopts.

## Reusing code across demos

Inside the gallery, demos appear side by side and often use the same kinds of
components, widgets, and styles. Outside the gallery, each demo must stand alone,
and the person who copies it must be free to change its code and styling. This
creates a tension: we need to maintain common code across demos without making
a copied demo depend on the gallery or files outside its own directory.

The reuse approach must satisfy these requirements:

- A person can copy any demo with `degit`, then install and run it outside the
  Katakit checkout without files from another demo or the gallery.
- A person who copies a demo can change its components, widgets, and styles
  without changing another demo.
- Files we deliberately share across demos can be kept identical and checked
  for drift.
- A demo can be published in the gallery without changing its standalone
  application.
- A demo never depends on gallery-specific code.

Some common ways to share code do not work for independently copyable
demos. Importing from a sibling demo or leaving symlinks in public demos would
make a standalone copy depend on the checkout's layout. A shared UI package would add a dependency
for code the recipient should be able to edit locally.

Instead, editable demos link deliberately shared files and promotion inlines
their contents into public copies. Shared files remain whole: there is no templating
or partial-file rewriting.

That leaves us with three types of code:

- **Demo code** stays in the owning demo, including components that merely look
  similar to another demo's. A standalone demo cannot import files from a sibling
  directory.
- **Shared files** live in the private `internal/examples/shared/` workspace package,
  whose dependencies must already be declared by every editable demo. Editable demos may use
  relative file symlinks to this directory; the UI sync/check commands maintain
  the current three links. Promotion resolves approved links to regular files.
  Public copies change only through promotion and contain no symlinks.
- **Editable gallery code** stays in `internal/gallery/`, which can import demos but is not imported
  by them. A standalone gallery copy carries the demo sources and styles it
  composes as regular files.

The [example maintenance guide](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
owns the current sync and check commands.

Directory links, chained links, and links outside the shared-source directory
are rejected. Public snapshots remain regular, independently copyable files.
