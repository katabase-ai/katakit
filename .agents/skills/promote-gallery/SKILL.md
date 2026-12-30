---
name: promote-gallery
description: Prepare or verify a Katakit public gallery promotion from committed host sources, selected public demo snapshots and released package pins. Use for gallery publication and rollback, not ordinary demo development.
---

# Promote the gallery

Follow [publication and verification](../../../docs/pages/contributing/gallery.md#publication-and-verification).

1. Check the intended source SHA, `git status`, selected public demos and registry pins.
   Stop if inputs are dirty, required APIs are unpublished, or the public demo contracts
   are incompatible. Resolve hotfix source selection case by case with the maintainer.
2. Run `pnpm gallery:promote`. Review removals and pin changes before `pnpm gallery:promote --write`.
   If the manifest changed, refresh the root lockfile and perform a frozen install.
   Review the staged snapshot, including new files and provenance. Never patch generated files.
3. Run `pnpm check`, `pnpm gallery:copy-check --registry` and browser smoke checks on
   the promoted build. Distinguish real microphone/model evidence from controlled tests.
   Correct failures in source and regenerate. Keep the promotion commit separate.
4. Report the input revision, output commit, selected demos, checks, limitations and previous
   verified snapshot. Confirm the clean dry run reports no changes. Website adoption requires
   separate authorization and verification of both gallery and docs at the merged output SHA.
