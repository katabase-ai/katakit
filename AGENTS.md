# Working in Katakit

Read [CONTRIBUTING.md](CONTRIBUTING.md) for the contributor entry point and
[DEVELOPMENT.md](DEVELOPMENT.md) for links to public imports and engineering checks, then
the `AGENTS.md` files in the directories you change. These rules apply to maintainers,
contributors, and agents. Keep changes within the requested scope; existing deviations
are migration work, not patterns to repeat.

The [package layout](docs/pages/contributing/development/code-organization.md) and
[example copy workflow](examples/README.md) describe the current structure. Use Node.js 24+
and pnpm 11.9.0. Check `git status` and current main before changing a branch; preserve
unrelated work.

## Ownership and architecture

- Keep the core framework-independent and small. Publish a package only for a genuinely
  reusable capability. Example-specific plugins, prompts, UI, and orchestration stay local.
- Official stateful plugins and example plugins derive replayable application content
  from core's built-in `EventLogPlugin`. Methods record events; projections derive content. Do not
  keep a second writable subject or mutable object as the authority for that content.
  Use the [event-sourced application skill](.agents/skills/event-sourced-application/SKILL.md)
  for new application design or migration from non-event-sourced state, and the
  [design guide](docs/pages/event-sourcing/designing.md) for shared architectural principles.
- Define domain events as TypeScript `KatakitEvent<Payload>` types by default; do not
  require runtime schemas for in-memory events. Validate external commands, model
  responses, or serialized history at the boundaries that accept them. Keep the
  information needed to interpret an accepted event later, without copying every input
  field. Emit events for new information or decisions, not views calculable from existing
  events. See the [event-modeling examples](docs/pages/event-sourcing/designing.md#choose-facts-that-preserve-meaning).
- Resource handles, cancellation, retry status, provisional input, and display timing may
  be transient. Explain their owner and lifetime. Replay must not call a model, generate
  replacement IDs, restart timers, or reacquire resources.
- Recognition and model adapters expose general callbacks outside the plugin runtime.
  The application owns event schemas, input sources, credentials, admission, and storage.
- Keep publishable libraries in `pkgs/`. Private build tools belong under
  `internal/pkgs/` and CSS-only assets under `internal/site-ui/`. Copyable demos and
  starters in `examples/` must not depend on internal tools. Edit the gallery in
  `internal/gallery/`. Only [gallery promotion](.agents/skills/promote-gallery/SKILL.md)
  writes `gallery/`, including its frozen demo sources and styles.

## Maintenance

- Agents must not introduce a dependency in any package manifest (including development,
  peer, and optional dependencies) unless the user explicitly instructs them to add it.
  A feature or test request alone is not permission. Use already declared dependencies
  or platform APIs where suitable; if the work requires a new dependency, ask first.
  Do not import undeclared transitive dependencies as a workaround. See
  [dependency decisions](docs/pages/contributing/development/code-organization.md#dependency-decisions).
- Agents must not edit an authored documentation page marked
  `documentationMaturity.level: carefully edited` unless the user explicitly approves
  editing that page. A general request to update docs, including as part of a feature
  change, is not permission; ask first and leave the page unchanged until approved.
  See [documentation maturity](docs/pages/contributing/how-we-track-maturity-levels.md#documentation-maturity).
- Import public APIs through declared package entry points. Do not introduce source-path
  aliases or imports into another public package's implementation.
- Put public API descriptions in source JSDoc; guides belong in `docs/pages/`. Update
  package exports, docs coverage, examples, and affected links together when APIs change.
- For React views, `@katakit/react` provides `useObservableLatest`
  for a current value that emits synchronously on every subscription and `useObservable`
  for deliveries since subscription. Keep
  microphone ownership separate from view subscriptions.
- Put plugin-owned setup in `methods[START]` and return its cleanup. The runtime owner
  drains host inputs and calls `running.stop()` once; do not require callers to shut down
  individual plugins. Register dependencies first so reverse-order cleanup leaves them
  available to consumers. See [ownership and shutdown](docs/pages/reference/core.md#ownership-and-shutdown).
- Run the focused behavior checks for changed code and the affected contributor checks.
  Verify copyability and published-package behavior outside the workspace where relevant.
  Report commands, outcomes, skipped checks, and limits of mocked or build-only evidence.
- Attach screenshots made only for PR review to the PR description, not to the branch.
  Version images only when the repository itself uses them (for example, in a README
  or published guide). See [visual review evidence](docs/pages/contributing/how-we-review-prs.md#visual-review-evidence).
- Fix substantive review findings before repeating the affected pattern. Defer cosmetic
  cleanup explicitly rather than folding speculative extractions into unrelated changes.

For layout/dependency changes, inspect workspace globs, test discovery, package exports,
copy preparation, docs coverage, and pinned website consumers. Run `pnpm check` and
relevant standalone copy checks; report automated versus manual evidence separately.

[Docs guidance](docs/AGENTS.md), [library guidance](pkgs/AGENTS.md),
[internal guidance](internal/AGENTS.md), and [example guidance](examples/AGENTS.md)
narrow these rules.
