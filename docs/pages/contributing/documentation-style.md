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

An explanation develops the reader’s understanding of a design, boundary, or practice. Start with the problem or purpose, then describe the parts and the reasoning that connects them. Use concrete subjects and, where natural, the project’s voice:

> We keep each demo independently copyable because someone should be able to run it without the rest of the repository. The gallery imports demo source, but demos do not import the gallery.

An explanation can record a decision or propose one. Make its status unmistakable:

> **Current practice:** We maintain three shared UI files as checked local copies in the demos.  
> **Proposal:** We should separate editable demos from public copies so development changes do not immediately change what visitors download.

Include alternatives and consequences when the point is to explain a decision. An architecture explanation focused on how the system works today can link to that decision history instead of repeating it.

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
