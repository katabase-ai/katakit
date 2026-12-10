---
documentationMaturity:
  level: carefully edited
---

# How we review PRs

To keep PR reviews rigorous and fast, we divide the work into three responsibilities.

## Responsibilities

- **Contributor:** owns the explanation and evidence for the change.
- **Agent:** reviews every PR adversarially and reports concrete findings.
- **Human reviewer:** judges the design and risks, resolves findings, and owns the merge decision as a maintainer.

The contributor may also be the human reviewer when they are a maintainer; a second human reviewer is not required for every PR.

Pull requests build docs and gallery previews. Same-repository PRs receive preview
links in PR comments; fork PRs build without uploading or commenting. See the
[preview guide](https://github.com/katabase-ai/katakit/blob/main/.github/PREVIEWS.md)
for what to review and how maintainers set up deployment.

## What contributors should provide

The contributor makes the change understandable without requiring reviewers to reconstruct it from the diff. The PR description includes:

- The problem and what the PR changes, with links to related issues and to the ADR or design document when there is one.
- Important choices, including departures from an agreed design.
- Checks run and what they showed, screenshots or a short recording for visible UI changes, other observable evidence where tests alone cannot establish the behavior, and anything that remains unverified (including checks you couldn't run).

The description stays focused on this change. The linked design holds the broader discussion; the PR explains what was built and how it was checked.

## Adversarial review by agents

The agent looks for reasons the change might be wrong or costly to maintain:

- Does the behavior match the intended design, including cases likely to regress?
- Is the code clear, appropriately scoped, and consistent with the relevant `AGENTS.md` rules and documented patterns, rather than repeating a bad pattern found elsewhere?
- Do the tests and other evidence demonstrate the claimed behavior? What still needs checking?
- Do the docs describe the behavior that will exist after this PR, without presenting unfinished work as shipped?

The agent reports specific, actionable findings and checks whether subsequent fixes address them. It recommends whether the PR is ready but does not approve it. A recurring problem not yet covered by our standards is flagged as a gap in the guidance, not treated as a new rule invented for this PR.

## What human reviewers look for

The human reviewer judges whether the design and its tradeoffs are right for Katakit. They examine the code more deeply where risks or agent findings warrant it; the agent pass is not proof of correctness. The reviewer owns the resolution of substantive findings before merge, including the reason and tracked follow-up for any deliberate deferral. They also decide when a recurring gap warrants an update to the guidance. A maintainer owns the final merge decision, including when they authored the PR.
