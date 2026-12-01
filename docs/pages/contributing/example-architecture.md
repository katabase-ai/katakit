# Architecture of examples

We should make demos useful both as projects people can copy and as applications the
gallery can display. A demo must carry the files needed to run by itself, while the
gallery can supply navigation and shared services without becoming a dependency of
that demo. Keeping those uses separate also makes it possible to review what visitors
download independently of work in progress.

## One demo, two ways to use it

Each feature demo in `examples/demos/<name>/` is a complete application. Someone can
copy that directory, install its registry dependencies, and run it without cloning
Katakit. The demo owns its feature behavior, local UI, assets, setup instructions,
and standalone input and model connections. Starters in `examples/starters/` are
similarly independent, but start a platform application rather than demonstrate a
feature in the gallery.

The gallery is another **host** for the feature demos, not part of a copied demo.
It imports demo source and supplies browsing, shared microphone ownership, model
connections, and adapters where a demo needs different hosting behavior. The
dependency goes only one way: a demo cannot import gallery or private website code.
When someone copies the gallery itself, its copy workflow includes the demo sources
and styles it needs as ordinary local files. See [gallery authoring](gallery.md) for
the component interface, catalogue, and resource-lifecycle rules.

## Development and published versions

Today, the demos in `examples/demos/` are both the editable workspace projects and
the directories visitors copy. Workspace linking lets maintainers test against
local Katakit libraries, while copied demos install versions from the package
registry. A local build therefore does not prove that the versions available to a
visitor support the same demo. After publishing packages, maintainers update example
dependencies in a separate reviewed PR and verify copies against npm; see the
[release guide](https://github.com/katabase-ai/katakit/blob/main/.github/RELEASING.md)
for the current process.

This arrangement does not keep development changes separate from public downloads.
The [proposed copy-maintenance workflow](https://github.com/katabase-ai/katakit/issues/21#issuecomment-7322251430)
would put editable demos in an internal tree and retain reviewed, independently
copyable versions under `examples/demos/`. It would update public directories only
through a deliberate promotion after any required package versions are published.
**That split and promotion tool have not been implemented.**

The website uses a pinned Katakit source revision. Even after a public example is
promoted on `main`, the website will show the matching gallery version only after
it adopts that revision; promoting a demo would not update the website automatically.

## Why some files appear in several demos

An individual demo cannot depend on a file in a sibling directory: that file would
be missing when someone copies just the demo. Symlinks also require the original
checkout layout, and a shared UI package would make small, locally editable demo UI
depend on another package. Ordinary local files preserve the copy-and-modify contract.

Some repetition is intentional but need not be edited by hand. Today, three files
under `scripts/standalone-ui/` provide the standalone page, capture controls, and
styles. The page and styles are copied into all six demos; the capture controls are
copied into five, since Color Clash starts capture with its Play button. The
`demos:ui-sync` command updates these 17 whole-file copies, and `demos:ui-check`
detects missing or changed copies without writing to them. Other demo-specific
files remain locally owned; resemblance alone does not make them synchronized.

The proposed workflow would make the source and destinations for such copies
explicit, and sync development demos only. It would not silently replace a
previously reviewed public example with the latest development files. The
[example maintenance guide](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
has the current copy, sync, and verification commands.
