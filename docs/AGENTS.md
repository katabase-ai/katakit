# Documentation

This directory owns Katakit's authored documentation and its local Vite viewer.
`pages/` contains Quickstart, Tutorial, Concepts, Event Sourcing, Starters, Contributing, and package-named Reference pages;
`src/` renders them; `scripts/` generates navigation and checks links.
`../internal/pkgs/docs-export/` combines these pages with generated API reference for
website consumers. See [EXPORT.md](EXPORT.md) for that boundary and bundle contract.

## Editing

- Write introductions and task instructions in `pages/getting-started/`, guided
  tutorial walkthroughs in `pages/tutorial/`, shared domain explanations in
  `pages/concepts/`, event-sourcing design, implementation
  standards, and migration in `pages/event-sourcing/`, platform walkthroughs in
  `pages/starters/`, and reusable API behavior, lifecycle, configuration, and examples in
  `pages/reference/`. The copied `examples/starters/*/README.md` files own the exact
  install and run commands; docs pages explain how and why to adapt them.
- The Contributing section in `pages/contributing/` links to co-located repository guidance
  and contains the gallery authoring guide; keep detailed area-specific instructions
  alongside their code rather than duplicating them in the index.
- Describe public symbols beside their source declarations with JSDoc. The
  exporter generates signatures, types, and symbol pages from those declarations;
  edit the source rather than the generated Markdown.
- Keep package README files focused on package setup and entry points; link to
  authored pages for extended explanations instead of maintaining duplicate prose.
- Each page needs a level-one title. Directories define page URLs; a section's
  `README.md` is its landing page. Link to other authored pages with relative
  Markdown paths and heading anchors. Images belong in `public/`.
- Application starter guides follow the [authoring skill and templates](../.agents/skills/application-starter/SKILL.md):
  opening summary, how it works, optional status/limitations, then
  Get started, Platform considerations, Make it yours, and Additional resources.
  Screenshots are optional and should add useful information beyond the prose.
  The copied README owns exact commands and detailed verification/capture records.
- After adding, moving, or retitling a page, run
  `pnpm --filter @katakit/docs exec node scripts/generate-nav.mjs` from the repository
  root and commit `src/nav.json`. Root section order is defined in that script;
  Tutorial follows its explicit learning order; other children are ordered by filename,
  with pages before subsections. Concepts follows Tutorial, then Event Sourcing; Contributing sits
  between Application starters and Reference.
  Application starters explicitly orders React, Chrome extension, Electron, and Obsidian directly under
  the section without changing their URLs. The WIP MCP App page is omitted from navigation.
  Reference lists package pages directly under their full `@katakit/*` names, retaining
  existing plugin URLs.
  Keep API contracts in Reference; Tutorial teaches through the message-list example.
  Concepts explains shared vocabulary by subject; both recognition and ingestion references
  link there. Recognizer configuration/capability tables belong in the transcription reference.
  Event Sourcing owns application design, implementation standards, and migration.

## Verification

Run commands from the repository root after installing workspace dependencies.

1. Run `pnpm -F @katakit/docs check` for navigation freshness, authored links, and
   guide tests, and `pnpm -F @katakit/docs-export test:ci` for export tests.
2. Run `pnpm -F @katakit/docs dev` to review authored pages in the local viewer. It does not
   preview generated API reference or the website's presentation.
3. Run `pnpm docs:export` to validate the combined guide/API bundle, public-symbol
   coverage, and exported links/anchors. Review `dist/docs/manifest.json` and
   Markdown under `dist/docs/content/`; use the consuming website to review the
   complete rendered documentation.

Commit authored pages, source JSDoc, and generated `src/nav.json`. Exported bundles
(`../dist/docs/`) and the viewer build (`dist/`) are ignored build output.
For a new public package, follow the coverage procedure in [EXPORT.md](EXPORT.md#package-coverage).
