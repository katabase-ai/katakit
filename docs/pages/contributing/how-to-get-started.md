---
documentationMaturity:
  level: reviewed
---

# How to get started

You can improve a guide, fix a bug, or build a demo or plugin. If you haven't chosen
a task yet, browse the [open issues](https://github.com/katabase-ai/katakit/issues)
and comment on one that interests you. A focused typo, documentation change, or bug
fix can go straight to a pull request (PR); discuss larger changes in an issue first.

## Set up locally

You'll need Git, Node.js 24+, and pnpm 11.9.0. Clone the repository and create a branch:

```sh
git clone https://github.com/katabase-ai/katakit.git
cd katakit
git switch -c your-change
pnpm install --frozen-lockfile
```

If you're contributing from a fork, use your fork's clone URL instead. If you can't
create a branch or fork, email [katakit@katabase.com](mailto:katakit@katabase.com)
so we can help you get started.

To explore the demos, build the local libraries and start the gallery from the repository root:

```sh
pnpm build:pkgs
pnpm -F @katakit/gallery dev
```

Open the local URL printed in your terminal. The
[gallery README](https://github.com/katabase-ai/katakit/blob/main/gallery/README.md)
covers microphone setup and the demos' other requirements. To work on an independent
application starter, follow its own README; starters install and run from their own directories.

## Make your change

Keep your first pull request focused on one problem. These are good places to look:

| You want to change…                                | Start here                                                                                                                                                                                                   |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A guide or explanation                             | [`docs/pages/`](https://github.com/katabase-ai/katakit/tree/main/docs/pages) and the [docs editing instructions](https://github.com/katabase-ai/katakit/blob/main/docs/AGENTS.md)                            |
| A demo or its UI                                   | [`internal/examples/demos/`](https://github.com/katabase-ai/katakit/tree/main/internal/examples/demos) and that demo's README; promote reviewed changes to the public copy in `examples/demos/`              |
| The gallery integration layer or shared gallery UI | [`gallery/`](https://github.com/katabase-ai/katakit/tree/main/gallery) and its README                                                                                                                        |
| An application starter                             | [`examples/starters/`](https://github.com/katabase-ai/katakit/tree/main/examples/starters) and the [starter contributor guide](https://github.com/katabase-ai/katakit/blob/main/examples/starters/README.md) |
| A reusable package or plugin                       | [`pkgs/`](https://github.com/katabase-ai/katakit/tree/main/pkgs) and the [library contributor guidance](https://github.com/katabase-ai/katakit/blob/main/pkgs/AGENTS.md)                                     |

These GitHub links open `main`. When working on another revision, use the corresponding
files in your checkout. Read the `AGENTS.md` instructions in the area you change; they
contain engineering conventions for everyone working in that area. The
[Code organization](development/code-organization.md)
has details on package layout, imports, and example packaging when you need them.
For how we design features and document decisions, see the [Contributing overview](README.md).

Update relevant docs or examples when behavior changes. Add or update tests that demonstrate
a bug fix or new behavior, and try visible UI changes in the affected application.

## Check your work

Run the checks appropriate to your change from the repository root. For example:

```sh
# Format changed Markdown or source files; replace these paths with yours.
pnpm exec oxfmt path/to/changed-file.md

# Check types across the workspace after a code change.
pnpm tsc

# Run a package's tests, if it defines a test:ci script.
pnpm --filter @katakit/core test:ci
```

For docs changes, follow the [documentation checks](https://github.com/katabase-ai/katakit/blob/main/docs/AGENTS.md#verification).
For demo or starter changes, use the [example verification instructions](https://github.com/katabase-ai/katakit/blob/main/examples/AGENTS.md)
to check that your example still works outside the workspace.
For package releases, follow the [release setup and verification](https://github.com/katabase-ai/katakit/blob/main/.github/RELEASING.md).

`pnpm check` runs the full repository checks. See the
[Scripts and Commands](development/scripts-and-commands.md)
for individual commands. If you can't run a relevant check, record what you tried for
your pull request.

## Submit a pull request

Commit your changes, push your branch to GitHub, and open a pull request against `main`.
Explain the change and provide the evidence a reviewer needs. See
[What contributors should provide](how-we-review-prs.md#what-contributors-should-provide)
for the PR-description expectations, including related decisions, checks, and visible behavior.

You can open a draft pull request if you'd like feedback while you're still working.
Keep the discussion on the issue or pull request so others can follow along, and push
follow-up commits to the same branch when addressing review feedback.
