# Transcript turns

`TranscriptTurns` from `@katakit/react` is an embeddable DevTools-style view of a
conversation transcript. Its input is plain data; it does not require a Katakit runtime,
event log, microphone, or recognition provider. The host owns those inputs and the
surrounding layout, while the widget bundles its own styles in a shadow root.

## Render plain data

```tsx
import { TranscriptTurns } from '@katakit/react';

<TranscriptTurns
  completedTurns={[{ id: 'first', text: 'Hello.', startMs: 1000, endMs: 1800 }]}
  currentTurn={{ text: 'A finalized utterance still in progress', startMs: 2200 }}
  provisionalText="Revisable recognition draft"
  order="oldest-first"
  layout="full"
  showDuration
/>;
```

Supply completed turns in chronological order, each with a stable ID. The default
presentation is a compact scrolling view, newest first; numbers still follow
chronological order. The full layout grows with its contents. A current turn contains
finalized utterances that have not yet become a completed turn. Provisional text can
change on every recognition update; it appears separately and has no turn number.
Only newly completed turns are politely announced; mounting an existing transcript
and revising draft text do not repeatedly announce it.

`startMs` and `endMs` are optional audio offsets. If there is no trustworthy timing,
omit them. By default starting timestamps appear when supplied; `showTimestamps={false}`
hides them. `showDuration` defaults to false; when enabled, the widget computes
`endMs - startMs` only when both endpoints exist and are valid. This elapsed interval
can include pauses between utterances; it is not speaking time. `formatTime` overrides
starting-time formatting and can return `undefined` to hide a time. It receives
`undefined` for an untimed turn, so callers can explicitly label missing times.

The widget also accepts `label` for its accessible name, `emptyMessage` when there
is no transcript, and `currentLabel` and `provisionalLabel` for optional status text.
The host should supply its own heading outside the widget.

## Bind transcript ingestion

If the application uses `@katakit/transcript-ingestion`, import the optional adapter
from `@katakit/react/transcript-ingestion`:

```tsx
import { TranscriptTurnsFromIngestion } from '@katakit/react/transcript-ingestion';

<TranscriptTurnsFromIngestion runtime={running} plugin={ingestion} />;
```

`running` is the host's started Katakit instance, with `ingestion` configured as a
plugin. The adapter subscribes to the plugin's completed, pending, and provisional
projections and renders the same widget. It releases its view subscriptions on unmount;
it does not start or stop the runtime, capture audio, or own the microphone. For
recognition input and session lifetime, see the
[transcript-ingestion reference](../plugins/transcript-ingestion.md).
