# Example demos

We keep feature demos as complete applications that people can copy, run, and
change without the Katakit checkout. The same applications can appear in the
gallery, but that does not make the gallery part of a copied demo. This boundary
shapes how we maintain repeated files and which package versions a visitor can
use. Application starters serve a different purpose; their
[contributor guide](https://github.com/katabase-ai/katakit/blob/main/examples/starters/README.md)
owns their platform-specific rules.

## Why a demo stands alone

Each demo in `examples/demos/<name>/` owns its feature behavior, local UI, assets,
setup instructions, and standalone input and model connections. Its manifest names
registry dependencies, so copying that directory does not require sibling examples
or private workspace packages. People can adapt the feature without first learning
how the gallery is assembled.

The gallery imports demo source and adapts it to shared hosting; demos never
import gallery or private website code. The gallery's own standalone copy includes
the source it composes. This one-way boundary lets a demo work alone and in the
gallery without making the two experiences identical. The [Gallery guide](gallery.md)
explains the hosting boundary; [shared gallery contributor guidance](https://github.com/katabase-ai/katakit/blob/main/gallery/shared/AGENTS.md)
owns the catalogue, adapters, and runtime contracts.

## Why package versions matter

Today, the demos in `examples/demos/` are both the editable workspace projects and
the directories visitors copy. Workspace linking lets us test against local
Katakit libraries, while copied demos install their declared versions from npm.
A workspace build cannot prove that a visitor can run the same code against the
published packages. After a package release, we update example dependencies in
a separate reviewed PR and verify copies against npm. The
[release guide](https://github.com/katabase-ai/katakit/blob/main/.github/RELEASING.md)
owns that procedure; the [example maintenance guide](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
owns copy and verification commands.

The current layout does not separate edits in progress from public downloads.
The [proposed copy-maintenance workflow](https://github.com/katabase-ai/katakit/issues/21#issuecomment-7322251430)
would put editable demos in an internal tree and keep reviewed, independently
copyable versions under `examples/demos/`. A reviewed promotion would update
those public directories after any required package versions are available;
example-only updates would not require a package release.
**Neither the split nor the promotion tool exists today.**

The website also uses a pinned Katakit source revision. Even if the proposed
promotion puts a public example on `main`, the website will show the matching
gallery version only after it adopts that revision. Promotion would not update
the website automatically.

## Why we copy some files

An individual demo cannot depend on a file in a sibling directory: that file would
be missing when someone copies just the demo. Symlinks depend on the original
checkout layout. A shared UI package would add a dependency for small UI pieces
that people should be able to edit inside their copy. We keep those pieces as
ordinary local files instead.

Intentional copies need not drift. Today, three files under `scripts/standalone-ui/`
provide the standalone page, capture controls, and styles. The page and styles
are copied into all six demos; capture controls go to five because Color Clash
starts capture with its Play button. We maintain those 17 whole-file copies with
`demos:ui-sync` and detect drift with the read-only `demos:ui-check`. Similarity
alone does not enroll other demo-owned files in this scheme.

Under the proposed internal/public split, daily file sync would target the
development demos only. Public copies would retain their previously reviewed
files until promotion. An explicit list of canonical sources and destinations
would make that boundary checkable without changing the copyable-file contract.
