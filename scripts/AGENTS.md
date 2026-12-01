# Repository checks and copy tools

Follow the [code organization guide](../docs/pages/contributing/development/code-organization.md)
for layout and copy boundaries and the [commands guide](../docs/pages/contributing/development/scripts-and-commands.md)
for verification.

- When changing `check-structure.mjs` or `check-template-manifests.mjs`, update their
  negative tests to cover the affected layout or dependency boundary. Keep a
  passing fixture for a layout or dependency that should remain allowed.
