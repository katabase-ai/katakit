# Overview

Katakit contains reusable libraries, applications people can copy and run, and
shared systems that build, document, and present them. Changes often begin in one
area but affect another: for example, a demo runs on its own and can also appear
in the gallery.

This page maps the repository's main areas and points to the guidance for each.
For checkout setup, checks, and pull requests, start with the
[contributor guide](https://github.com/katabase-ai/katakit/blob/main/CONTRIBUTING.md).

## Published packages

`pkgs/` contains reusable `@katakit/*` libraries intended for publication. The
[development reference](https://github.com/katabase-ai/katakit/blob/main/DEVELOPMENT.md)
covers package placement, public imports, and checks; follow the package's own README
and contributor instructions for a specific library.

Changes to published packages tend to carry the highest stakes: their public APIs
and behavior affect applications beyond this repository, so they call for especially
careful design and review.

## Shared infrastructure

These repository-wide areas support building, documenting, and presenting Katakit.

**Internal tooling and assets (`internal/`, `scripts/`).** These directories contain
repository-only build tools, CSS, and maintenance commands. The
[development reference](https://github.com/katabase-ai/katakit/blob/main/DEVELOPMENT.md)
explains where they belong and how they differ from public packages.

**Documentation (`docs/`).** This directory contains authored guides and generated
API reference. The
[docs editing instructions](https://github.com/katabase-ai/katakit/blob/main/docs/AGENTS.md)
cover page placement, navigation, and checks; the
[style guide](style-guide.md) covers voice and structure.

**Gallery (`gallery/`).** The gallery composes demo source and supplies shared services.
[Authoring and hosting gallery demos](gallery.md) covers its catalogue, adapters,
input ownership, and verification.

## Examples

Examples are applications people can copy and run on their own, either to explore
a feature or to start building for a platform. Many contributions begin by adding
or changing one of them.

**Feature demos (`examples/demos/`).** These independently runnable applications
can also appear in the gallery.
[Feature demo architecture](example-architecture.md) explains why they remain
copyable, how shared files are maintained, and how development relates to published
versions. The [example copy workflow](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
has the commands for copying and checking them.

**Application starters (`examples/starters/`).** These independent applications
target specific platforms. The
[starter contributor guide](https://github.com/katabase-ai/katakit/blob/main/examples/starters/README.md)
covers copyability, setup, and platform verification.

For publishing packages and updating examples afterward, use the
[release guide](https://github.com/katabase-ai/katakit/blob/main/.github/RELEASING.md).
For deployed docs and gallery previews, use the
[preview guide](https://github.com/katabase-ai/katakit/blob/main/.github/PREVIEWS.md).

Repository links open the guidance on `main`. When working on another revision,
follow the instructions in that checkout, including the `AGENTS.md` files in the
directories you change. Individual example READMEs contain their exact install and run commands.
