# Transcript cleanup

Dictate on-device, then run a remote language model on the
transcript with one of four prompts: Clean transcript, Message, Email, or Bullet points.
Write a Custom prompt to see how different instructions reshape the same words. The
original transcript remains visible; cleanup never silently sends text or replaces it.

The demo records accepted speech and model output as events. Replaying the history
restores the comparison without calling the model again. The model result needs human
review.

See [AGENTS.md](AGENTS.md) for setup, ownership, event design, and verification.
