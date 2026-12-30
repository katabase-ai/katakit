# Documentation

This directory owns Katakit's authored documentation and its local Vite viewer.
`pages/` contains Quickstart, Tutorial, Event Sourcing, Developer widgets,
Starters, Contributing, and package-named Reference pages;
`src/` renders them; `scripts/` generates navigation and checks links.
`../internal/pkgs/docs-export/` exports these pages and checks public API coverage for
website consumers. See [EXPORT.md](EXPORT.md) for that boundary and bundle contract.

## Editing

- Document Katakit's public API as implemented on `main`. Teach how to use it directly;
  leave release history and publishing status out of API references, tutorials, and READMEs.
- Write introductions and task instructions in `pages/getting-started/`, guided
  conceptual walkthroughs in `pages/concepts/`, event-sourcing design, implementation
  standards, and migration in `pages/event-sourcing/`, the reusable-UI concept in
  `pages/developer-widgets.md`, platform walkthroughs in `pages/starters/`,
  and reusable API behavior, lifecycle, configuration, and examples in
  `pages/reference/`. For new React widget pages, start from
  `templates/react-widget-reference.md`, which is not published. The copied
  `examples/starters/*/README.md` files own the exact install and run commands;
  docs pages explain how and why to adapt them.
- The Contributing section in `pages/contributing/` contains a getting-started path,
  contributor practices, and the `development/` subsection for repository-wide code
  organization, scripts, agent skills, and documentation style. The Example demos and Gallery pages
  explain their architecture; keep detailed area-specific instructions alongside
  their code rather than duplicating them in the index.
- Describe public symbols beside their source declarations with JSDoc. The exporter
  validates public symbols but does not publish generated API pages; explain contracts
  readers need in authored Reference pages, without a separate page for every type.
- Use `featureMaturity` only on a canonical page for the rated feature, including a
  package overview, a specific API symbol, a starter collection, or an individual starter.
  Rate it independently of the page's documentation maturity. A child API page or starter
  guide does not inherit its parent's rating; add an explicit rating only when assigned.
  Tutorials do not inherit feature ratings; link to the canonical page instead.
  See [How we track maturity levels](pages/contributing/how-we-track-maturity-levels.md).
- `reference/core.md` owns the example, built-in event log, and ownership guidance,
  as well as the canonical Core rating. Its API pages live in `reference/core/` beneath
  it in navigation. Preserve old overview fragments with empty `<a id="fragment"></a>`
  aliases beside the corresponding API links when moving a heading; the local viewer
  renders only that exact empty-anchor form. Link directly to API pages for their
  contracts.
  API pages may have their own explicitly assigned feature rating, not an inherited Core rating.
- Keep package README files focused on package setup and entry points; link to
  authored pages for extended explanations instead of maintaining duplicate prose.
- Each page needs a level-one title. Directories define page URLs; a section's
  `README.md` is its landing page. Link to other authored pages with relative
  Markdown paths and heading anchors. Repository links to GitHub `main` are for
  browsing; when making a change, use the corresponding files in your checkout.
  Images belong in `public/`.
- The transcription and transcript-ingestion reference overviews retain their
  existing `.md` URLs. Same-named directories hold their child pages; navigation
  groups those children beneath the overview without publishing a second landing page.
- Application starter guides follow the [authoring skill and templates](../.agents/skills/application-starter/SKILL.md):
  opening summary, how it works, optional status/limitations, then
  Get started, Platform considerations, Make it yours, and Additional resources.
  Screenshots are optional and should add useful information beyond the prose.
  The copied README owns exact commands and detailed verification/capture records.
- After adding, moving, or retitling a page, run
  `pnpm --filter @katakit/docs exec node scripts/generate-nav.mjs` from the repository
  root and commit `src/nav.json`. Root section order is defined in that script;
  Tutorial follows its explicit learning order; other children are ordered by filename,
  with pages before subsections, except for the explicit Contributing order. Event Sourcing
  follows Tutorial; Developer widgets sits immediately before Application starters;
  Sample data follows Application starters, with Using sample data first, then
  Recordings, Video links, and Research collections. Contributing follows Sample data, with
  How to get started immediately after the section overview, then contributor practices,
  Development (including Style guide), Example demos, and Gallery.
  Application starters explicitly orders React, Chrome extension, Electron, and Obsidian directly under
  the section without changing their URLs. The WIP MCP App page is omitted from navigation.
  Reference lists package pages directly under their full `@katakit/*` names, retaining
  existing plugin URLs. Under `@katakit/core`, list `makeKatakit`, plugin definitions,
  effects, then reactive helpers. Under `@katakit/react`, list `useKatakit`, `useKatakitInit`,
  `useObservable`, and `useObservableLatest` first, followed by KatakitDevTools and
  the remaining components alphabetically by public name. Each hook has its own
  reference page; the React landing page explains how to choose hooks and who owns
  the runtime and view subscriptions. Detailed lifecycle behavior belongs on each hook's page.
  Transcription and transcript ingestion order their child
  pages by the reader's learning path rather than alphabetically.
  Keep API contracts in Reference; Tutorial teaches through the message-list example.
  Event Sourcing owns application design, implementation standards, and migration.

### Reference page titles

For nested authored pages under `pages/reference/`, usually title the page with
the exported method, hook, type, or object it primarily documents. Keep package
overviews titled for their packages. Related APIs may share a page when splitting
them would make lookup harder; use the primary API name for that page. This does
not require a separate page for every export.

## Verification

Run commands from the repository root after installing workspace dependencies.

1. Run `pnpm -F @katakit/docs check` for navigation freshness, authored links, and
   guide tests, and `pnpm -F @katakit/docs-export test:ci` for export tests.
2. Run `pnpm -F @katakit/docs dev` to review authored pages in the local viewer. It does not
   preview the website's presentation.
3. Run `pnpm docs:export` to validate authored pages, public-symbol
   coverage, and exported links/anchors. Review `dist/docs/manifest.json` and
   Markdown under `dist/docs/content/`; use the consuming website to review the
   complete rendered documentation.

Commit authored pages, source JSDoc, and generated `src/nav.json`. Exported bundles
(`../dist/docs/`) and the viewer build (`dist/`) are ignored build output.
For a new public package, follow the coverage procedure in [EXPORT.md](EXPORT.md#public-export-coverage).
