# Transcript ingestion

This plugin accepts source-neutral text segments and assembles conversation turns.
Recognition, raw audio, permissions, model loading, and diarization adapters stay outside it.

- Preserve the supplied segment ID, speaker, text and audio timestamps. Source adaptation
  and retransmission deduplication belong to the producer.
- Derive provisional, pending and completed views from core's built-in log. Replay must
  not start a silence timer or generate new turn IDs.
- Producers signal boundaries with `completeTurn()`. Keep silence detection in the
  transcription adapters. The host drains its sources; runtime stop finalizes a pending turn.
