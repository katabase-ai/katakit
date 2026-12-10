# Speech recognition

**Speech recognition** uses software to turn speech in audio into text. Some systems also report
when words were spoken, who spoke, or where stretches of speech began and ended. This output is
evidence about [conversations and transcripts](conversations-and-transcripts.md), not a guarantee
of accuracy.

## Sources

An **audio source** is a particular recording or live audio stream, such as an uploaded audio
file, the audio track of a video, a remote call's audio stream, or audio captured from a
microphone. Two separate recordings from the same microphone are different sources. Each
source has its own time reference: “five seconds” means five seconds from that source's
starting point.

An audio source is not a speaker: one recording or stream can contain several voices.

## Adapters

An **adapter** accepts audio, manages a recognition implementation, and reports transcription
evidence through callbacks: functions the application supplies to receive updates. Depending on
its capabilities, it can report provisional or finalized text, timing, speaker attribution, or
speech boundaries. The text stages are explained [below](#provisional-vs-finalized-text).

A source identifies which audio was interpreted; the adapter and its configuration describe
how it was interpreted. Two adapters can process the same audio, while one loaded adapter can
be reused for multiple inputs.

An adapter may expose only some of the underlying system's capabilities or derive additional
information using an identified rule. Here, **provider** means the underlying recognition
system, whether it runs locally or remotely.

The adapter's **contract** specifies what its output means and how consumers can use it,
including which information can change after delivery. Callback payloads need to identify what
an update concerns: which text it replaces or extends, which source and audio timeline it
describes, and which rule established a reported boundary. The contract must also explain how
corrections to text, timing, or speaker attribution are reported when supported.

Callbacks report this evidence directly; they do not require a separate recognition-result
entity. Applications choose how to consume or record it. The
[@katakit/transcript-ingestion reference](../reference/plugins/transcript-ingestion.md)
describes connecting supplied text to Katakit's event log.

## Models

A **model** is a trained computational component used to interpret audio. The adapter manages
the recognition implementation that uses it and turns its output into application-facing
updates. Some adapters expose a choice of model; others hide model selection. A model is
therefore configuration or implementation detail where applicable, rather than a required
standalone domain object.

## Utterances

An **utterance** is whatever unit of recognized speech a configured model emits. It
may be a word, a short line of text, or a longer stretch. An utterance's boundary
describes that model output, not necessarily a speaker change, a sentence, or the
end of someone's contribution. A model processing a long recording could emit an
utterance containing speech from more than one speaker. A model may emit provisional
updates before finalizing an utterance; [provisional vs finalized text](#provisional-vs-finalized-text)
explains that distinction. Its size does not establish a
[transcript-chunk](conversations-and-transcripts.md#transcript-chunks) or turn
boundary on its own.

## Processing chunks and tokens

The size of a model-emitted utterance can reflect how audio was processed rather than
a [transcript chunk](conversations-and-transcripts.md#transcript-chunks)
or turn.

For example, an adapter can process ten-second chunks of **audio** and return an
utterance for each block. An audio block might cut a speaker's transcript chunk in
half or include several speakers' turns. Audio-processing chunking is an
implementation detail; its boundaries do not automatically become speaker-specific
transcript chunks or conversational boundaries. A configurable window over words
is yet another view, not automatically a speech boundary.

Models may produce text as **tokens**: units used internally to represent text, such as parts
of words. A model can produce several tokens for one word. Token boundaries therefore do not
necessarily identify the [words](conversations-and-transcripts.md#words) in a transcript.

## Provisional vs finalized text

**Provisional text** is a draft interpretation that may change as more audio is processed.
**Finalized text** is text the adapter has committed: it declares the text ready for use beyond
the provisional draft stage. The adapter's contract must specify whether later corrections are
possible and, if so, how they are reported. Finality alone does not promise that text can never
be corrected.

For example, an adapter might provisionally report “we should leave today,” then commit
“we should leave tomorrow.” Finality tells a consumer how to treat that text under the adapter's
contract. It does not prove the transcription is correct.

Text finality, speaker attribution, timing, and speech boundaries are separate information:

- Finalizing an utterance does not establish that a transcript chunk or turn ended.
- Ending a transcript chunk does not establish that the speaker yielded their turn.
- Committing text does not necessarily commit its speaker labels or timestamps; that depends
  on the adapter's contract.

A transcript can therefore contain committed text while the speaker continues talking.

## Audio timing vs delivery timing

**Word-aligned timing** locates individual words in audio. **Audio-block timing** locates the audio
processed for an update, without necessarily identifying where its words occurred. Applications
must not present audio-block boundaries as word alignment or transcript-chunk boundaries.

Audio timestamps use the source's time reference, such as the beginning of a recording.
Processing the same audio again preserves its source identity and time reference, even with
a different adapter. A new recording or a reset of the audio time reference establishes a new
source. Times from different sources are not directly comparable unless there is an explicit
mapping between their timelines.

Delivery time is when an update reaches the application. The adapter or underlying system might
buffer audio, compute, or wait for a network response while speech continues. A gap between
delivered updates is therefore not evidence of acoustic silence.

## Configuration-dependent capabilities

Evaluate what the adapter exposes under the chosen configuration, including model and version
where applicable.
**Word segmentation** identifies individual words in the recognized text. It is distinct from
locating those words in audio or dividing speech into transcript chunks. Text recognition, word
segmentation, word timing, transcript-chunk boundaries, turn boundaries, and speaker attribution are
separate capabilities. An adapter need not supply all of them.

Capability descriptions should distinguish:

- **Provider-reported information**, supplied by the underlying recognition system.
- **Adapter-derived information**, added using an identified rule or policy.
- **Information not exposed** by the adapter, even if the provider could supply it.
- **Unverified capabilities**, for which support has not yet been established.

They should also state which text and metadata can change after delivery. Running a model
in a browser does not by itself establish any of these transcript capabilities. See the
[@katakit/transcription reference](../reference/transcription.md#configuration-and-output)
for the currently exposed configurations; a fuller capability comparison remains future work.
