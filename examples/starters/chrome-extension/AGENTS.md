# Chrome extension starter

This is a copyable Manifest V3 starter, not a general browser application. Follow the
[starter checklist](../README.md) and this starter's [README](README.md) for exact copy,
build, manual verification, and known limitations.

- Keep tab capture in the background/offscreen flow. Create the offscreen document before
  requesting a tab stream ID; redeem that short-lived ID before loading the recognizer.
  Do not move microphone permission prompts into the offscreen document: the visible
  permission tab handles them. Denied microphone access must leave tab-only capture usable.
- Keep the extension's host and CSP permissions limited to capabilities it uses. The
  offscreen document consumes Chrome tab audio without document COOP/COEP; do not copy
  the web starter's isolation headers into the extension manifest. When changing the
  Moonshine runtime, check the MV3 CSP rewrite and its tests rather than assuming a
  normal web build can run under the extension policy.
- Stop tab/mic capture, drain the recognizer, and deliver the final segment before
  closing the offscreen document. The panel can close while capture continues;
  reopening it must recover session status and segments from `chrome.storage.session`.
  Clearing the transcript must not race with queued storage writes.
- After a change to capture, permissions, runtime assets, or storage, run focused
  starter tests and `pnpm templates:copy-check chrome-extension`. Separately check
  the affected behavior in an unpacked Chrome extension and report what was not
  exercised; copied builds and fake segments do not verify live tab or mic audio.
