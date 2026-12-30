---
name: update-examples
description: After a Katakit npm release succeeds, promote editable demos to public snapshots and verify standalone installs against npm in a follow-up PR.
---

# Promote demos after publication

Standalone promotion leaves `gallery/` frozen. Record any newly compatible demos for a
separate [gallery promotion](../promote-gallery/SKILL.md).

1. Confirm the release workflow succeeded and the released versions are available on
   npm under `latest`. Start a follow-up branch from current `origin/main`.
2. From the repository root, preview all demos, review the proposed changes, then apply:

   ```sh
   pnpm demos:promote --all
   pnpm demos:promote --all --write
   ```

   The promotion script is the **only** allowed writer in this follow-up. It generates
   public snapshots and refreshes the root lockfile when a manifest changes. Never edit
   public examples by hand, change starters or the gallery, or patch the generated output
   to pass a check. If a fix is needed, stop and report it for a separate source change.

3. If promotion produced no diff, there is nothing to submit. Otherwise verify with
   `pnpm install --frozen-lockfile`, `pnpm check`, `pnpm demos:copy-check --registry`,
   and `pnpm gallery:copy-check --registry`. Open a follow-up PR linking the release
   and summarizing the generated changes and registry-backed results.
