# Kataday landscape: Mac notch apps, voice, capture, and AI developer tools

**Status:** Exploratory research and annotated source directory, not a product specification.

**Researched:** December 17, 2026. **Compiled:** December 18, 2026.

**Purpose:** Preserve the sources behind the notch-app and Raycast research, organize the
competitive landscape, and identify useful comparisons for Kataday's voice, capture, and
AI-developer workflows.

## Contents

- [Summary and scope](#summary-and-scope)
- [Product directory](#product-directory)
- [Popularity and maturity](#popularity-and-maturity)
- [Implications for Kataday](#implications-for-kataday)
- [Complete source index](#complete-source-index)

## Summary and scope

The notch is becoming a shared interface for several different jobs: displaying status,
holding files, collecting input, answering agent questions, and opening a larger AI workspace.
The most relevant competitors are therefore not limited to products that draw around the
MacBook's camera.

The first evaluation shortlist is **Raycast, Coucou, and Droppy**, followed by **Vibe Island,
Whytap, and Koi** for specific interactions. **NotchNook and Alcove** provide general
notch-interface references. This is a research recommendation based on documented overlap,
not a hands-on quality ranking.

Key findings:

- General-purpose notch apps now include developer workflows. NotchNook advertises
  Claude Code/Codex approvals; Droppy combines agent controls, capture, and transcription.
- Voice, screen context, and agent interaction already coexist in several products.
  Coucou, Whytap, Koi, and Raycast deserve particular attention.
- Raycast materially changes the comparison: its Dictate to AI command combines speech
  with focused-app context, and its separate Agents app covers agent execution and review.
- Extensibility is already part of the market: Atoll has integration SDKs, Droppy has
  DroppyKit and MCP, and Raycast has extensions and bidirectional MCP integration.
- Public adoption evidence is uneven. GitHub stars and press coverage are useful signals,
  but neither establishes active users or market share.

### Evidence and limits

This document synthesizes official product pages, documentation, repositories, public
GitHub metadata, independent coverage, and search-result excerpts. No apps were installed
or benchmarked. Features, local-processing claims, performance claims, and prices are
vendor descriptions unless stated otherwise. A source being available does not establish
that its advertised features work reliably.

The source index distinguishes:

- **Cited:** linked in the research answers or the proposed document structure.
- **Consulted:** additional pages read while researching.
- **Discovery:** seen through search-result excerpts; the full page was not independently
  inspected in this session.

All access dates below are **December 17, 2026**, unless stated otherwise. Compilation did
not refresh product claims or prices. Publication/update dates are included where a dated
article or changelog establishes them; an undated product page should not be assigned an
inferred publication date.

Many search results were comparisons written by competing vendors. They are retained as
discovery aids, with authorship identified, rather than used as independent rankings.
Conflicting prices, feature counts, and requirements in those articles are not reconciled
into a single purportedly authoritative comparison.

This research uses the user's stated Kataday interests—developers, AI, voice transcription,
and screen capture—as its scope. It does not establish Kataday's implemented capabilities.

## Product directory

Each product has one primary entry. Category labels identify overlaps.

### General notch utilities

#### Boring Notch

**Categories:** Media · Calendar · Files · System status · Open source

Free, GPL-3.0 notch utility with media controls, calendar integration, a file shelf with
AirDrop, and system HUD replacements. Its repository provides the strongest public
community-interest signal among the general notch projects sampled here.

**Kataday relevance:** A baseline for what users can obtain from a free notch utility.
The repository also provides implementation references, subject to its license.

**Sources:** [Repository and README][S01]. See the dated metrics below.

#### NotchNook

**Categories:** Media · Files · Calendar · Agent approvals

An established commercial notch product. Classic covers general utilities; Pro adds
features including Claude Code/Codex approvals. The page read showed Pro at $15 lifetime
as a Christmas promotion, normally $19, or $3/month. Classic also supports Intel Macs;
Pro requires Apple silicon.

**Kataday relevance:** Agent approvals are now part of a general utility bundle, rather
than a capability confined to developer-specialist apps.

**Sources:** [Official product page][S02]; [The Verge's July 21, 2024 coverage][S03].
The historical review establishes early availability and coverage, not current behavior.

#### Alcove

**Categories:** Live activities · Notifications · System status · Presentation

Commercial Dynamic Island-style utility emphasizing transitions, notifications, gestures,
customizable HUDs, and lock-screen widgets. Its official page showed $12.99 and macOS 15+.

**Kataday relevance:** A design and attention-management reference. The homepage does not
establish a comparable voice or agent-execution workflow.

**Source:** [Official product page][S06].

#### Atoll

**Categories:** Media · Timers · System status · Extensions · Open source

GPL-3.0 project built on Boring Notch's foundations. The current README describes media,
live activities, timers, and system HUDs; it specifies macOS 14.6+ and external-display
support. It links AtollExtensionKit, AtollRPC, and atoll-js for integrations.

**Kataday relevance:** A reference for exposing notch interactions to developers, including
JavaScript/TypeScript consumers. This is a distinct consideration from competing on widgets.

**Sources:** [Repository][S05]; [README retrieved through GitHub's API][S30].
The SDK links were discovered in that README, not evaluated separately.

#### Droppy

**Categories:** Files · Clipboard · Capture · Voice · Agents · Extensions

Broad commercial utility platform with optional modules called Droplets. Its homepage
showed $9.99 once for two Macs, with a three-day trial.

Relevant documented capabilities:

- Agent task launching, live timelines, diffs, usage quotas, and inline/phone approvals.
- Whisper/Parakeet transcription on the Mac; optional synchronization is a separate feature.
- Element, region, window, and full-screen screenshots with annotation and blur.
- Screen recording, OCR, clipboard history, notes, terminal access, and Xcode-build status.
- A local MCP server and an extension interface called DroppyKit.

**Kataday relevance:** A broad bundle already contains many individual capabilities in
Kataday's neighborhood. A focused product needs to demonstrate the value of connecting
those capabilities into a coherent workflow.

**Sources:** [Homepage][S07]; [feature directory][S09]; [Agents][S10];
[Voice Transcribe][S11]; [Element Capture][S12].
The detailed capture page read directly described screenshots; the homepage also advertised
screen recording. Neither was exercised.

#### Bartender Pro / Top Shelf

**Categories:** Menu-bar management · Files · Clipboard · Calendar · Agent status

Top Shelf adds a notch/desktop-island interface to Bartender Pro, with media, calendar,
file staging, clipboard history, and Claude Code/Codex monitoring.

**Kataday relevance:** An existing Mac utility can distribute notch features to its
installed audience. Monitoring agents should not be equated with launching them or
answering all of their permission requests.

**Sources:** [Official Pro page][S08]; [9to5Mac's May 12, 2026 coverage][S61].
The latter was encountered as a search excerpt.

#### Other general-utility discoveries

- **NotchDrop:** focused file shelf/AirDrop project; [repository][S31].
- **NotchOwl and Notchable:** task capture, planning, and focus-oriented positioning;
  [NotchOwl comparison][S38] and [Notchable comparison][S43].
- **DynamicLake, MediaMate, NotchNest, Notchy, and MacNotch:** recurring names in vendor
  roundups, covering messaging, media/HUDs, clipboard, and broader widget dashboards.
  These were discovery-level entries, not independently evaluated products; see
  [S38], [S41], and [S47].
- **TopNotch:** hides the notch rather than using it as a work surface;
  [9to5Mac's October 28, 2021 hands-on article][S62].

### Developer and agent interfaces

#### Coucou

**Categories:** Agent controls · Voice · Capture · Memory · Companion · Open source

Coucou combines an animated notch companion with substantial developer functionality.
Its README describes multi-agent status, live diffs, permission approvals, question
answering, terminal navigation, and chat. It also documents offline Parakeet dictation,
microphone/system-audio meeting notes, screenshots, attaching a window as context, session
memory, and background agents.

The README describes local functionality as free, with optional cloud execution at
$9/month plus the user's Anthropic usage. Code is MIT-licensed; branding, character, and
sound assets have separate terms. Several capabilities are specific to the GitHub build
or platform, so a single feature list should not be applied to every distribution.

**Kataday relevance:** One of the closest documented combinations of voice, contextual
input, agent interaction, and retained work history. Its character is only one part of
the product.

**Sources:** [Repository][S04]; [raw README actually read][S29].

#### Vibe Island

**Categories:** Agent supervision · Approvals · Plans · Quotas · Remote sessions

Focuses on concurrent coding-agent sessions, approvals, questions, plan review, usage
limits, and jumping back to the appropriate terminal or conversation. Its page also
advertises SSH remote sessions and many agent integrations.

The page showed $19.99 once for one Mac, including one year of updates.

**Kataday relevance:** A focused benchmark for responding when an agent needs attention
without finding its original window. Integration counts do not establish equal
capabilities across agents.

**Source:** [Official product page][S13].

#### NotchCenter

**Categories:** Agent approvals · Dictation · Capture · Developer utilities · Automation

Combines agent interactions with dictation, screenshots/OCR, teleprompting, Docker
controls, listening-port management, and clipboard transformations. A CLI and URL scheme
allow builds and scripts to post live progress.

Its documentation distinguishes full approval integrations, command-blocking integrations,
and status-only integrations. Dictation offers Apple speech recognition or Whisper through
the user's Groq key: those are different processing paths. The page showed a $7.99 launch
price through December 31, 2026, versus $14.99 regular pricing.

**Kataday relevance:** A developer control surface with external automation hooks and
voice input. Its per-agent distinctions are useful criteria for evaluating competitors.

**Source:** [Official product page and integration details][S16].

#### NotchOne

**Categories:** General utilities · Agent approvals · Quotas · Meeting/presentation tools

Freemium utility whose Pro tier advertises coding-agent sessions, approvals, plans, diffs,
quotas, and additional recording/meeting tools. Its homepage claimed “187+ developers”;
this is a vendor claim, not an independently measured user count.

**Kataday relevance:** Another example of developer functionality being used to distinguish
a paid tier within a general notch product.

**Source:** [Official product page][S28].

#### NotchBuild

**Categories:** Agent execution · Voice · Screen context · Git/worktrees · Workflows

Proposes an AI workspace with installed coding agents, provider chat, voice input,
screen reading, code review, Git/worktree management, and multi-agent workflows.

**Availability:** Its page explicitly said it was **not released**, with a waitlist and
pricing undecided. These are proposed capabilities, not evidence of a shipped workflow.

**Kataday relevance:** Directionally close; retain on a watchlist rather than rank against
available products on execution quality.

**Source:** [Official product page][S17].

#### Other developer discoveries

- **NotchClippy:** screenshots, clipboard, notes, coding-agent status, and approvals;
  [official page discovered in search][S35].
- **hyderay/notch:** focused Claude Code/Codex status project;
  [repository discovered in search][S49].
- **Halo:** broader notch utility with agent, dictation, and monitor-control positioning;
  [its agent comparison][S48] and [general comparison][S58].
  Both are interested vendor sources.

### Voice, capture, and visual assistance

#### Whytap

**Categories:** Dictation · Screenshots · Meeting notes · Agents · Developer tools

Free, open-source app offering system-wide dictation, cleanup, translation, vocabulary,
region screenshots with annotation/OCR, microphone/system-audio meeting notes, translated
subtitles, and voice/text questions. It also describes script-driven notifications,
dashboards, and an agent-facing secret vault.

It supports user-supplied provider keys or local models; this does not mean every feature
runs locally. For example, its subtitles description names cloud providers.

**Kataday relevance:** Unusually close functional overlap, despite a much smaller public
repository footprint than Coucou or the general open-source notch apps.

**Sources:** [Official page][S14]; [repository metadata][S32].

#### Koi

**Categories:** Voice assistant · Dictation · Calls · Screen context · Visual output

Advertises a spoken assistant that can inspect the screen, local dictation, bot-free call
recording, transcripts and action items, teleprompting, and a desktop whiteboard the
assistant can draw on. Its site also describes sketches, 3D explanations, and MCP
connections to AI tools.

The homepage showed $12/month or a promotional $39 lifetime purchase, with additional
AI credits available. “Lifetime” should not be read as unlimited model usage.

**Kataday relevance:** Particularly relevant to voice-to-visual interaction, beyond
transcribing a spoken prompt into a text field.

**Sources:** [Homepage][S15]; [notch-specific page discovered in search][S37].

#### Other voice and capture discoveries

- **Seam:** general notch utility with on-device voice dictation;
  [homepage][S33] and [vendor comparison][S45].
- **Dictera:** dictation, translation, screenshot tools, and call-assistant positioning;
  [official page discovered in search][S36].
- **Gobbl:** offline dictation, agent companion, and an opt-in memory feature described
  as reading accessibility text rather than taking screenshots;
  [official page][S34] and [repository metadata][S71].
- **Avocado:** specialist voice-following teleprompter; its [vendor roundup][S53]
  describes screen-sharing exclusions and presentation workflows.
- **Yap:** adjacent open-source dictation utility rather than a notch-first workspace;
  [repository discovered in search][S51].

These entries are leads for follow-up. Their relative transcription quality, capture
reliability, and latency were not assessed.

### Broader workflow platforms

#### Raycast, including Raycast Agents

**Categories:** Launcher · Extensions · Voice · Screen context · AI tools · Agent execution

Raycast is a primary workflow competitor even though its principal interface is a
launcher rather than a notch. Its documented capabilities include:

- System-wide dictation, vocabulary, and app-specific styles.
- **Dictate to AI**, combining spoken input with focused-app context.
- **Screen Awareness**, bundling screenshots with accessible window text, selection,
  focused controls, browser context, or selected files where available.
- An extension ecosystem, scripts, hotkeys, clipboard history, notes, and external tools.
- MCP in both directions: connecting external servers to Raycast and exposing selected
  Raycast tools to other local AI applications.
- A separate **Raycast Agents** app for Claude Code/Codex, worktrees, reviews, terminals,
  automations, and orchestration.

The Screen Awareness documentation describes explicit, on-demand capture rather than
continuous background recording. That is a different job from persistent work-history
capture. At the time read, Raycast Agents marked shared projects as early access,
iOS access as TestFlight, and cloud execution as coming soon.

**Kataday relevance:** Speech plus current-screen context is already a documented
Raycast workflow. Kataday needs a more specific differentiator than that combination.
Raycast could also be an integration surface through extensions or MCP.

**Sources:** [Homepage][S22]; [Dictation][S23]; [Dictate to AI launch, November 4, 2026][S24];
[Screen Awareness][S25]; [MCP documentation][S26]; [Raycast Agents][S27].
Additional dated release references appear in the source index.

#### Wispr Flow

**Categories:** System-wide dictation · Developer vocabulary · Editor context

Documents code-aware dictation, identifier recognition, and voice file tagging in supported
Cursor/Windsurf chat panels. Its current developer page distinguishes dictating into an
agent's input from conducting a separate two-way voice conversation.

**Kataday relevance:** A comparison for getting precise, context-rich spoken instructions
into developers' existing tools. General dictation compatibility does not imply the same
file-tagging support in every editor or terminal.

**Sources:** [Developer workflow page][S18]; [developer update][S63];
[file-tagging announcement][S64]; [IDE support documentation][S65].
These were read as search-result excerpts.

#### Superwhisper

**Categories:** Dictation · Text transformation · Application context

Documents context-aware processing using selected text, active-application content, and
clipboard text. Its documentation explains that those inputs are captured at different
times; switching windows can therefore change the context used.

**Kataday relevance:** A reference for context-sensitive dictation and the interaction
details needed to associate speech with the intended app and selection.

**Sources:** [Context documentation][S19]; [built-in modes][S66].
These were read as search-result excerpts.

#### CleanShot X

**Categories:** Screenshots · Screen recording · Annotation · Sharing

Dedicated capture product offering annotated screenshots, screen recordings with microphone
and system audio, capture history, and sharing. Its homepage claimed 250,000+ users.

**Kataday relevance:** An adjacent benchmark for capturing and communicating a problem.
It competes for the capture job even without a notch-centered interface.

**Source:** [Official product page][S20]. The user figure is vendor-reported.

#### Screenpipe

**Categories:** Screen/audio history · Search · AI context · Automation

Describes local screen, audio, and app-history capture, with search, a local API, and MCP
access for agents. Its page distinguishes raw history staying local by default from the
subsequent use of that history by connected AI tools.

**Kataday relevance:** Important if Kataday's scope includes remembering ongoing work
and recovering earlier context. This is different from a one-off screenshot or dictation.

**Source:** [Official product page][S21].

## Popularity and maturity

### Public repository signals

The following figures were returned by GitHub's repository API on **December 17, 2026**.
Stars indicate interest, not installations, retention, or active use. Fork counts include
copies that may never have been used or maintained.

| Project      |  Stars | Forks | Interpretation                                                                                 |
| ------------ | -----: | ----: | ---------------------------------------------------------------------------------------------- |
| Boring Notch | 11,613 | 1,319 | Largest public interest signal in this sample of general notch repositories                    |
| Coucou       |  7,697 | 1,282 | Substantial interest in a developer/AI-oriented project; repository created September 27, 2026 |
| Atoll        |  5,502 |   423 | Substantial open-source notch community signal                                                 |
| NotchDrop    |  2,143 |   160 | Established interest in a focused file-shelf utility                                           |
| Whytap       |     46 |     4 | Small public footprint despite relevant functionality                                          |
| Gobbl        |      5 |     1 | Early discovery rather than demonstrated broad adoption                                        |

**Exact metadata endpoints:** [Boring Notch][M01], [Coucou][M02], [Atoll][M03],
[NotchDrop][M04], [Whytap][M05], and [Gobbl][M06].
These endpoints now return live data; the table preserves the figures observed during
research, not a claim that future responses will match them.

### Commercial visibility and availability

- **NotchNook:** independent coverage in The Verge from July 2024 supports its status
  as an established commercial reference. It does not establish current market share.
- **Alcove and Droppy:** recurring comparison targets; verified official pages describe
  available paid products. No independently verified installed-base figures were found.
- **Bartender Top Shelf:** a notch interface bundled with an existing Mac utility;
  independent launch coverage was discovered.
- **NotchOne and CleanShot:** the user counts above are explicitly vendor-reported.
- **NotchBuild:** unreleased when checked. Do not compare its proposed feature breadth
  to shipped-product quality.
- **Raycast Agents:** distinguish the downloadable app from early-access shared projects
  and announced cloud execution.

### Compare capture and agent capabilities precisely

| Label            | What to distinguish                                                                   |
| ---------------- | ------------------------------------------------------------------------------------- |
| Dictation        | Inserting text into another app versus voice conversation with an assistant           |
| Transcription    | Microphone dictation versus imported files versus microphone plus call/system audio   |
| Capture          | Screenshot, OCR, recorded video, accessible app text, or continuous work history      |
| Agent support    | Monitoring, questions, approvals, task launching, diff review, or full execution      |
| Local processing | Speech recognition versus text cleanup, model inference, synchronization, and storage |
| Extensions       | A built-in optional module versus a public SDK, scripts, URL scheme, or MCP tools     |

## Implications for Kataday

These are research conclusions and hypotheses, not sourced claims about Kataday's roadmap.

### The interface location is not enough

The notch itself offers little differentiation when general utilities already provide
files, timers, voice input, and agent approvals. Raycast further demonstrates that the
same underlying jobs can be addressed through a launcher and a separate agent workspace.

### Evaluate the connection between capabilities

An end-to-end comparison should ask whether a user can point at a problem, explain it
aloud, attach the correct context, hand it to the intended agent, and review the outcome.
A product can list all the required features while still requiring a fragmented workflow.

The Raycast follow-up narrows the original hypothesis: **“speak about what is on screen
and send it to AI” is already covered.** A more specific hypothesis is that Kataday can
support ongoing voice-and-visual interaction better: retaining the association between
spoken intent, visible objects, and agent tasks while the work changes.

That is an evaluation question, not a claim that competitors cannot do it.

### Extensibility and coexistence matter

Developers may already use a launcher, dictation app, capture tool, and coding agent.
Useful comparisons include integrating into that setup, not only replacing it. Atoll's
SDKs, DroppyKit, NotchCenter's CLI, and Raycast's extension/MCP interfaces show several
approaches to integration.

### Suggested hands-on evaluation

Start with **Raycast, Coucou, and Droppy** for broad overlap. Use **Vibe Island** to evaluate
agent interruptions, **Whytap** for compact voice/capture interactions, **Koi** for
voice-to-visual output, and **NotchNook or Alcove** for the basic notch experience.

Questions to answer:

1. How many actions connect a spoken explanation and screen selection to the right agent?
2. Can the user inspect and correct the context before sending it?
3. Does context remain correct while the user changes windows or continues speaking?
4. Can several agents request attention without disrupting the current task?
5. Are results useful in place, or does meaningful review require opening another workspace?
6. Which capabilities work on external displays, and which depend on a particular agent?
7. What does Kataday add for someone already using Raycast, dictation, and a coding agent?

No hands-on results are recorded here.

## Complete source index

This index preserves the public sources cited in the discussion and the additional sources
read or used for discovery. Reference definitions at the end of this Markdown file contain
the full URLs. Tracking parameters and duplicate casing variants are omitted.

Repository API endpoints are listed separately because they supplied the dated metrics.
Alternate README addresses are retained where they were the actual retrieval source.
Search results unrelated to the research, unexamined links nested inside fetched pages,
and failed retrievals are not evidence sources.

### Sources cited in the discussion

| ID  | Source                                                   | Type                                                    | Used for                                         |
| --- | -------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------ |
| S01 | [Boring Notch repository][S01]                           | Official repository; read                               | Features, license, community signal              |
| S02 | [NotchNook][S02]                                         | Official product page; read                             | Classic/Pro distinction, approvals, pricing      |
| S03 | [NotchNook gives MacBooks their own Dynamic Island][S03] | Independent, The Verge; July 21, 2024; read             | Historical availability and press visibility     |
| S04 | [Coucou repository][S04]                                 | Official repository; README read via S29                | Voice, agents, memory, capture, licensing        |
| S05 | [Atoll repository][S05]                                  | Official repository; README read via S30                | Features, extensions, requirements               |
| S06 | [Alcove][S06]                                            | Official product page; read                             | Interface positioning and price                  |
| S07 | [Droppy][S07]                                            | Official product page; read                             | Bundle, price, recording and extension claims    |
| S08 | [Bartender Pro / Top Shelf][S08]                         | Official product page; read                             | Utility bundle and agent monitoring              |
| S09 | [Droppy features][S09]                                   | Official feature directory; read                        | Modules and integration breadth                  |
| S10 | [Droppy Agents][S10]                                     | Official feature page; read                             | Agent launching, timelines, approvals            |
| S11 | [Droppy Voice Transcribe][S11]                           | Official feature page; read                             | Local transcription and optional sync            |
| S12 | [Droppy Element Capture][S12]                            | Official feature page; read                             | Screenshot modes and annotation                  |
| S13 | [Vibe Island][S13]                                       | Official product page; read                             | Agent supervision and license                    |
| S14 | [Whytap][S14]                                            | Official product page; read                             | Voice, capture, meetings, developer tools        |
| S15 | [Koi][S15]                                               | Official product page; read                             | Voice, visual output, calls, pricing             |
| S16 | [NotchCenter][S16]                                       | Official product/integration page; read                 | Per-agent capabilities, voice, developer API     |
| S17 | [NotchBuild][S17]                                        | Official product page; read                             | Proposed functionality and unreleased status     |
| S18 | [Wispr Flow: vibe coding][S18]                           | Official guide; discovery excerpt                       | Developer dictation and file-tagging scope       |
| S19 | [Superwhisper context awareness][S19]                    | Official documentation; discovery excerpt               | Selection, app, and clipboard context timing     |
| S20 | [CleanShot X][S20]                                       | Official product page; read                             | Capture, recording, sharing; vendor user count   |
| S21 | [Screenpipe][S21]                                        | Official product page; read                             | Persistent screen/audio context and MCP          |
| S22 | [Raycast][S22]                                           | Official product page; read                             | Launcher, tools, and extension ecosystem         |
| S23 | [Raycast Dictation][S23]                                 | Official documentation; discovery excerpt               | Voice input, styles, history, availability       |
| S24 | [Raycast v2.11: Dictate to AI][S24]                      | Official changelog; November 4, 2026; discovery excerpt | Speech combined with focused-app context         |
| S25 | [Raycast Screen Awareness][S25]                          | Official documentation; read                            | Capture contents, commands, and timing           |
| S26 | [Raycast MCP][S26]                                       | Official documentation; read                            | MCP client/server roles and sharing              |
| S27 | [Raycast Agents][S27]                                    | Official product page; read                             | Agent execution, review, and staged availability |

### Additional sources consulted directly

| ID  | Source                           | Type                         | Used for                                                                    |
| --- | -------------------------------- | ---------------------------- | --------------------------------------------------------------------------- |
| S28 | [NotchOne][S28]                  | Official product page        | Free/Pro split and vendor adoption claim                                    |
| S29 | [Coucou raw README][S29]         | Official repository document | Actual detailed feature and release-history retrieval                       |
| S30 | [Atoll README API endpoint][S30] | Official repository document | Current README, requirements, SDK links; retrieved with raw-response header |
| S33 | [Seam][S33]                      | Official product page        | Short description confirming on-device voice dictation                      |

### Additional product and documentation discoveries

These were search excerpts or repository-metadata checks, not full product evaluations.

| ID  | Source                                                       | Type                                                 | Used for                                       |
| --- | ------------------------------------------------------------ | ---------------------------------------------------- | ---------------------------------------------- |
| S31 | [NotchDrop repository][S31]                                  | Official repository; metadata checked                | Focused file-shelf lead and popularity sample  |
| S32 | [Whytap repository][S32]                                     | Official repository; metadata checked                | Popularity and license sample                  |
| S34 | [Gobbl][S34]                                                 | Official product page; discovery                     | Dictation and accessibility-text memory lead   |
| S35 | [NotchClippy][S35]                                           | Official product page; discovery                     | Capture and agent interaction lead             |
| S36 | [Dictera][S36]                                               | Official product page; discovery                     | Voice, capture, and meeting-assistant lead     |
| S37 | [Koi in the notch][S37]                                      | Official feature page; discovery                     | Notch interaction and tools organization       |
| S49 | [hyderay/notch][S49]                                         | Official repository; discovery                       | Focused agent-status lead                      |
| S51 | [Frigade Yap][S51]                                           | Official repository; discovery                       | Adjacent on-device dictation lead              |
| S59 | [NotchNook alternate official site][S59]                     | Official product page; discovery                     | Located the independent Verge review           |
| S61 | [Bartender Pro makes the MacBook notch more useful][S61]     | Independent, 9to5Mac; May 12, 2026; discovery        | Top Shelf launch coverage                      |
| S62 | [Hands-on: Top Notch hides the new MacBook Pro's notch][S62] | Independent, 9to5Mac; October 28, 2021; discovery    | Notch-hiding category                          |
| S63 | [Flow: Vibe coding with voice][S63]                          | Official update; August 28, 2025; discovery          | Identifier recognition and file tagging        |
| S64 | [Flow: File tagging in Cursor][S64]                          | Official update; July 30, 2025; discovery            | File-tagging workflow                          |
| S65 | [Use Flow with Cursor, VS Code, and other IDEs][S65]         | Official help; discovery                             | Per-editor feature boundaries                  |
| S66 | [Superwhisper built-in modes][S66]                           | Official documentation; discovery                    | Context use and text-transformation limits     |
| S67 | [Raycast v2.13: Raycast MCP][S67]                            | Official changelog; November 18, 2026; discovery     | Local MCP server launch                        |
| S68 | [Raycast v2.15: Try Dictation for Free][S68]                 | Official changelog; December 3, 2026; discovery      | Dictation trial and subsequent changes         |
| S69 | [Raycast: How to dictate on Mac][S69]                        | Official guide; updated November 18, 2026; discovery | Dictation-to-note and usage overview           |
| S70 | [Raycast macOS changelog][S70]                               | Official rolling changelog; discovery                | Recent dictation, screenshots, and MCP changes |
| S71 | [Gobbl repository][S71]                                      | Official repository; metadata checked                | Early-stage community and license signal       |

### Vendor-written comparisons used for discovery

These sources helped locate products and categories. Their rankings, measurements, and
competitor-feature claims were not independently verified. Publication dates are often
different from later update dates; prices should be checked on the product's own page.
Every source in this subsection was encountered through search excerpts.

| ID  | Source                                                  | Interested publisher | Research use                                     |
| --- | ------------------------------------------------------- | -------------------- | ------------------------------------------------ |
| S38 | [Best Mac Notch Apps in 2026: 20 compared][S38]         | NotchOwl             | Broad product/category discovery                 |
| S39 | [12 Best MacBook Notch Apps in 2026][S39]               | NotchOne             | General and coding-agent candidates              |
| S40 | [The best Mac notch apps in 2026, compared fairly][S40] | NotchStar            | Additional utilities and Crest lead              |
| S41 | [Dynamic Island for Mac: notch apps compared][S41]      | FavTray              | Developer utilities and broader bundles          |
| S42 | [The best notch apps for Mac in 2026][S42]              | Papa                 | Media, HUD, and notch-hiding categories          |
| S43 | [7 Best Mac Notch Apps in 2026][S43]                    | Notchable            | Task capture and focus positioning               |
| S44 | [Best Notch Apps for Mac in 2026: 8 compared][S44]      | FunNotch             | Open-source and file-shelf candidates            |
| S45 | [Best Notch App for Mac: Seam and alternatives][S45]    | Seam                 | Voice-plus-utilities positioning                 |
| S46 | [Best MacBook Notch Apps: 9 compared][S46]              | Clean House          | System tools and decorative notch apps           |
| S47 | [Best Dynamic Island apps for Mac in 2026][S47]         | Meowdoro             | Recurring general-utility candidates             |
| S48 | [Best notch apps for Claude Code and Codex][S48]        | Halo                 | Agent monitoring versus answering prompts        |
| S50 | [Best Notch Apps for MacBook: 8 picks][S50]             | Koi                  | Voice assistants and capture overlap             |
| S52 | [Compare Mac notch apps][S52]                           | MicroNotch           | Offline dictation and coding-session positioning |
| S53 | [Best MacBook Notch Apps & Dynamic Island for Mac][S53] | Avocado              | Teleprompter specialist lead                     |
| S54 | [Boring Notch vs NotchNook vs Alcove][S54]              | Meowdoro             | General-utility cross-check leads                |
| S55 | [NotchNook vs Alcove vs Boring Notch vs NotchOne][S55]  | NotchOne             | General utilities converging with agents         |
| S56 | [Alcove vs NotchNook][S56]                              | NotchOwl             | Live activities versus toolkit framing           |
| S57 | [The best Mac notch apps, sorted by purpose][S57]       | notchman             | Category framing                                 |
| S58 | [Best Mac notch apps: Dynamic Island apps][S58]         | Halo                 | Agent-specialist and general-toolbox distinction |
| S60 | [NotchNook vs Alcove][S60]                              | NotchBay             | File shelf versus live-activity framing          |

### Repository metadata sources

All six endpoints were read directly on December 17, 2026. They supplied stars, forks,
creation/push dates, archived status, and GitHub's detected license identifier. A detected
repository license does not override separate asset-license terms.

- [M01 — Boring Notch repository metadata][M01]
- [M02 — Coucou repository metadata][M02]
- [M03 — Atoll repository metadata][M03]
- [M04 — NotchDrop repository metadata][M04]
- [M05 — Whytap repository metadata][M05]
- [M06 — Gobbl repository metadata][M06]

[S01]: https://github.com/TheBoredTeam/boring.notch
[S02]: https://lo.cafe/notchnook/
[S03]: https://www.theverge.com/2024/7/21/24202914/notchnook-mac-app-dynamic-island-iphone
[S04]: https://github.com/Louis-CFM/coucou
[S05]: https://github.com/Ebullioscopic/Atoll
[S06]: https://tryalcove.com/
[S07]: https://getdroppy.app/
[S08]: https://macbartender.com/pro/
[S09]: https://getdroppy.app/features
[S10]: https://getdroppy.app/features/agents
[S11]: https://getdroppy.app/features/voice-transcribe
[S12]: https://getdroppy.app/features/element-capture
[S13]: https://vibeisland.app/
[S14]: https://whytap.ai/
[S15]: https://koiscribe.com/
[S16]: https://notchcenter.com/
[S17]: https://notchbuild.com/
[S18]: https://wisprflow.ai/vibe-coding
[S19]: https://superwhisper.com/docs/common-issues/context
[S20]: https://cleanshot.com/
[S21]: https://screenpi.pe/
[S22]: https://www.raycast.com/
[S23]: https://manual.raycast.com/ai/dictation
[S24]: https://www.raycast.com/changelog/macos/2-11
[S25]: https://manual.raycast.com/ai/screen-awareness
[S26]: https://manual.raycast.com/ai/model-context-protocol
[S27]: https://www.raycast.com/agents
[S28]: https://notchone.app/
[S29]: https://raw.githubusercontent.com/Louis-CFM/coucou/main/README.md
[S30]: https://api.github.com/repos/Ebullioscopic/Atoll/readme
[S31]: https://github.com/Lakr233/NotchDrop
[S32]: https://github.com/AbsoluteMode/whytap
[S33]: https://getseam.app/
[S34]: https://gobbl.xeve.io/
[S35]: https://www.notchclippy.com/
[S36]: https://dictera.app/
[S37]: https://koiscribe.com/notch
[S38]: https://www.notchowl.com/blog/best-notch-apps-for-mac
[S39]: https://notchone.app/blog/best-macbook-notch-apps
[S40]: https://www.notchstar.com/guides/best-mac-notch-apps
[S41]: https://favtray.com/blog/dynamic-island-for-mac-notch-apps
[S42]: https://papanudge.com/blog/best-notch-apps-for-mac
[S43]: https://notchable.com/blog/best-mac-notch-apps-2026
[S44]: https://funnotch.xyz/best-mac-notch-apps
[S45]: https://getseam.app/blog/best-mac-notch-apps-2026
[S46]: http://cleanhousemac.com/guides/macbook-notch-apps
[S47]: https://meowdoro.com/guides/best-dynamic-island-apps-mac.html
[S48]: https://halo-mac.com/guides/best-notch-apps-claude-code
[S49]: https://github.com/hyderay/notch
[S50]: https://koiscribe.com/best/notch-apps-mac
[S51]: https://github.com/FrigadeHQ/yap
[S52]: https://micronotch.app/comparison
[S53]: https://avocadonotch.com/blog/macbook-notch-apps
[S54]: https://meowdoro.com/guides/boring-notch-vs-notchnook-vs-alcove.html
[S55]: https://notchone.app/blog/notchnook-vs-alcove-vs-boring-notch
[S56]: https://www.notchowl.com/blog/alcove-vs-notchnook
[S57]: https://notchman.com/blog/best-mac-notch-apps
[S58]: https://halo-mac.com/guides/best-dynamic-island-apps-mac
[S59]: https://getnotchnook.com/
[S60]: https://notchbay.com/blog/alcove-vs-notchnook
[S61]: https://9to5mac.com/2026/05/12/bartender-pro-makes-the-macbook-notch-more-useful-with-widgets-files-clipboard-more
[S62]: https://9to5mac.com/2021/10/28/third-party-apps-to-hide-the-new-macbook-pros-notch-are-here/
[S63]: https://wisprflow.ai/post/vibe-coding-supercharged
[S64]: https://wisprflow.ai/post/file-tagging-in-cursor
[S65]: https://docs.wisprflow.ai/articles/6434410694-use-flow-with-cursor-vs-code-and-other-ides
[S66]: https://superwhisper.com/docs/modes/built-in
[S67]: https://www.raycast.com/changelog/macos/2-13
[S68]: https://www.raycast.com/changelog/macos/2-15
[S69]: https://www.raycast.com/guides/how-to-dictate-on-mac
[S70]: https://www.raycast.com/changelog
[S71]: https://github.com/xeveio/gobbl
[M01]: https://api.github.com/repos/TheBoredTeam/boring.notch
[M02]: https://api.github.com/repos/Louis-CFM/coucou
[M03]: https://api.github.com/repos/Ebullioscopic/Atoll
[M04]: https://api.github.com/repos/Lakr233/NotchDrop
[M05]: https://api.github.com/repos/AbsoluteMode/whytap
[M06]: https://api.github.com/repos/xeveio/gobbl
