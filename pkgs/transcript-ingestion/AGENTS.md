# Transcript ingestion

This plugin records source-neutral word, utterance, and turn lifecycle snapshots.
Recognition, raw audio, permissions, model loading, and diarization adapters stay outside it.

- Preserve supplied IDs, speaker identity, text, and audio offsets; leave unknown values absent.
  Producers scope provider IDs. Admission ignores identical retransmissions and rejects conflicting Added snapshots.
- Derive all transcript content from core's built-in log. Replay never starts timers, generates
  IDs, calls recognition, or repeats correction warnings.
- Assembly is explicitly attached: acoustic word gaps establish utterances; delivery-time
  inactivity groups turns. Source/speaker changes split groups. Do not equate delivery timing
  or processing chunks with speech boundaries.
- The host owns capture and drains it before flush/close. Session close releases assembly
  resources and rejects late callbacks; it does not dispose core's retained log or raw methods.
