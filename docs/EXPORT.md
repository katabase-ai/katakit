# Export documentation

Katakit owns authored pages in `docs/pages/` and public API declarations/JSDoc in
`pkgs/*/src/`. The exporter publishes authored pages as portable Markdown and a
manifest of public exports. It validates public symbols with TypeDoc but does not
publish generated API pages.
The [Katabase website](https://github.com/katabase-ai/protozoa-app/tree/main/pkgs/website)
consumes that bundle and owns its routes, HTML, search, styling, and deployment.
See [the contributor instructions](AGENTS.md) for editing and validation.

## Commands and outputs

Run these commands from the repository root after installing workspace dependencies.

| Command                       | Output            | Contents                                                    |
| ----------------------------- | ----------------- | ----------------------------------------------------------- |
| `pnpm -F @katakit/docs dev`   | Local Vite viewer | Authored pages only                                         |
| `pnpm -F @katakit/docs build` | `docs/dist/`      | Static build of that same viewer                            |
| `pnpm docs:export`            | `dist/docs/`      | Portable authored pages, assets, and public-export manifest |
| `pnpm -F @katakit/docs check` | Validation only   | Navigation freshness, authored links, and guide tests       |

Run `pnpm -F @katakit/docs-export test:ci` for the exporter tests. The root
`pnpm check` includes both sets of documentation tests.

To choose another export directory, run
`pnpm docs:export --output /absolute/path`. Export replaces the destination directory;
use a directory reserved for generated output. It does not render HTML. The local
viewer reads `docs/pages/` directly; neither it nor the export contains generated
API pages.
When hosting the viewer build, serve `docs/dist/index.html` for unknown paths to
support direct page URLs. This SPA fallback belongs to the viewer; the website
consumer separately generates HTML for individual documentation pages.

### Viewer presentation

The local and CI viewer approximates the website's documentation layout: a sticky
document index, a page-contents sidebar on wide screens, and inline page contents
on smaller screens. Code wraps at narrow widths. Its page-contents links come from
the rendered heading IDs, including duplicate headings and inline Markdown.

`src/style.css` owns the viewer layout and `src/theme.css` adapts the website's
colors and typography. The reference is ProtoZoa revision
`20d2f27e72f813967bc7ee1b7b208fd1929e987d`; the self-hosted fonts and their licenses
live in `public/fonts/`. These are independently maintained styles, not synchronized
imports. The viewer still uses React Markdown rather than Fumadocs; its Shiki syntax
highlighting uses Fumadocs' GitHub light/dark themes. It has no website search and
includes only authored pages. The same viewer build powers CI docs previews. **View Markdown**
opens the current viewer's source asset; **Source on GitHub** browses `main`.

## Public-export coverage

Export validation covers `@katakit/core`,
`@katakit/persistence`, `@katakit/transcript-ingestion`, `@katakit/transcription`,
and `@katakit/react`. The package list is explicit in
[`exportDocs.mjs`](../internal/pkgs/docs-export/exportDocs.mjs), not discovered from every
workspace package. Private build tools, site UI, demos, and starters are outside
public-export coverage; authored pages can still explain them.

For a new public package, add it to that list and to
[`tsconfig.reference.json`](../internal/pkgs/docs-export/tsconfig.reference.json). Define its
public entry points through the package manifest's `exports` and `source`
conditions, then run `pnpm docs:export` and inspect the manifest's `packages` inventory.
Each selected package's public code subpaths are checked automatically, including
transcription's `./browser`, `./react`, and adapter entry points.
The exporter maps the bundled Moonshine and MediaPipe entries to their TypeScript sources in
`compiledEntries`. JSON metadata exports are recorded separately in `nonCodeExports`.

`internal/pkgs/docs-export` validates public exports with TypeDoc 0.28.20 and supported
TypeScript 6.0.3. Application checking remains on TypeScript 7. Export checks actual
public package entry points against converted symbols, validates JSDoc links and
authored guide links, and fails conversion errors. React devtools are covered by the
`@katakit/react` entry point. Source JSDoc and authored Reference pages own the
public contract; an exported type or constant does not automatically get a page.

## Bundle contract

The portable output has `manifest.json` format version 1 and a `content/` tree of Markdown and
documentation assets. All manifest paths are relative to the bundle directory. Pages contain
`slug`, `kind: "guide"`, `title`, `file`, heading IDs, and an authored `sourcePath`.
They include all authored pages, including handwritten Reference pages.
Optional `documentationMaturity` and `featureMaturity` front matter stays in the exported Markdown;
the local viewer displays both ratings where present, while website consumers must
integrate their own badge rendering. The manifest does not maintain a separate feature inventory.
`navigation` contains authored pages, with Event Sourcing after Tutorial,
Developer widgets immediately before Application starters, then Sample data,
Contributing and the package-named Reference section. Sample data opens with an
overview; its child pages are Using sample data, Recordings, Video links, and
Research collections, in that order. The three indexes link to individual
Markdown pages under same-named directories. These details appear in `pages`
and are reached from the tables without adding sidebar entries. Consumers
should create routes from `pages`. Links point to external sources or published files;
the export does not bundle recordings. Only authored
pages appear in `pages` and navigation.
Navigation placement does not change page slugs or relative content links.
`packages` records each public
entry point and its exported symbol names, without generating pages for those names.
`assets` lists exported documentation files. `nonCodeExports` records package metadata
exports that do not expose TypeScript declarations. The
transcript-ingestion package is documented separately from the speech transcription utilities.

The manifest records the actual Git revision, dirty state, exact extraction tool versions, and
extraction/total export timings in milliseconds. Consumers must verify provenance before
publishing; development output from a dirty checkout is visibly different from a pinned CI input.

Markdown links are relative to other exported Markdown files; GitHub source links pin the source
revision. Consumers choose their URL prefix, presentation, HTML compiler, search, and deployment.
No Fumadocs component, private website primitive, source checkout, or credential belongs in this
bundle. Exporting one revision does not establish historical-release publication.

## Widget previews

React widget pages use Markdown images from `docs/public/widgets/`. The exporter
copies these to `content/assets/widgets/`, lists them in `manifest.assets`, and
rewrites image links relative to each page, just like other documentation assets.

The local viewer enhances those images with fixture-driven React previews from
`docs/src/widget-previews.tsx`. That code is part of the viewer build, not the
portable Markdown bundle. Website consumers render the screenshot by default;
interactive embeds require an explicit consumer integration. No custom Markdown
syntax or executable asset is required to display the references.
