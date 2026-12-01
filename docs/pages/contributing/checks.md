# Contributor checks

Run commands from the repository root:

| Command                    | Purpose                                                                                                                            |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm structure:check`     | Check package placement, publication intent, dependency boundaries, CSS-only assets, and example manifests; run negative fixtures. |
| `pnpm examples:check`      | Reject existing and symlink-routed copy destinations; verify an ordinary external copy.                                            |
| `pnpm tsc`                 | Check each workspace package, including its tests, with its own TypeScript config.                                                 |
| `pnpm test:ci`             | Run workspace tests.                                                                                                               |
| `pnpm build`               | Build library JavaScript/declarations, demos, and the docs viewer.                                                                 |
| `pnpm build:pkgs`          | Build all public libraries under `pkgs/` in dependency order.                                                                      |
| `pnpm publint`             | Lint all public libraries' pnpm-packed outputs; build first. Warnings fail the check.                                              |
| `pnpm check`               | Run formatting, lint (including structure), licenses, starter manifests, types, tests, docs checks, builds, and publint.           |
| `pnpm docs:export`         | Validate and export authored docs and generated API reference.                                                                     |
| `pnpm examples:copy-check` | Copy, install, build, and test every demo and starter outside the workspace.                                                       |

For focused work, use `pnpm --filter <package-name> <command>`. Before submitting, run the
checks appropriate to the change; the CI workflow runs the full set. For starter changes,
also follow the manual platform checks in the
[starter contributor guide](https://github.com/katabase-ai/katakit/blob/main/examples/starters/README.md).
To check one copy, use `pnpm gallery:copy-check`, `pnpm demos:copy-check notes`, or
`pnpm templates:copy-check react-web`.

CI runs structural checks through lint and separately installs/builds/tests all demo and starter
copies against freshly packed local libraries. The structural checker examines manifests and
literal module/CSS imports; it is not a complete module resolver and does not evaluate computed
asset paths. Copy builds and the HTTP worklet/isolation checks exercise those distributions.
Microphone/model behavior and native platform interaction still require the selected example's
manual checks. Report automated and manual evidence separately.
