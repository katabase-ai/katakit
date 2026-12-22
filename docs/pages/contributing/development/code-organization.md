# Code organization

Choose placement by what the code ships and who owns its behavior:

| Location                          | Role and publication intent                                                      | Dependency boundary                                                                                 |
| --------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `pkgs/<name>/`                    | Libraries intended for publication as `@katakit/<name>`, even while unpublished. | Public libraries and registry dependencies at runtime; private build tools may be dev dependencies. |
| `internal/pkgs/<name>/`           | Private workspace build tools with their own dependency manifests.               | May read repository source and docs; expose build commands rather than application APIs.            |
| `internal/<purpose>/`             | Plain assets, with no workspace manifest. `internal/site-ui/` is CSS-only.       | Assets stay in their directory; consumers own markup and behavior.                                  |
| `internal/examples/demos/<name>/` | Editable feature applications in the root workspace.                             | Local library links and local application files; no sibling or gallery imports.                     |
| `internal/examples/shared/`       | Private workspace package owning the linked demo source files.                   | Declares only dependencies the editable demos also provide.                                         |
| `examples/demos/<name>/`          | Private workspace packages holding independently copyable public snapshots.      | Ordinary library versions and local application files; no private workspace package dependencies.   |
| `examples/starters/<name>/`       | Private, independently installed platform starters outside the root workspace.   | Registry dependencies and local application files; no outside files.                                |
| `docs/`                           | Authored guides and a private workspace viewer.                                  | Public APIs and plain internal CSS; the exporter owns the portable bundle.                          |
| `gallery/`                        | Private gallery host and portable gallery modules in the root workspace.         | Composes demo source and internal CSS; standalone copies materialize those inputs.                  |

Root `scripts/` orchestrates repository checks and copying; use a private tool package when a
build tool needs its own dependencies. Do not turn an asset directory into a package merely to
share it. Public library source must not import applications, private tools, or internal assets.
Import other libraries through their public entry points, not relative sibling source paths.

Examples own their code, configuration, permissions, and small local UI. Editable demos
use `workspace:*` for Katakit libraries. Public demos, starters and the gallery install
their declared registry versions; the workspace does not override them with local libraries.
Public demos and starters may not contain symlinks. Editable demos may link regular files
under `internal/examples/shared/`; promotion inlines those files into public snapshots.
Other symlinks remain prohibited. A feature demo or starter must not import sibling
examples or files elsewhere in the repository.

The root `gallery/` host is an explicit composition exception. It imports public demo `src/`
directories and plain internal CSS. The development server and PR preview builds redirect
demo imports to editable demos and resolve Katakit packages from the workspace. Normal
builds use public snapshots. The copy workflow carries public inputs as regular files and
rewrites the copied imports. When adding another gallery source input, update the gallery's
own dependencies, the copy inputs in `scripts/copy-example.mjs`, and the corresponding narrow
allowance in `scripts/check-structure.mjs`, then verify a standalone gallery copy.
See [Example demos](../example-demos.md) for the rationale behind standalone demos,
gallery composition, and development versus published copies.

## Dependency decisions

Agents must not add a new dependency to any package manifest unless the user explicitly
instructs them to add it. This includes `dependencies`, `devDependencies`,
`peerDependencies`, and `optionalDependencies` in public libraries, private tools,
examples, starters, the gallery, and other workspace packages. A request to build a
feature or add a test does not, by itself, authorize a new package. If the work cannot
be done correctly using the package's declared dependencies or platform APIs, stop and
ask which dependency, if any, to add. Do not silently import an undeclared transitive
package instead; a workspace install may hide that missing declaration.

For example, suppose a demo already depends on React and React DOM and needs a test
that its transcript frame renders a heading on the server. The test can use the
declared `react-dom/server` entry point without adding a DOM environment:

**Do** (illustrative, when server rendering covers the behavior under test):

```ts
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const html = renderToStaticMarkup(createElement('aside', { 'aria-label': 'Transcript' }, 'Hello'));
if (!html.includes('Transcript')) throw new Error('Missing transcript label');
```

**Don't** add a DOM test dependency without an explicit request:

```json
{
  "devDependencies": {
    "happy-dom": "^18.0.1"
  }
}
```

Server rendering does not replace a DOM interaction test. If the behavior actually
requires a browser-like DOM and the package has no declared test environment for it,
ask before introducing one. This rule governs _new_ dependencies; it does not prohibit
using dependencies already declared by a package.

## Add or change a library

1. Give it a versioned `@katakit/` name, public publication intent, a real Apache-2.0 `LICENSE`,
   README, and build/typecheck scripts. Ship built JavaScript and declarations through public
   `exports`; use a workspace-only `source` condition for development and strip it in
   `publishConfig.exports`. List distributable files explicitly. Match the existing library
   manifests and package smoke tests; building in the workspace does not prove a tarball works.
2. Declare runtime and development dependencies in the owning manifest. Katakit libraries use
   `workspace:^` peer dependencies for other Katakit libraries, with `workspace:*` development
   dependencies for local builds and tests. pnpm pack rewrites peer ranges to caret versions.
   Runtime dependencies on private tooling, applications, or local `file:`/`link:` paths are
   not publishable. Keep tests controlled and cover observable lifecycle/error behavior rather
   than duplicating implementation details.
