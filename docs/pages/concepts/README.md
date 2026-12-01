# Concepts

Concepts explains the vocabulary shared by Katakit's packages. Start with the speech being
represented, then how recognition supplies evidence about it:

- [Conversations and transcripts](conversations-and-transcripts.md): words, utterances, turns, speakers,
  and the relationships between them.
- [Speech recognition](speech-recognition.md): sources, adapters, models, callback evidence,
  provisional and finalized text, timing, and configuration-dependent capabilities.

For a step-by-step application, follow the [Tutorial](../tutorial/README.md). For event and
projection design, see [Event Sourcing](../event-sourcing/README.md).

## Package references

- [@katakit/transcription](../reference/transcription.md) documents recognition configuration,
  the current capability table, callbacks, and resource lifecycle.
- [@katakit/transcript-ingestion](../reference/plugins/transcript-ingestion.md) documents the
  events, methods, and projections that connect supplied text to Katakit's event log.

The reference pages describe how the current APIs map to these concepts. A domain definition
does not by itself mean a particular recognizer or plugin implements that capability.
