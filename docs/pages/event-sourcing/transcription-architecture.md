# Transcription architecture (design draft)

This document describes a proposed end-to-end architecture, **not an implemented ingestion API**. It builds on
[Conversations and transcripts](../concepts/conversations-and-transcripts.md) and
[Speech recognition](../concepts/speech-recognition.md), brought forward from the
[closed transcription PR #149](https://github.com/katabase-ai/katakit/pull/149). It records the outcome of the December 1 discussion
about utterances, words, transcript chunks, windows, and turns, then separates what was agreed from
questions that need model evidence or an explicit decision before implementation.

The intended reader is someone designing a recognizer adapter, a transcript-owning
Katakit application, or a demo that shows when its input becomes usable. The current
package APIs are described in [transcription](../reference/transcription.md) and
[transcript ingestion](../reference/plugins/transcript-ingestion.md). Transcription now
exposes additive `onUtterance` and `onTurn` callback slots alongside required `onFinal`,
but the shipped Moonshine and Whisper adapters emit utterances only. The ingestion
plugin still owns its delivery-time turn timer; it does not ingest these new callbacks.

## Goal and boundary

An application should be able to use different recognition implementations without
mistaking a model-emitted utterance or audio-processing block for a word, a
speaker-specific transcript chunk, a speaker's turn, or an acoustic
pause. It should retain the original evidence needed to reconstruct accepted
transcript content, then expose useful derived views at the granularity its input
actually supports. Where the input lacks evidence, the API must not promise
information it cannot establish.

The general contract is about **meaning and provenance**, not making every model
produce identical-quality words, timing, diarization, or turns. Initial examples
should test the contract against the shipped Moonshine and Whisper adapters and at
least one concrete configuration with different output behavior before expanding it.

## Four places for logic

1. **Model/provider:** Emits utterances, its units of recognized speech. It may also
   expose mutable text,
   completed lines, word timing, voice activity, diarization, or endpoint decisions;
   which of these exist depends on the actual configuration and adapter. Do not
   assume that a provider's internal token or audio-processing block is a
   speaker-specific transcript chunk.
2. **Adapter:** Converts provider output to source-neutral callbacks, retaining
   identities, source timing, known speaker attribution, and provenance. If it fills
   a missing capability, such as turn endpointing, it identifies the rule and owns
   any live timers or audio resources. The adapter has no Katakit runtime dependency.
   It should not infer acoustic silence from a delay between buffered callbacks.
3. **Pure derivation utilities:** Transform recorded utterances or observables into
   application-facing views. Text-only segmentation can produce useful words without
   inventing word timestamps. Independently configured word/time windows belong here
   when their boundaries are wholly derived from recorded facts. A transcript
   chunk requires a speaker-specific segmentation rule; do not claim that a
   fixed word-count window or a raw audio block establishes one.
4. **Optional plugin:** Bridges adapter callbacks into an event-sourced application,
   defines any agreed recorded event types and thin methods, and offers convenience
   projections. It does not load a model, own microphone permission, decide an
   endpoint, or maintain a second writable transcript. An application can use the
   adapter and utilities without this plugin.

The application owns audio sources and capture lifecycle, admission and duplicate
policy, storage, and the choice of which utterances and other evidence to accept
as its authority.
Changing models does not automatically give two sources a shared clock or turn policy.

## Candidate information flow

```text
Audio → model → adapter → application → event log → projections
                               │                         ├→ UI (display)
                               │                         └→ effects (react)
                               └→ provisional text → UI (live preview)
```

The application decides which adapter output to record as **events**, such as a
finalized utterance or a turn-ending decision. It can discard duplicate results.
Projections derive views, such as words or a transcript, from the event log;
effects and UI consume those views in different ways. Provisional text can be
shown without recording it. Arrows show data flowing from left to right;
branches show separate consumers, not additional stages.

| Input or output                                                  | Candidate authority                                | Why                                                                                                                                                               |
| ---------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Finalized utterance, including its identity and known audio span | Recorded observation                               | Model output is not reproducible by replaying the application; its unit may be word-length, line-length, or an audio block.                                       |
| Mutable provisional recognition                                  | Live adapter/UI state by default                   | It may be replaced, and most applications do not need every draft in durable history. Record it only if restoring drafts is an actual product requirement.        |
| Text-only word list                                              | Projection                                         | Split finalized text with a documented, replaceable rule; no word-level audio timing or speaker identity is implied.                                              |
| Word timestamps or separately emitted word hypotheses            | **Unresolved; see below**                          | They may be new model evidence, not derivable from a longer text unit. Do not discard or fabricate them to fit a text-only projection.                            |
| Speaker-specific transcript chunk                                | Projection only if supported by recorded evidence  | It needs a segmentation rule and attribution; a model output block or a word-count window alone does not supply either.                                           |
| Turn endpoint decision                                           | Recorded fact when accepted                        | An observed acoustic gap, speaker change, native endpoint, or explicit stop adds information beyond a text list. Preserve the policy and source of that decision. |
| Configurable windows of words/time                               | Projection when fully derived                      | Different consumers may need different windows; a utility factory is preferable to a fixed list of plugin settings.                                               |
| Boundary triggered by independent VAD or other live evidence     | Recorded fact if the boundary matters after replay | Re-running a detector during replay would change results or restart live resources.                                                                               |

The first version of a transcript-chunk or turn view must not claim to split a single
long utterance across speakers or turns unless the adapter also provides enough text/audio alignment
or independent boundaries to locate those splits. In a ten-second block containing
two speakers, the block's start/end timestamps alone are insufficient. Overlapping
speakers also prevent a single global pending-text buffer from being a general
multi-speaker turn model.

## Concrete cases that test the design

- **Moonshine streaming:** the current adapter reports provisional line text and
  completed SDK lines with line start/duration through `onUtterance` and `onFinal`.
  A completed line is recognized
  text, not a native conversation endpoint. A live endpoint policy needs separate
  evidence or must be explicitly described as a heuristic.
- **Whisper chunked:** the current adapter reports final text per roughly ten-second
  PCM chunk, plus a partial tail on stop, through `onUtterance` and `onFinal`.
  Its timestamps mark the input block, not
  aligned words. A block can cut a phrase or contain more than one turn. Callback
  arrival delays are not evidence of silence inside the block.
  Neither shipped adapter currently emits `onTurn`; the callback represents a
  supported boundary for a future or custom engine, not an endpoint guarantee.
- **A provider with native word alignment and endpointing:** preserve the provider's
  word timing and endpoint decisions as distinct evidence if they cannot be derived
  from selected utterances. Test how corrections to text/timing are identified and
  whether the provider can emit both line and word results that disagree.
- **One recording, two recognizers:** source identity refers to the audio, not to the
  recognizer; the application must select or distinguish hypotheses instead of
  concatenating both as if they were consecutive speech.

These cases are contract tests to design, not proof that any unshipped model or mode
already works. Model cards should identify the exact provider/configuration, what
the adapter actually exposes, whether a capability is native or derived, and what
remains unverified.

## Replay, lifetime, and migration

Projections must rebuild the same accepted transcript and turn IDs from the same
recorded history. Replay must not call a model, regenerate IDs, restart endpoint
timers, reacquire audio, or create replacement facts. A live adapter owns its timer
from activation through close; an application stops capture, drains final results,
accepts any final boundary, then releases the adapter and calls `running.stop()`
once to finalize plugin-owned transcript content and release runtime-owned
resources. Plugin-owned cleanup runs in reverse registration order.

The present ingestion plugin uses a **delivery-time silence timer** and creates a
turn on timeout or runtime shutdown via `running.stop()`. Several demos and starters
rely on that behavior. The present transcription demo clears provisional text when
recognition drains; it does not treat source changes or audio-offset gaps as turn
boundaries. That is an implementation fact, not proof of acoustic endpointing.
A package change must inventory those consumers, preserve existing histories or
provide an explicit migration policy, and keep package, demo, and documentation
changes reviewable separately. A first implementation should not silently
reinterpret existing `utteranceAdded` or `conversationTurnAdded` histories under
a new event meaning.

## Decisions needed before ingestion or migration work

1. **How are speaker-specific transcript chunks formed when an utterance spans
   speakers or turns?** The domain terminology is now settled: utterance means a
   model-emitted unit; transcript chunk means a segmented stretch attributed to
   one speaker. A model output block may include several such chunks, but its
   text and block-level timing cannot locate them. One option is to expose no
   transcript chunks for that configuration until alignment and speaker evidence
   are available; another is to expose estimated chunks with their derivation and
   uncertainty explicit. **Recommendation:** start with no unsupported chunk
   boundaries, then assess concrete models and use cases before adding estimates.
2. **Which model observations become facts when a provider emits both words and
   longer units?** Recording both as independent transcript text duplicates speech;
   choosing only the longer unit may throw away word timing or corrections.
   **Recommendation:** select one canonical text hypothesis per application input
   while preserving independently valuable timing/endpoint evidence with clear
   associations. Specify revision/identity rules using a real provider trace.
3. **Which turn evidence does the first adapter actually support?** Native endpoint,
   VAD over audio, speaker change, explicit stop, and elapsed time between delivered
   callbacks establish different claims. **Recommendation:** start with boundaries
   the adapter can substantiate and label a delivery-time timeout as a fallback
   heuristic, never as detected acoustic silence. Do not promise accurate turn
   boundaries inside Whisper chunks without additional signals.
4. **How are time and identity represented across sources?** The current package
   reports source-relative milliseconds; standup favored absolute timestamps for
   self-contained events. Either choice needs a reliable origin, or the absolute
   time would be invented. **Recommendation:** keep source identity and known
   source-relative audio offsets, add a recorded wall-clock origin only when
   measured and needed, and distinguish event-recording time from audio time.
5. **How does the existing plugin contract transition?** Other consumers depend
   on its timer and shutdown finalization. **Recommendation:** specify a bounded
   compatibility period and migrate named consumers with replay and shutdown tests before
   removing that behavior. Do not make the plugin appear thin merely by moving
   the same delivery timer into a generic adapter without improving its semantics.

Resolve these questions before connecting callback output to ingestion or updating
gallery demos. The additive Transcription callback increment does not promise that
all models support words, turn endings, or diarization.
