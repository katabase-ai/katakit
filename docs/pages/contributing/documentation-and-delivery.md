# Documentation and delivery

## Documentation

Katakit owns authored documentation in `docs/pages/` and API descriptions in public source
declarations and JSDoc. `pnpm docs:export` combines both into a portable Markdown bundle.
The consuming website owns HTML, search, styling, and deployment.

```sh
pnpm -F @katakit/docs dev
```

The local viewer previews authored pages only; it does not include generated API reference.
See the [docs editing instructions](https://github.com/katabase-ai/katakit/blob/main/docs/AGENTS.md)
for editing and verification, and the
[docs export guide](https://github.com/katabase-ai/katakit/blob/main/docs/EXPORT.md)
for commands, package coverage, and the export contract. Keep the root README focused on
understanding and trying Katakit; put detailed behavior in the authored docs and setup
instructions in the relevant package or application README.

## Demos and starters

After installing dependencies, build the local libraries and run the gallery with:

```sh
pnpm build:pkgs
pnpm -F @katakit/gallery dev
```

The [gallery authoring guide](gallery.md) defines catalogue registration, component interfaces,
shared runtime ownership, and explicit host publication. Examples own feature behavior;
gallery-only adapters stay in the gallery; consuming hosts select demos from a pinned source
revision. The [gallery README](https://github.com/katabase-ai/katakit/blob/main/gallery/README.md)
covers local setup, building the host, model connections, and microphone hosting requirements.
The [starter guides](../starters/README.md) help users choose a platform;
[starter contributor guidance](https://github.com/katabase-ai/katakit/blob/main/examples/starters/README.md)
defines copyability and verification.

The [Bingo](https://github.com/katabase-ai/katakit/blob/main/examples/demos/bingo/README.md) and
[Color Clash](https://github.com/katabase-ai/katakit/blob/main/examples/demos/color-clash/README.md)
demos each own their game, UI, and audio host so they can be copied independently. Their local
`AGENTS.md` guides explain standalone setup and code organization.

## Pull request previews

Pull requests build standalone docs and gallery previews. Same-repository PRs upload them
to Cloudflare Workers and receive preview links in PR comments. Fork PRs build without
uploading or commenting. See the
[preview setup and verification](https://github.com/katabase-ai/katakit/blob/main/.github/PREVIEWS.md)
for the required account, token, initial deployments, and review steps.

## Package releases

Use the repository's [release skill](https://github.com/katabase-ai/katakit/blob/main/.agents/skills/release/SKILL.md)
to present proposed changelogs and version bumps, then prepare a release PR after agreement.
Merging version bumps publishes only the selected packages and creates package-specific tags
and GitHub releases. See [release setup and recovery](https://github.com/katabase-ai/katakit/blob/main/.github/RELEASING.md).

Once the versions are live on npm, the separate
[example update skill](https://github.com/katabase-ai/katakit/blob/main/.agents/skills/update-examples/SKILL.md)
updates demos and starters. Use `pnpm demos:copy-check --registry` and
`pnpm templates:copy-check --registry` to verify standalone copies against npm; the default
copy checks use locally packed libraries.
