# Scripts and Commands

The root `package.json` defines pnpm scripts for development and verification. Some
invoke code in `scripts/` or private tools in `internal/pkgs/`; individual packages
define their own scripts for focused work. Run the commands below from the repository
root unless a guide says otherwise. Independent starters install and run from their
own directories; follow each starter's README for its exact commands.

Use `pnpm check` for the full repository gate, `pnpm --filter <package-name> <command>`
to focus on one workspace package, and a standalone copy check when changing an
example's dependencies or assets. The commands below are the main contributor tasks,
not an inventory of every script in the repository.

## Build and develop

| Command                            | Purpose                                                                                                                                            |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm build`                       | Build library JavaScript/declarations, demos, and the docs viewer.                                                                                 |
| `pnpm build:pkgs`                  | Build all public libraries under `pkgs/` in dependency order.                                                                                      |
| `pnpm -F @katakit/gallery-dev dev` | Start the local gallery; run `pnpm build:pkgs` first after installation or library changes.                                                        |
| `pnpm gallery:promote`             | Preview [gallery promotion](../gallery.md#publication-and-verification); add `--write` to regenerate the public application from committed inputs. |
| `pnpm gallery:check`               | Check the frozen gallery against its recorded digest independently of current editable sources.                                                    |
| `pnpm -F @katakit/docs dev`        | Preview authored docs locally.                                                                                                                     |
| `pnpm docs:export`                 | Validate public exports and publish authored docs only.                                                                                            |

## Check your changes

| Command                | Purpose                                                                                                                            |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm structure:check` | Check package placement, publication intent, dependency boundaries, CSS-only assets, and example manifests; run negative fixtures. |
| `pnpm tsc`             | Check each workspace package, including its tests, with its own TypeScript config.                                                 |
| `pnpm test:ci`         | Run workspace tests.                                                                                                               |
| `pnpm publint`         | Lint all public libraries' pnpm-packed outputs; build first. Warnings fail the check.                                              |
| `pnpm check`           | Run formatting, lint (including structure), licenses, starter manifests, types, tests, docs checks, builds, and publint.           |

## Verify independent copies

| Command                    | Purpose                                                                                 |
| -------------------------- | --------------------------------------------------------------------------------------- |
| `pnpm examples:check`      | Reject existing and symlink-routed copy destinations; verify an ordinary external copy. |
| `pnpm examples:copy-check` | Copy, install, build, and test every demo and starter outside the workspace.            |

Before submitting, run the checks appropriate to the change; the CI workflow runs the
full set. For starter changes, also follow the manual platform checks in the
[starter contributor guide](https://github.com/katabase-ai/katakit/blob/main/examples/starters/README.md).
To check an editable demo against freshly packed libraries, use `pnpm demos:copy-check notes`.
This materializes the same standalone files as promotion in a temporary directory.
To check what users download, use `pnpm demos:copy-check notes --registry`,
`pnpm gallery:copy-check --registry`, or `pnpm templates:copy-check react-web --registry`.
Those checks install the public copies' declared npm dependencies. See
[Agent skills](agent-skills.md) for the release and example-update workflows.

CI runs both kinds of standalone checks in addition to the structural checks in lint.
The structural checker examines manifests and
literal module/CSS imports; it is not a complete module resolver and does not evaluate computed
asset paths. Demo and gallery copy checks serve the built Moonshine worker and Vosk SDK
over HTTP and verify document isolation headers.
Microphone/model behavior and native platform interaction still require the selected example's
manual checks. Report automated and manual evidence separately.
