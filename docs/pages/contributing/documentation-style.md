# Documentation voice and structure

Katakit documentation falls into four broad categories:

- **Navigation** helps readers find the right document.
- **Explanation** helps readers understand a design, decision, or concept.
- **Reference** provides facts and contracts to look up.
- **Instruction** helps readers complete a task.

A document may contain more than one kind of content, but nearly every document has a primary category. When writing or reviewing a page, use the structure and voice that fit each section’s purpose.

## Shared rules

- Name the actor responsible for an action. Prefer “The gallery imports demo source” to “Demo source is imported.”
- Distinguish **current practice**, **proposed changes**, and **past decisions**. Do not describe a proposal as if it has shipped.
- Use **“we”** to state a project choice or recommendation when that collective voice adds meaning. Use **“we do”** for adopted practice and **“we should”** for a proposal.
- Use **“you”** or an imperative when telling the reader what to do. Do not use an imperative merely to describe how the system works.
- Avoid first-person singular in the document’s own voice. It is appropriate inside a sample prompt, quoted UI text, or another example intentionally written from one person’s perspective.

## Navigation: where should I go?

A navigation page helps a reader choose the next document. Give each destination a short description of **when to use it**, and link to the document that owns the details. Do not reproduce those details in the index.

> **Change a demo:** Start with _Architecture of examples_ for standalone copyability and shared files. For gallery-specific hosting, use _Authoring and hosting gallery demos_.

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

Reference material supports lookup. State precise, current facts: paths, APIs, permitted dependencies, invariants, and command behavior. Organize it so a reader can find an answer without following a narrative.

> `examples/demos/<name>/` contains a demo’s standalone source and assets. A demo must not import files from a sibling example or from `gallery/`.

Use **“must”** for a requirement and **“does”** for observed behavior. Avoid “should” where the reader needs to know whether a rule is mandatory. Keep proposed contracts visibly separate from current reference material; a reader must not mistake an unimplemented directory layout for an available path. `DEVELOPMENT.md` is primarily reference material.

## Instruction: what do I do?

Instructions help a reader complete a task. State the goal and prerequisites, give actions in a useful order, and say how to verify the result. Address the reader directly; imperatives are appropriate here.

> Edit the source file in `scripts/standalone-ui/`, run `pnpm demos:ui-sync`, then run `pnpm demos:ui-check`. Verify an independent demo copy if the change affects what someone downloads.

A **tutorial** guides someone through learning; a **how-to** assumes a goal and gets them to a result. Both use instructional voice, but a tutorial explains more along the way. The gallery authoring guide, example maintenance commands, and release procedures contain instructional sections.

## When types meet

Put each piece of information in the document that best serves its reader. A navigation page links to the guide; an explanation gives the reason for a boundary; a reference states the exact rule; an instruction shows how to work within it. Brief reminders and links are useful. Repeating a full ownership model, command sequence, or decision rationale across several pages makes those pages harder to keep in agreement.

No style guide can specify every writing decision. When these rules do not settle a choice, aim for sound critical thinking, clear technical documentation, and the careful vocabulary of domain-driven design: make assumptions visible, distinguish evidence from proposals, and introduce concepts before building on them.
