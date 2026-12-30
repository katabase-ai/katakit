---
name: create-new-demo
description: Design and build a purpose-driven Katakit feature demo, or align an existing demo's interaction, UI, and explanatory copy with its intended lesson. Use to establish why a demo should exist, ask the necessary design questions, and verify that the experience illustrates its purpose. Not for routine demo bug fixes or dependency updates.
---

# Create a purpose-driven demo

A demo exists to help a visitor understand something specific by experiencing it.
Establish that purpose before choosing features, layout, or copy. A working application
is necessary, but success also means the visitor can recognize what it demonstrates
and why that matters.

This skill organizes the demo's purpose, experience, operations, UI, events, and explanation. The
[demo standards](../../../examples/demos/AGENTS.md) own engineering and copyability;
the [shared gallery guidance](../../../internal/gallery/shared/AGENTS.md) owns gallery
integration. Use [event-sourced-application](../event-sourced-application/SKILL.md)
for the event-design and implementation work in this workflow. For a platform
starter rather than a feature demonstration, use
[application-starter](../application-starter/SKILL.md).

## Establish scope and ask in stages

1. Read `AGENTS.md`, `CONTRIBUTING.md`, `DEVELOPMENT.md`, `examples/AGENTS.md`,
   `examples/demos/AGENTS.md`, and instructions within affected directories. Check the
   working tree and current main; preserve unrelated work.
2. Establish whether the user wants an idea explored, a design, implementation, or a
   focused revision of an existing demo. A design-only request does not authorize a build.
3. Inspect relevant demos, gallery descriptions, and public APIs. Existing demos provide
   implementation evidence, not automatic approval of their purpose, presentation, or copy.
4. Work through the questions below in order. Fill answers from the user's request and
   repository evidence first. Ask only questions that remain unresolved and materially
   affect the work, in small related groups. Explain why a choice matters and recommend
   an option with its tradeoffs where possible. Do not make the user choose facts that
   source inspection can establish, or re-answer settled questions.
5. Keep a short [demo brief](references/demo-brief.md) in the task's design artifact or
   conversation. Distinguish agreed requirements, evidence, provisional assumptions,
   and open decisions. Resolve purpose and experience choices with the user before
   implementation when they would materially change what gets built. Continue independent
   investigation while waiting; do not silently decide the demo's reason for existing.

Establish the core answers in each section. Questions labeled as optional prompts are
there to help sharpen those answers; they do not all need to be answered or recorded.
Revisit answers when feasibility or observed behavior changes them.

## 1. Establish why this demo should exist

Establish two answers:

1. **What specific idea or capability should this demo demonstrate?**
2. **Who is it for, and why does that matter to them?**

Summarize the purpose: **This demo helps [audience] understand [idea or capability],
so they can [practical benefit].** Section 2 establishes how the experience makes it apparent.
Avoid purposes such as "showcase Katakit" or lists of packages without a visitor outcome.
If the purpose remains vague, resolve it before creating a scaffold.

When the demo illustrates an operation, name that capability as part of its purpose:
for example, extracting action items from a conversation. Some demos illustrate other
ideas; identify the capability that actually serves the lesson.

### Optional prompts

Explore these only when they help sharpen the purpose and its value:

- What does the audience already know?
- What does Katakit contribute, versus application logic or model behavior?
- What would interaction communicate better than a paragraph or code sample?
- What does this add alongside existing demos? Could improving one serve the purpose?
- Which secondary ideas or features might distract from the main point?

## 2. Choose the experience that makes the point visible

Establish two answers:

1. **What does the visitor do, and what happens in response?**
2. **How does that experience make the intended idea apparent?**

