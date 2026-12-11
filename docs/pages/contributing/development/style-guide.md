---
documentationMaturity:
  level: reviewed
---

# Style guide

Katakit documentation falls into four broad categories:

- **Navigation** helps readers find the right document.
- **Explanation** helps readers understand a design, decision, or concept.
- **Reference** provides facts and contracts to look up.
- **Instruction** helps readers complete a task.

A document may contain more than one kind of content, but nearly every document has a primary category. When writing or reviewing a page, use the structure and voice that fit each section’s purpose.

We write for people and for the agents helping them. Agents will likely do more of the initial reading over time, but both readers need the same clear terminology, explicit prerequisites, and reliable links to the source of a claim. Write so a person can understand the document and an agent can act on it without guessing at missing context.

## Shared rules

- Name the actor responsible for an action. Prefer “The gallery imports demo source” to “Demo source is imported.”
- Distinguish **current practice**, **proposed changes**, and **past decisions**. Do not describe a proposal as if it has shipped.
- Use **“we”** to state a project choice or recommendation when that collective voice adds meaning. Use **“we do”** for adopted practice and **“we should”** for a proposal.
- Use **“you”** or an imperative when telling the reader what to do. Do not use an imperative merely to describe how the system works.
- Avoid first-person singular in the document’s own voice. It is appropriate inside a sample prompt, quoted UI text, or another example intentionally written from one person’s perspective.

## Navigation: where should I go?

A navigation page helps a reader choose the next document. Give each destination a short description of **when to use it**, and link to the document that owns the details. Do not reproduce those details in the index.

> **Change a demo:** Start with _Example demos_ for standalone copyability and shared files. For gallery-specific hosting, use _Gallery_.

`docs/pages/contributing/README.md` is a navigation page. It should not become a second contributor guide.

## Explanation: how does this work, and why?

An explanation helps readers understand how something works or why a design choice matters. Each page contributes a bounded part of that understanding, building on concepts introduced there or in earlier pages. Its job is to make the reasoning and implications followable, not to repeat every prerequisite or prescribe a single narrative order.

- **Give the page a bounded purpose.** Decide what the reader should understand afterward; don’t make every page explain the whole system.
- **Use the fewest concepts needed for that purpose.** Prefer established terms over new ones. Define a new term only when it helps readers understand something they could not otherwise explain clearly.
- **Introduce concepts before relying on them.** Give a brief definition or example where a term first matters. If an earlier page owns the explanation, link to it rather than repeating it.
- **Make prerequisites discoverable.** Consider what the reader needs to know before this page and where they can learn it. Pages can build on one another; they need not all stand alone.
- **Develop the point the page is making.** An explanation might introduce a topic, show how parts relate, or make a case for a conclusion. Include concepts and details because they help the reader reach that understanding—not merely because they are related to the subject.
- **Make unfamiliar claims understandable.** Use an example, a concrete part of the system, or a source when readers need one to follow or assess a claim. Don’t add examples mechanically when the idea is already clear at the page’s level of abstraction.
- **Show the shape of the problem.** Identify the important dimensions before listing concepts or alternatives. Use the simplest useful categories: combine cases that do not differ in a relevant way, and split them only when the difference matters. Use a list for distinct options, a table to compare shared properties, and nested bullets for a real hierarchy. If you claim to cover all alternatives, make the categories non-overlapping and complete; otherwise state the list’s scope.

## Reference: what exactly is the contract?

Reference material supports lookup: paths, APIs, permitted dependencies, invariants, and command behavior. `DEVELOPMENT.md` is primarily reference material.

- **Make answers easy to find.** Organize by what readers look up, not by the history of how a rule arose.
- **Name the lookup target.** Follow the [Reference page title rule](https://github.com/katabase-ai/katakit/blob/main/docs/AGENTS.md#reference-page-titles) when naming nested authored API pages.
- **Make content scannable.** Use descriptive headings, bullets, tables, and emphasis to reveal its structure without requiring a full read.
- **Be precise about the contract.** Distinguish requirements (“must”), recommendations (“should”), and observed behavior (“does”).
- **State scope and conditions.** Say which version, platform, mode, or context a fact applies to; do not make a conditional rule sound universal.
- **Keep one authority for each fact.** Link to its owning source or reference rather than maintaining conflicting copies. Keep proposed contracts visibly separate from current reference material.

> `examples/demos/<name>/` contains a demo’s standalone source and assets. A demo must not import files from a sibling example or from `gallery/`.

## Instruction: what do I do?

Instructions help a reader complete a task. Address the reader directly; imperatives are appropriate here. A **tutorial** guides someone through learning; a **how-to** assumes a goal and gets them to a result. Both use instructional voice, but a tutorial explains more along the way.

- **Start with a concrete outcome.** Make clear what the reader will accomplish.
- **Make prerequisites discoverable.** State what the task assumes and link to the setup or earlier task that establishes it. Include a prerequisite locally when the reader needs it to start safely; do not repeat an entire setup guide.
- **Give actions in a usable order.** Include commands, locations, and decision points where they affect the result; do not bury necessary steps in explanation.
- **Show how to verify success.** Say what the reader should observe, distinguishing an automated check from a live platform or model test.
- **Cover consequential branches.** Explain common failure paths or recovery when omitting them would leave the reader stuck, without cataloguing every edge case.

> Edit the source file in `internal/examples/shared/`, run `pnpm demos:ui-sync` to link it into editable demos, then run `pnpm demos:ui-check`. Promote and verify an independent public demo copy if the change affects what someone downloads.

The gallery contributor guidance, example maintenance commands, and release procedures contain instructional sections.

## When types meet

Put each piece of information in the document that best serves its reader. A navigation page links to the guide; an explanation gives the reason for a boundary; a reference states the exact rule; an instruction shows how to work within it. Brief reminders and links are useful. Repeating a full ownership model, command sequence, or decision rationale across several pages makes those pages harder to keep in agreement.

No style guide can specify every writing decision. When these rules do not settle a choice, aim for sound critical thinking, clear technical documentation, and the careful vocabulary of domain-driven design: make assumptions visible, distinguish evidence from proposals, and introduce concepts before building on them.
