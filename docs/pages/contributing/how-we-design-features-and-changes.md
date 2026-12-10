---
documentationMaturity:
  level: reviewed
---

# How we design features and changes

We practice a loose form of spec-driven development. We make the intended change clear before building it, then keep our documentation in step with what we learn. These are the usual steps, not a required checklist for every fix.

## 1. Start with a proposal

State the problem, why it matters, and what you propose to change. Choose an artifact that fits the decision:

- **GitHub issue:** develop a proposal with contributors and keep the discussion attached to it.
- **Architecture decision record (ADR):** propose an architectural choice whose reasoning should remain available after the change ships.
- **Developer documentation:** describe a larger design that contributors need to read as a whole. Mark unshipped behavior as proposed.

These can work together; an issue can link to a draft ADR or document. A focused fix with an obvious approach may need only a clear PR description.

## 2. Resolve the important decisions

Explore approaches when there is a meaningful choice. Make the consequences visible, especially when a choice affects the public API, architecture, or how contributors will extend the library. Settle the decisions that would change what gets built; leave routine implementation choices to the work itself.

## 3. Produce a spec

Before building a substantial change, record the agreed design in an issue, ADR, developer doc, or a combination with distinct purposes. A spec is sufficient when it tells a contributor and reviewer:

- What behavior the change should deliver, and how they can tell whether it works.
- What is in scope and what is not.
- Which important choices were made and why.

We do not require a separate spec file or implementation plan.

## 4. Build it

Use the spec to guide implementation and check the result against it. Designs sometimes change as we build; update the spec and explain why so reviewers can follow the revised approach. Verify the behavior, not just that the code compiles.

## 5. Document what lasts

Shipping code is not enough if future contributors cannot understand its design and the intent behind it. We invest in documentation that explains both. When the change is finished, move lasting knowledge from an issue into maintained developer docs or an ADR; if one of those was already the spec, update it to describe what shipped. Leave temporary discussion in the issue or PR. [How we document this project](how-we-document-this-project.md) explains where that knowledge belongs.
