# Demo brief

Use this as a concise working record, not a questionnaire to send all at once. Fill it
from the request and evidence; ask about consequential unknowns in related groups.
Mark provisional answers and omit inapplicable details. Optional prompts in the skill
do not require separate answers here. Keep it in the task's existing
design artifact or conversation rather than adding a new file to every demo by default.

## Purpose and scope

- **Purpose:** This demo helps [audience] understand [idea or capability], so they can
  [practical benefit].
- **Supporting context (only when useful):** Insights from the optional purpose prompts.
- **Requested deliverable:** Exploration, design, new implementation, or focused revision.
- **Included surfaces and features / explicit non-goals:**

## Visitor walkthrough

- **Walkthrough:** The visitor [action/input], sees [result], and understands
  [connection to the demo's purpose]. Identify variable model-dependent output.
- **Supporting context (only when useful):** Insights from the optional experience prompts,
  such as suggested input, variations, prerequisites, or recovery.

## Operations

- **Operation contracts:** Names, inputs, and outputs; identify the capability being
  illustrated and any supporting operations.
- **Implementation approach:** Existing contracts/APIs to reuse, intended implementation,
  and relevant configuration, separate from per-run input.
- **Supporting context (only when useful):** Insights from the optional operation prompts.

## Explanation

Write the copy from the purpose, walkthrough, and operation contracts before mocking up
the UI. Write the description before shortening it into the subtitle.

- **Title:** The demo's name.
- **Description:** What it does and illustrates, why it matters, and what to try and notice.
- **Subtitle:** A short sentence condensing the description's central meaning.
- **Contextual copy (only when useful):** Control/result guidance, material limitations,
  and sample or simulated input labels.
- **Metadata and placement:** Existing requirement and source-access metadata; where title,
  subtitle, and description appear standalone and in the gallery. Identify any gallery
  schema or presentation work needed to support the subtitle.

## UI mockup

- **UI mockup:** Show or link the visual mockup of the layout, primary control, result
  presentation, and states needed to judge the interaction. Use the title, subtitle,
  and description written above and label sample content.
- **Reuse and consistency:** Identify DevTools design patterns, comparable demo layouts,
  and supported public components. Note any reuse requiring an API change and concrete
  reasons for layout departures; keep internal DevTools components out of demos.
- **Supporting context (only when useful):** Insights from the optional UI prompts,
  such as distinct states, responsive layout, accessibility, or host constraints.

## Events and projections

- **Events:** Facts recorded, payloads and identities, producers, and when operation
  results are accepted. Identify existing plugin events to reuse.
- **Projections:** Source events and derived application content needed by the mockup.
- **Replay and lifetime boundaries:** What is reconstructed, what remains transient,
  and the session/resource ownership needed by this demo. Extend this brief using the
  event-sourced application workflow rather than keeping a second competing design.
- **Supporting context (only when useful):** Insights from the optional event prompts.

Revisit the copy if event design changes a claim or behavior.

## Feasibility and evidence

- **Inputs, models, permissions, downloads, credentials, and data flow:** Only those required.
- **Implementation anchors:** Verified public APIs and relevant source; unresolved feasibility.
- **Claim-to-observation checks:** For each central claim, the action and observable evidence
  that would support it. Separate deterministic behavior from model-quality expectations.
- **Engineering verification:** Operation contracts, replay and live-work boundaries,
  affected behavior tests, contributor checks, and copy checks.
- **Experience verification:** Live walkthrough, variation/failure case, chosen surfaces,
  and any fresh-reader feedback. Record observed results and unavailable checks separately.
- **Open decisions and provisional assumptions:** State what needs a user decision versus
  what further inspection or an experiment can settle.

For a revision, also record the specific gap between the intended lesson and the current
experience, and the smallest proposed change that addresses it.