3. Add public API descriptions beside declarations and follow
   [documentation package coverage](https://github.com/katabase-ai/katakit/blob/main/docs/EXPORT.md#public-export-coverage).
   Run affected standalone copy checks against freshly packed libraries; inspect what the
   packages contain.

For library-specific instructions, follow the
[library guidance](https://github.com/katabase-ai/katakit/blob/main/pkgs/AGENTS.md)
in your checkout.

## Add or change an internal tool

Put a dependency-owning tool under `internal/pkgs/` with `private: true`. Keep its output
rebuildable and ignored, and preserve documented root commands used by outside consumers.
For CSS sharing and the exporter, see [Internal tools and shared styles](#internal-tools-and-shared-styles).

## Add or change an example

Include its README, real LICENSE, build script, declared dependencies, platform files, and any
required runtime assets. Document exact install/run commands, input/model requirements, and
manual target-platform checks. The Bingo, transcription, and Color Clash demos keep their
READMEs focused on purpose and link to standalone `AGENTS.md` files for those instructions.
A starter has its own `pnpm-workspace.yaml` and is run from its own directory; never add it to
the root workspace. Follow the detailed
[starter checklist](https://github.com/katabase-ai/katakit/blob/main/examples/starters/README.md)
and the [copy workflow](https://github.com/katabase-ai/katakit/blob/main/examples/README.md).
Update the contributor test-package list in `scripts/example-test-packages.mjs` if an example
requires another Katakit package.

Run the relevant [standalone copy check](scripts-and-commands.md) after changing imports, dependencies,
configuration, shared CSS, or runtime assets. A passing workspace build can hide a missing
dependency or file.

## Package imports and TypeScript

Import public APIs through package entry points such as `@katakit/core`, `@katakit/persistence`,
and `@katakit/transcription/browser`. Default imports resolve to built `dist/` entries. Package
configs select the workspace-only `source` export condition for typechecking. Persistence tests
select it too, so editing core does not require an intervening build.

Vite consumers can select workspace source through `resolve.conditions` and, for SSR,
`ssr.resolve.conditions`. Keep that development choice separate from testing built or packed
packages. There is no root TypeScript config or workspace source-path alias; each project owns
its configuration.

`@katakit/transcription/adapters/moonshine` and `@katakit/transcription/adapters/mediapipe`
use built entries even in the workspace because they include inline workers.
After editing either adapter or worker, run `pnpm -F @katakit/transcription build`
before testing a consumer. Applications subscribe to [speech](../../reference/transcription/moonshine.md),
[gesture](../../reference/transcription/gesture-recognizer.md),
[face detection](../../reference/transcription/face-detector.md), or
[pose landmark](../../reference/transcription/pose-landmarker.md) results.

Use the [React observable hooks](../../reference/react/README.md#react-integration-hooks)
for runtime views.
For speech input, `@katakit/transcription/react` provides `useMicrophone` for capture
and `useTranscriber` for recognition. The observable timeline is available from `@katakit/react`.
The [Transcript Turns widget](../../reference/react/transcript-turns.md) is a
Katakit-styled, shadow-root-isolated view of caller-owned plain data; demo components
own their page layout, input sources, and runtime lifecycle instead of duplicating
widget styling or moving domain-specific orchestration into the React package.

## Stateful plugins

Official stateful plugins must use core's built-in event log as the source of application state
and derive that state from its events. Keep recognition utilities independent: they do not need
to instantiate a plugin runtime or event log. Persistent storage remains an application choice.
See [Designing event-sourced applications](../../event-sourcing/designing.md) for the broader design.

## Internal tools and shared styles

`internal/pkgs/` contains private workspace build tools. The documentation producer is
`internal/pkgs/docs-export`; its public command remains `pnpm docs:export` and its portable
output contract remains in the
[docs export guide](https://github.com/katabase-ai/katakit/blob/main/docs/EXPORT.md).

`internal/site-ui/` is plain CSS, with no manifest or JavaScript. The docs viewer and gallery
import it by relative path. `components.css` has control/meter styles without a page reset;
`styles.css` adds the local viewers' theme and reset. Gallery controls own their native markup
and behavior; microphone PCM activity belongs to the transcription input and the extension's
local capture helper. Feature demos and starters continue to own their small local UI copies.

For standalone gallery copies, `examples:copy` materializes the CSS under `styles/` and rewrites
only the copied imports. Straightforward duplication keeps feature examples directly usable;
the composed gallery's copy workflow carries its extra inputs. Symlinks require checkout support
and are not a portable download contract, so they are confined to editable demos and inlined
by promotion. The page, capture, and theme files under `internal/examples/shared/` are linked
into development demos by `pnpm demos:ui-sync`; `pnpm demos:ui-check` detects missing or changed links.
The same directory retains the temporary renderer and CSS copied into four public demos
until their pinned npm version includes the Transcript Turns widget.
Shared TSX resolves React and transcription through its own package manifest. Every editable
demo declares the dependencies its inlined copy will need. Neither editable nor public demos
depend on the shared package by name.
See the [example maintenance guide](https://github.com/katabase-ai/katakit/blob/main/examples/README.md)
for those commands.

## Website source consumers

Protozoa's `pkgs/website` imports the portable gallery from `.katakit/source/gallery/shared`
and follows the exact revision in `katakit-source.json`. Adopt a merged Katakit source SHA to
pick up the new demo paths in gallery metadata, then build and verify the website. Existing
pins keep their old layout. Feature-demo source links use `examples/demos/`; gallery-owned
source links use `gallery/`. `prepareKatakitRuntime.mjs` still builds libraries under `pkgs/`,
and `prepareDocs.mjs` still invokes `pnpm docs:export`.
