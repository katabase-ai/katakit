# Repository checks and copy tools

These scripts enforce layout and independent-copy contracts. Follow the
[code organization guide](../docs/pages/contributing/development/code-organization.md)
for placement and the [commands guide](../docs/pages/contributing/development/scripts-and-commands.md)
for contributor-facing commands; keep detailed behavioral examples in their tests.

- When changing `check-structure.mjs` or starter manifest rules, update the matching
  negative fixtures in `check-structure.test.mjs` or `check-template-manifests.test.mjs`.
  Do not weaken a boundary just to make an existing example pass: public packages,
  private tools, copyable demos, standalone starters, and gallery composition have
  different dependency rules.
- `copy-example.mjs` copies demos and starters as standalone projects; gallery copies
  also materialize imported demo source and internal CSS. When those imports change,
  keep its inputs, import rewrites, manifests, and structure allowances aligned. Preserve its
  rejection of destinations inside the checkout or through symlinked parents, and
  exclude local `.env` files, symlinks, generated output, and installed dependencies.
- Check changes with focused script tests and an appropriate standalone copy check.
  A successful structure check or workspace build does not establish that a copied
  project installs and runs outside the workspace. Default copy checks use packed
  local packages; `--registry` is for verifying published versions after release.
- Treat build and HTTP smoke checks as packaging evidence, not proof of live
  microphone, model, browser extension, or native-platform behavior. Report those
  limits rather than changing the check to claim more than it exercises.
