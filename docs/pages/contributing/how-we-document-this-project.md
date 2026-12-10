---
documentationMaturity:
  level: reviewed
---

# How we document this project

We take documentation seriously. Our goal is to make it simple and fluid for people and their agents to work in this repository.

In particular, we want to avoid **design archaeology**, where the reason for a decision exists only in old discussions or someone's memory; **conflicting explanations**, where different documents give different accounts of the same behavior; and **stale plans**, where a proposal is easier to find than what actually shipped.

## Design requirements

Our documents need to satisfy requirements that can pull in different directions. Agents need enough context to act effectively; people need guidance they can scan without wading through agent-oriented detail.

- **Minimize duplication.** Whenever possible, each fact or decision should have one definitive home. Other pages can introduce or summarize it for their readers, but should link to that source rather than maintain a competing account.
- **Keep knowledge close to its subject.** Put guidance beside the code or practice it describes, where everyone affected by it can find it.
- **Keep procedures focused.** Give readers or agents what they need to complete a task, and link to maintained explanations for broader background and rationale.

## Where information belongs

Different kinds of knowledge need different homes. Explanations tied to a specific API or piece of code belong near their source; broader documentation helps readers understand a design, follow a practice, or find their way into a part of the repository.

Here's a list of common document types that we use in this repo. The list is sorted from material agents primarily write and maintain alongside code toward explanations and decisions people primarily own. This is a difference in emphasis, not an exclusive division of labor: people review agent-maintained guidance, and agents help write human-facing documentation.

- **JSDoc and source comments** explain public APIs and reasoning that belongs beside the code.
- **Scoped `AGENTS.md` files and agent skills** support work in the repository. `AGENTS.md` files hold rules for changing a particular area; skills hold reusable procedures for recurring agent tasks.
- **READMEs** orient readers to a package or example and provide its local setup, entry points, and exact run commands.
- **Architecture decision records (ADRs)** preserve consequential decisions and their rationale so future contributors can understand why an approach was taken.
- **Published documentation** explains how to use Katakit, how its current behavior works, and the designs and recurring practices contributors need to understand. The [docs editing instructions](https://github.com/katabase-ai/katakit/blob/main/docs/AGENTS.md) cover page placement and checks.

## Decisions in progress

Not every proposal belongs in maintained documentation yet. **Issues and PRs** hold open questions, alternatives, feedback, and discussion while a change is being decided and built. They preserve that history, but should not remain the only explanation of a decision once the change ships.

## Documentation in review

Because the codebase keeps changing, documentation must change with it. When a change ships, maintained docs describe what was built, ADRs and design documents reflect final decisions, and temporary discussion stays in the issue or PR. [How we review PRs](how-we-review-prs.md) describes how reviewers check that the documentation matches the change.