Write one concrete walkthrough: **The visitor [action/input], sees [result], and
understands [connection to the demo's purpose].** Keep the action, observable response,
and connection to the purpose clear. Treat model-dependent output as variable; do not
promise an exact successful response without evidence.

### Optional prompts

Explore these only when they help clarify the experience:

- What suggested input makes the relationship easy to recognize?
- What must happen live, and what could use clearly labeled sample input?
- Would intermediate steps, comparison, correction, or replay help?
- What could visitors vary, reset, or repeat?
- What happens with unexpected input, delays, or failures?
- Which prerequisites might prevent someone from reaching the useful interaction?

## 3. Design the operations

Establish one answer:

1. **Which operations produce this behavior, and what are their input and output contracts?**

An operation is a meaningful capability with defined inputs and outputs. Its implementation
may use deterministic logic, a model, or a composition of other operations. Configuration
controls that implementation; input is the data supplied for a particular run. This follows
ProtoZoa's [Operations model](https://github.com/katabase-ai/protozoa-app/blob/main/pkgs/fe/src/docs/dev/architecture/engineering-systems/tansley/operations.md).

Use the walkthrough to identify the operations the demo needs. Record each operation's
name, input, and output in the brief, distinguishing the capability being illustrated from
supporting operations. Reuse existing contracts where they fit. Describe the intended
implementation and relevant configuration briefly, checking available APIs rather than
assuming Katakit provides ProtoZoa's operation infrastructure.

### Optional prompts

Explore these only when they help clarify the operations:

- What triggers each operation, and what context does it need?
- Does an existing operation or plugin already provide the behavior?
- What belongs to input versus implementation configuration?
- Does the capability compose other operations with useful independent contracts?
- What makes an output useful, and what example would let us assess it?

## 4. Write the explanation as part of the experience

Use the purpose, walkthrough, and operation contracts to write the copy the UI mockup
will use. Use three text fields:

- **Title:** The demo's name.
- **Description:** Explain what the demo does and illustrates, why that matters where it
  is not obvious, and what the visitor should try and notice. Use a few concise sentences;
  include example input when useful and introduce unfamiliar concepts before relying on them.
- **Subtitle:** A shortened version of the description. Write the description first, then
  condense its central meaning into a short sentence. Keep the claims consistent whenever
  either changes.

Opening explanation, action guidance, and result explanation are content to cover in the
description, not separate metadata fields. Put control- or result-specific guidance near
the relevant UI when useful. Include limitations that materially affect interpretation.
Use existing `requiredCapabilities` metadata for shared requirement/data-handling notices,
and `sourcePath`/`copyDirectory` for source access and local-running instructions.

The intended field model adds `subtitle` alongside `title` and the fuller `description`.
The gallery uses `title` and `description`, with the latter used for both header
and catalogue copy. Check the schema and consumers when integrating: separate
subtitle rendering requires a gallery metadata/presentation change. Show the intended
placement in the mockup and identify any integration work still needed.

Use the smallest amount of copy that fulfills these jobs. Labels should describe actions
and states accurately.
Avoid claims that the implemented interaction cannot support, including guarantees about
model accuracy, latency, privacy, persistence, or cleanup.

Keep the gallery metadata, standalone introduction, and README consistent about the
purpose and actual behavior. Account for the gallery hiding a standalone introduction:
the shared header and visible demo must still communicate the lesson without redundant
introductions. Follow the demo documentation contract: a short README explains what it
does and demonstrates; its local `AGENTS.md` owns setup, customization, and verification.
Keep links in copied artifacts usable outside the repository.

## 5. Mock up the UI

Establish one answer:

1. **How should the layout and controls make the action and its result clear?**

Use the purpose, walkthrough, operation contracts, and copy from sections 1–4 as inputs. Produce and show a
visual mockup of the layout, primary control, and result presentation before implementing
the demo. Include the states needed to judge the interaction, using clearly labeled
sample content. Use the title, subtitle, and description from section 4 so the mockup
communicates the intended lesson and what to try. Refine their presentation in the layout.
A prose description alone does not complete this section.

Inspect DevTools and comparable demos for visual and interaction patterns before creating
the mockup. Favor layout conventions already used by other demos: placement of controls,
input and results, spacing, and responsive behavior. Use the project's actual styling
patterns in the mockup. Prefer supported public components where they fit; otherwise
use small, local demo UI. Explain a layout departure when the existing conventions
cannot serve the interaction.

Identify the components used in the mockup and verify their supported public entry
points in the package exports. The [React package guidance](../../../pkgs/react/AGENTS.md)
keeps DevTools UI components internal: use them as design references, not as imports or
copies in demos. If reuse would require a separate public-API change, flag that rather
than assuming the components are available. Distinguish proposed components from
available ones.

Follow scoped styling and host contracts. Gallery adapters own gallery-specific wiring;
the copied demo remains understandable and usable on its own.

### Optional prompts

Explore these only when they help resolve the UI:

- Which controls or panels explain the point, and which distract?
- Which existing demo layouts and public components fit this interaction? What specific
  need justifies a layout departure?
- Would diagnostic information work better as optional detail?
- Which states need to look distinct?
- Does provisional output need distinguishing from accepted output?
- Does the layout work on narrow screens, with keyboard navigation, and without relying
  only on color, motion, or sound?
- What changes between standalone and gallery presentation, including space and shared controls?

## 6. Design the events

Establish one answer:

1. **What facts must be recorded as events, and how do projections derive the application
   state needed by this experience?**

Use the walkthrough, operation contracts, and UI mockup to identify what the application
must remember and what its views need. Events describe meaningful domain facts; projections
derive application content from those facts. An operation produces a result, while an event
records an accepted fact. They need not correspond one-to-one.

For a new demo or authorized migration, use
[event-sourced-application](../event-sourced-application/SKILL.md) and the
[event-sourcing design guide](../../../docs/pages/event-sourcing/designing.md) to develop
the event model. Extend the same brief with events, their meaning and payloads, producers,
and the projections that support the mockup. Reuse plugin-owned events and projections
where appropriate. Distinguish recorded content from transient UI/resource state and
establish what replay reconstructs without repeating live work. For a focused revision,
inspect the existing events and projections relevant to the changed behavior; do not
turn a copy or UI adjustment into a migration. Revisit the mockup, operation contract,
or copy if the event design reveals a mismatch.

### Optional prompts

Explore these only when they help resolve the event model:

- When is an operation's result accepted, and which event records it?
- Which identities or source references must survive reconstruction?
- Which values are derived rather than recorded independently?
- What do corrections, resets, or a new session mean for the history?
- What happens to pending results after reset, cancellation, or navigation?
- Which input, request, timer, or subscription needs an explicit owner and lifetime?

## 7. Implement the agreed demonstration

1. Complete the brief's purpose, walkthrough, operation contracts, UI mockup, copy,
   scope, and acceptance evidence. For a new demo or authorized migration, complete the
   event model too; for a focused revision, record only relevant existing event boundaries.
   Identify any unresolved assumptions that could invalidate the design.
2. Check feasibility against public APIs and available package versions. If the proposed
   claim cannot be demonstrated honestly, return to that decision rather than concealing
   the gap with copy or simulated success.
3. For a new demo or an authorized migration, implement the designed operations,
   events, projections, and resource lifetimes using the event-sourced application
   workflow. For a focused revision, change only the affected behavior and preserve
   existing event ownership unless a migration is explicitly in scope.
   Respect the demo documentation split when recording architectural details. Keep the
   implementation as small as the agreed lesson allows; architectural compliance does not
   require exposing an event log or replay controls in every demo's UI.
4. Build the standalone demo under `examples/demos/<name>/` with its own dependencies,
   local UI, assets, real license, and run instructions. Follow the copyable-demo contract.
5. Add gallery integration in `internal/gallery/` when in scope, following its authoring guide: catalogue metadata,
   requirements, lazy adapter, dependencies, copy inputs, and structural allowances. A
   consuming host adopts a pinned revision and explicitly selects entries for publication.
6. For an existing demo, compare its current interaction and copy with the brief. Make the
   smallest changes that close the demonstrated gaps. Do not expand a purpose/copy revision
   into an unrelated architecture migration or a repository-wide demo redesign.

## 8. Verify the lesson as well as the software

1. Walk through the actual demo from a fresh arrival using only its visitor-facing guidance.
   Can someone identify what to do, reach the useful result, and explain what it demonstrates
   without the author narrating? Ask for a fresh-reader check when available; distinguish
   that evidence from the author's own walkthrough.
2. For each central claim in the brief and copy, identify the observed behavior that supports
   it. Revise the interaction or narrow the claim where the connection is missing. Check the
   meaningful variation/failure case, reset/retry, and relevant narrow-screen/keyboard paths.
3. Verify both standalone and gallery presentation when applicable, including introduction
   visibility, input ownership, and cleanup on navigation. Capture actual useful states for
   visible changes; label prototypes and simulated inputs, and never fabricate successful
   output for verification evidence.
4. When operations or recorded behavior change, verify their input/output contracts and
   event model using the event-sourced application's verification workflow. Confirm
   recorded content can be reconstructed without repeating model calls or other live work.
5. Run meaningful focused behavior checks, formatting, `pnpm check`, and
   `pnpm demos:copy-check <name>` for a new demo. Test integration with `pnpm -F @katakit/gallery-dev test:ci`.
   `pnpm gallery:copy-check` verifies only the frozen application until [gallery promotion](../promote-gallery/SKILL.md).
   For scoped revisions, follow the checks required by affected
   instructions; run documentation checks when authored docs change.
6. Report the purpose, changes, and whether the intended experience was observed. List
   commands and outcomes, separating automated/copy evidence from live input/model and
   manual UI evidence. State what remains unverified; a passing build does not establish
   that the demo communicates its lesson.
