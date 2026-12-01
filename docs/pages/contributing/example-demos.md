# Example demos

An example demo is a complete application built to show a Katakit feature in use.
We keep each demo independently copyable so someone can run it, examine its
behavior, and adapt it without taking the rest of this repository along. Unlike
an [application starter](https://github.com/katabase-ai/katakit/blob/main/examples/starters/README.md),
which provides a small foundation for a platform, a demo demonstrates a particular
feature through a working application.

## How demos are run

A demo runs either as a standalone application or as part of the gallery. On its
own, each demo has its feature behavior, application state, UI, assets, setup, and
connections to input and models. Its dependencies name published package versions
rather than private workspace packages. A copy therefore does not need files
from another demo, the gallery, or the Katakit checkout to work. Someone can
change the application without first understanding how we host the collection of
examples.

That independence is a constraint on how we share code. Even when several demos
look alike, moving their UI into a sibling example would make a single copied
directory incomplete. The [example maintenance guide](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
explains how to copy and check a demo; each demo's own README covers its setup.

The [Gallery](gallery.md) presents those same demos together. It imports demo
source and supplies gallery-specific connections, but it does not become part
of a copied demo: demos do not import gallery or website code. This one-way
relationship lets the same application work on its own and in a shared host
without making either experience responsible for the other's concerns. The
Gallery page explains how that host composes, publishes, and switches between
demos.

## Why some files are local copies

We keep small shared presentation pieces as ordinary files inside each demo.
Symlinks would depend on the repository layout, while a shared UI package would
turn locally editable presentation into another dependency. Local copies preserve
the freedom to change a demo on its own, at the cost of maintaining intentional
repetition.

For files meant to remain identical, we currently synchronize whole files from
repository-owned sources and check for drift. That check does not make every
similar-looking component shared: feature-specific behavior remains the demo's
own. The [example maintenance guide](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
owns the synchronized files and commands.

## Development and published versions

Today the demo directories serve both as editable projects in our workspace and
as the source of standalone copies. Workspace linking lets us develop against
local Katakit libraries, but someone copying a demo installs the package versions
declared in its manifest. A successful workspace build therefore cannot establish
that the copy works with the versions available from npm. Standalone copy checks
exercise the files and dependencies outside the workspace using freshly packed
local libraries; after a package release, we update example dependencies in a
reviewed follow-up and verify them against npm. The [example maintenance guide](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
owns copy checks; the [release guide](https://github.com/katabase-ai/katakit/blob/main/.github/RELEASING.md)
owns the release and version-update procedure.

The [proposed copy-maintenance workflow](https://github.com/katabase-ai/katakit/issues/21#issuecomment-7322251430)
would separate demos being edited from reviewed public copies. That split and its
promotion tooling do not exist today; the current directories remain the source
people copy.
