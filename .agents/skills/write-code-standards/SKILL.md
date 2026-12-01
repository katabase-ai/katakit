---
name: write-code-standards
description: Propose or revise Katakit code standards in AGENTS.md and guides. Use when turning review findings, implementation patterns, or discussions into durable rules with grounded rationale and self-contained do/don't code examples; not for implementing the underlying code change.
---

# Write code standards

Follow [How we document this project](../../../docs/pages/contributing/how-we-document-this-project.md)
for the distinction between scoped rules, published explanations, and decisions still in
progress. This skill is a writing procedure; existing `AGENTS.md` files and guides own
the standards themselves.

1. **Establish the rule.** Inspect current code and its callers, the relevant
   `AGENTS.md` files, and the authoritative guide. Identify the failure the rule
   prevents. Separate a confirmed invariant from an unresolved design, a one-off
   preference, or an existing standard that only needs a clearer example. Do not
   present a proposed API as shipped behavior.
2. **Choose one home.** Put the concise rule in the `AGENTS.md` whose scope covers it;
   put fuller explanation and examples in the relevant guide. Link to that guide
   rather than maintaining competing accounts. Revise an existing rule when it
   already owns the principle instead of adding a near-duplicate.
3. **Ground the language.** Use concepts, inputs, methods, and boundaries that exist
   in the repository. Define any distinction the reader needs before using it. Name
   what happened rather than introducing shorthand the code does not use. Explain
   why the rule matters and when it applies before prescribing an implementation.
4. **Show the distinction in code.** Introduce a self-contained scenario: what input
   arrives, what the application must remember, and what a reader should observe.
   Give small **Do** and **Don't** snippets that differ on the rule itself. Label
   illustrative code, especially a prohibited example that intentionally does not
   type-check against the current API. Keep exceptions explicit; do not overstate
   the rule to make the examples symmetrical.
5. **Use links as evidence, not missing context.** Prefer a maintained guide or API
   contract. Do not require the reader to open a demo source file to understand an
   example, or make a general rule depend on a demo's layout remaining unchanged.
6. **Check the proposal.** Verify the Do satisfies the stated rule, the Don't fails
   for the stated reason, and both fit the current code and any known exceptions.
   Check for conflicting or duplicated guidance. When authorized to edit, run the
   relevant docs and formatting checks; report what remains unverified.

For a proposal, return its intended location, concise rule, fuller why/scenario/Do/Don't,
evidence, and qualifications that still need a decision. Draft before editing unless the
user has already authorized the change. Do not bundle an implementation or test fix with
a guidance-only request.
