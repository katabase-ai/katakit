# Examples

[Demos](demos/) are public copies of complete features; editable demos live in
[`internal/examples/demos/`](../internal/examples/demos/). [Starters](starters/README.md)
provide a small application for a particular platform. Each example owns its setup instructions.
Demos participate in the root workspace; starters are independent pnpm projects.
The [gallery](../gallery/README.md) is a separate host that composes the demos.
All feature demos follow the [copyable example standards](demos/AGENTS.md);
each demo's own guide covers its setup and manual checks.
For the rationale behind independent demos, gallery composition, versioned releases,
and deliberately repeated files, see [Example demos](../docs/pages/contributing/example-demos.md).

**Edit `internal/examples/demos/<name>/` for normal demo development, not
`examples/demos/<name>/`.** The latter is the public copy that people download.
All changes to a public demo, including hotfixes, go through promotion.

Download just the demo you want and install its dependencies from npm. For example:

```sh
npx degit katabase-ai/katakit/examples/demos/transcription my-transcriber
cd my-transcriber
pnpm install
pnpm dev
```

If you are working from a Katakit checkout, the repository copy tool can also copy local changes or assemble the gallery:

```sh
pnpm examples:copy demos/transcription /tmp/my-transcriber
# Or: pnpm examples:copy starters/react-web /tmp/my-app
# Or: pnpm examples:copy gallery /tmp/my-gallery
cd /tmp/my-transcriber
pnpm install
pnpm build
pnpm dev
```

The command refuses existing destinations and copies regular files, excluding local credentials,
installed dependencies, and generated output. The gallery copy includes the demo source and
shared CSS it composes. Keep all files in the resulting directory when moving it again.
Follow each README for run commands, model downloads, microphone permissions, and
hosting headers. The Bingo, transcription, and Color Clash READMEs link to their
standalone `AGENTS.md` files for these details.

Run `pnpm examples:copy-check` from an installed checkout to build and pack the current libraries,
then install, build, and test all examples and the gallery against those packages in temporary directories.
Real microphone/model and platform behavior still need the manual checks described in each example's guide.

The standalone page, theme and transcription model picker are shared by seven editable demos; the microphone
presentation by the five that use generic capture controls. Word Rush owns its round action
and a local passive indicator that works with its pinned npm packages. Edit `internal/examples/shared/` and run
`pnpm demos:ui-sync` to make relative file links in the editable demos;
`pnpm demos:ui-check` checks the links and runs within `pnpm check`. The
editable Bingo and Notes demos also link one plain-data transcript column and its
CSS from `internal/examples/shared/`. Notes keeps its observable subscriptions in
its local adapter rather than sharing them with the column. The public
Bingo, Notes, List Extraction, and Transcription snapshots still use a local transcript
renderer until their pinned npm version includes the widget. The same sync command
maintains those four renderer copies from `internal/examples/shared/TranscriptTurns.tsx`
and `transcript-turns.css`; it does not promote the editable demos. Promotion inlines
shared files as ordinary files, so copies need neither these scripts nor the gallery.

To review the difference for a public demo, run `pnpm demos:promote <name>`. Once
development changes are committed, `pnpm demos:promote <name> --write` copies that
demo to `examples/demos/`; review and commit the resulting public diff separately.
Editable demos declare Katakit dependencies as `workspace:*`. Promotion looks up each
package's `latest` version on npm and pins that exact version in the public manifest.
Public demos install from npm even in this checkout. After a release, use `--all`
instead of a demo name and verify the resulting copies with `pnpm demos:copy-check --registry`.

## Maintaining conversation bingo

The Bingo demo's short README links to its `AGENTS.md`, which owns standalone setup,
organization, and manual checks. Repository-only maintenance belongs here.

From an installed checkout, build the libraries with `pnpm build:pkgs`, then run
`pnpm -F @katakit/demo-bingo dev`. Prepare an independent copy with
`pnpm examples:copy demos/bingo <destination>` and follow its `AGENTS.md`.

Browser tests live in `internal/examples/demos/bingo/tests/`. The demo owns its Bingo behavior
and presentation; there is no extension copy to synchronize.

Verify browser-demo changes with `pnpm demos:copy-check bingo` and changes to
gallery consumption with `pnpm gallery:copy-check`.

## Maintaining local transcription

The transcription demo's short README links to its `AGENTS.md`, which owns standalone
setup, organization, and manual checks.

From an installed checkout, build the libraries with `pnpm build:pkgs`, then run
`pnpm -F @katakit/demo-transcription dev`. Prepare an independent copy with
`pnpm examples:copy demos/transcription <destination>` and follow its `AGENTS.md`.

Verify demo changes with `pnpm demos:copy-check transcription` and changes to
gallery consumption with `pnpm gallery:copy-check`. Gallery adapters and introductions
belong in `gallery/shared/`; keep those concerns out of the copied demo.

## Maintaining side-by-side transcription

[Side-by-side transcription](../internal/examples/demos/side-by-side-transcription/README.md)
has its own standalone package. After `pnpm build:pkgs`, run
`pnpm -F @katakit/demo-side-by-side-transcription dev`. Check an independent copy
with `pnpm demos:copy-check side-by-side-transcription`. The development gallery
and PR previews use this editable demo while it awaits public promotion.

## Maintaining Color clash

The [Color Clash README](demos/color-clash/README.md) links to its local
`AGENTS.md` for standalone setup, organization, and manual checks. From an
installed checkout, build the libraries with `pnpm build:pkgs`, then run
`pnpm -F @katakit/demo-color-clash dev`. Prepare an independent copy with
`pnpm examples:copy demos/color-clash <destination>`.

Verify demo changes with `pnpm demos:copy-check color-clash` and gallery
consumption with `pnpm gallery:copy-check`. Keep gallery capture in its adapter;
the copy owns its own input and shutdown.
