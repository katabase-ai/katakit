# Example demos

An example demo is a complete application built to show a Katakit feature in use.
We keep each demo independently copyable so someone can run it, examine its
behavior, and adapt it without taking the rest of this repository along. Unlike
an [application starter](https://github.com/katabase-ai/katakit/blob/main/examples/starters/README.md),
which provides a small foundation for a platform, a demo demonstrates a particular
feature through a working application.

## Packaging demos for deployment

The same demo can run on its own or inside a gallery that presents it alongside
other demos:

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

**Today**, the same `examples/demos/` directories are editable workspace projects
and the source of standalone copies. Workspace linking lets us develop against
local Katakit libraries, while a copied demo installs the package versions in
its manifest from npm. A workspace build therefore cannot prove the copy works
against published packages. Our standalone copy checks use freshly packed local
libraries outside the workspace; after a package release, we update example
dependencies in a reviewed follow-up and verify against npm. The
[example maintenance guide](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
owns copy checks, and the [release guide](https://github.com/katabase-ai/katakit/blob/main/.github/RELEASING.md)
owns package publication and version updates.

**Proposed, not yet implemented:** We would separate the editable demos from
reviewed public copies. These are intended roles, not directories already in use:

```text
internal/
  examples/demos/<name>/   editable development authority
  example-files/           canonical sources and copy manifest
examples/
  demos/<name>/            reviewed, independently copyable public snapshot
  starters/                unchanged; no second starter tree
gallery/                   one host, selecting development or public demos
```

Maintainers would edit and test the internal demos against local packages without
changing what visitors copy. A separate, reviewed promotion would copy complete
demo directories into `examples/demos/` from an explicit committed source revision,
using per-package versions confirmed available on npm. It could promote an
example-only change without a library release; a change requiring new packages
would wait for those versions to be published. The two demo trees need not match
between promotions. Public snapshots would be installed, built, and checked
outside the workspace against npm, not merely built in the checkout.

Promotion would preview added, removed, and overwritten files and dependency
changes, refuse unexpected public-only edits, and record the source revision,
package versions, and a reproducible file inventory outside the copied demos.
Public-only fixes would first return to the development authority so the next
promotion could not silently erase them. Copies would remain complete runnable
directories, without secrets, installed dependencies, caches, or build output;
promoting the same inputs again would make no change. Promotion would be distinct
from the existing command that copies an example for a user.

Local gallery development would load development demos; a normal public gallery
build would load promoted public demos. A website would still choose demos from a
pinned Katakit revision: promotion alone would not update that website, and public
source links and copy commands would point to the promoted snapshot at the revision
the website adopted. Both gallery selections and an independent gallery copy
would need verification. The [copy-maintenance proposal](https://github.com/katabase-ai/katakit/issues/21#issuecomment-7322251430)
is the source for this planned split and promotion; neither workflow exists today.

## Reusing code across demos

Several demos need similar UI, but a person copying just one demo must get
everything it needs to run and change that application. Sharing code through a
sibling directory or a symlink would break that independence; a shared UI package
would add a dependency for small presentation pieces. Instead, we distinguish
feature-specific code, deliberately identical local files, and gallery-only
hosting code by who owns them:

- **Demo-specific behavior and UI** would stay in the owning demo, including
  components that merely look similar to another demo's. A standalone demo cannot
  import files from a sibling directory.
- **Intentionally identical presentation files** would live as ordinary local
  files in each demo. One canonical source and an explicit manifest under
  `internal/example-files/` would name every authorized development-demo copy.
  A read-only check would detect missing or changed copies; synchronization would
  update only those destinations, never the public snapshots between promotions.
  The manifest would reject escaping paths, symlinks, duplicate destinations, and
  targets outside development demos. We would adapt the existing whole-file sync
  rather than add another mechanism.
- **Gallery-specific adapters and shared hosting** would stay in `gallery/`, which
  can import demos but is not imported by them. The public gallery copy would
  carry the demo sources and styles it composes as regular files.

Today the canonical presentation files live under `scripts/standalone-ui/`, and
the existing sync and check cover only their intentional whole-file copies. The
proposal would move those sources and make destinations explicit, not
automatically enroll every similar-looking file, rewrite parts of files, or
scaffold new demos. The
[example maintenance guide](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
owns today's copy-maintenance commands.
