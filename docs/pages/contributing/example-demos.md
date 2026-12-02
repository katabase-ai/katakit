# Example demos

Example demos are complete applications that show Katakit features in use. This
page explains how we make them available, develop and publish them, and reuse
code between them.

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

Both hosts use the same demo implementation.

## Checking standalone copies

`examples/demos/` holds both the demos we edit in the workspace and the
directories people copy. Workspace linking uses local Katakit libraries, but a
copied demo installs the package versions declared in its manifest from npm.
A workspace build therefore cannot prove that the copy works with those
published versions.

Standalone copy checks use freshly packed local libraries outside the workspace.
After a package release, we update example dependencies in a reviewed follow-up
and verify against npm. The [example maintenance guide](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
owns the copy checks; the [release guide](https://github.com/katabase-ai/katakit/blob/main/.github/RELEASING.md)
owns package publication and version updates.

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
demos. Importing from a sibling demo or using symlinks would make a standalone
copy depend on the checkout's layout. A shared UI package would add a dependency
for code the recipient should be able to edit locally.

Instead, we copy deliberately shared files into each demo and provide utility
scripts to check that those copies stay in sync. The scripts copy whole files.

That leaves us with three types of code:

- **Demo code** stays in the owning demo, including components that merely look
  similar to another demo's. A standalone demo cannot import files from a sibling
  directory.
- **Shared files** live as ordinary local files in each demo. Canonical
  sources under `scripts/standalone-ui/` are copied in full, and a read-only check
  detects drift in those intentional copies.
- **Gallery code** stays in `gallery/`, which can import demos but is not imported
  by them. A standalone gallery copy carries the demo sources and styles it
  composes as regular files.

The [example maintenance guide](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
lists the sync and check commands. The [copy-maintenance proposal](https://github.com/katabase-ai/katakit/issues/21#issuecomment-7322251430)
tracks the design discussion.
