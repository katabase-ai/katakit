---
documentationMaturity:
  level: reviewed
featureMaturity:
  level: experimental
---

# TranscriptTurns

`TranscriptTurns` from `@katakit/react` displays completed conversation turns,
the current turn, and provisional recognition text from data supplied by the integration layer.

![One completed turn, a current turn, and provisional text in the transcript panel.](/widgets/transcript-turns.png)

The preview uses sample text and audio offsets. In the local docs viewer, choose
an empty, short (3 lines), medium (12 lines), or long (50 lines) transcript; change
the ordering; or toggle indices, start times, durations, and participant names
independently. The
nonempty scenarios count the current and provisional rows, with provisional text
in italics. Set a maximum number of displayed rows to inspect a shorter window.

## Use TranscriptTurns

```tsx
import { TranscriptTurns } from '@katakit/react';

<TranscriptTurns
  completedTurns={[
    { id: 'first', text: 'Hello.', participantName: 'Alex', startMs: 1000, endMs: 1800 },
  ]}
  currentTurn={{
    text: 'A finalized segment still in progress',
    participantName: 'Morgan',
    startMs: 2200,
  }}
  provisionalText="Revisable recognition draft"
  provisionalParticipantName="Morgan"
  showParticipants
/>;
```

Supply completed turns in chronological order, each with a stable ID. The default
ordering does not change that input contract. A current turn contains finalized
segments that have not yet become a completed turn. Provisional text can change on
every recognition update; it appears separately and has no turn number.

## Configuration

The default presentation is a compact scrolling view, newest first; numbers still
follow chronological order. Use `order="oldest-first"` to read from the beginning,
and `layout="full"` to let the panel grow with its contents.

`showIndices={false}` hides the turn-number column; it defaults to true. Hiding
indices does not change the input order or how turns are numbered.

Pass optional `participantName` values on completed and current turns, and
`provisionalParticipantName` for draft text. Set `showParticipants` to display
them in an aligned column; it defaults to false, and unknown names leave empty
cells. Names come from the integration layer, not the widget. The ingestion adapter cannot
infer completed-turn names because ingestion turns do not retain speakers.

Set `maxRows` to a nonnegative integer to render at most that many of the newest
rows, counting current and provisional text. The default shows every row. The
selection is made before `order` changes display order, so `order="oldest-first"`
still shows the latest rows in chronological order. Original turn numbers and
live announcements from newly completed turns are unchanged. This limits rows,
not wrapped lines of text or the caller's data; `layout="compact"` independently
limits the panel height and scrolls its content.

`startMs` and `endMs` are optional audio offsets. If there is no trustworthy timing,
omit them. By default starting timestamps appear when supplied; `showTimestamps={false}`
hides them. `showDuration` defaults to false; when enabled, the widget computes
`endMs - startMs` only when both endpoints exist and are valid, displaying it in a
column after the start time and before the transcript text. This elapsed interval
can include pauses between segments; it is not speaking time. `formatTime` overrides
starting-time formatting and can return `undefined` to hide a time. It receives
`undefined` for an untimed turn, so callers can explicitly label missing times.

Rows share the same columns. Missing indices, start times, or durations leave
empty cells, keeping transcript text aligned; disabling a column removes it for
every row. Provisional text has no index or timing values.

`emptyMessage` replaces “No turns yet.” when all content inputs are empty.
`currentLabel` and `provisionalLabel` add optional status text beneath those entries.

## Presentation and accessibility

The widget bundles its styles in a shadow root and follows the integration layer's light or dark
color scheme. It uses the inherited `--color-ink`, `--color-ink-2`, `--color-muted`,
`--color-paper-2`, and `--color-rule` tokens when supplied, with built-in colors otherwise.
The integration layer supplies the surrounding layout and any visible heading. `label` sets the
accessible name of the transcript region; its default is “Transcript”.

Only newly appended completed turns are politely announced. Mounting an existing
transcript and revising draft text do not repeatedly announce it.

## Ownership and lifecycle

The integration layer supplies plain data and owns recognition, storage, and runtime lifetime.
Mounting the widget requires no Katakit runtime, event log, or microphone.
Unmounting releases the view without stopping application resources. See
[Developer widgets](../../developer-widgets.md) for the shared ownership model.

## Bind transcript ingestion

If the application uses `@katakit/transcript-ingestion`, import the optional adapter
from `@katakit/react/transcript-ingestion`:

```tsx
import { TranscriptTurnsFromIngestion } from '@katakit/react/transcript-ingestion';

<TranscriptTurnsFromIngestion runtime={running} plugin={ingestion} />;
```

`running` is the integration layer's started Katakit instance, with `ingestion` configured as a
plugin. The adapter subscribes to the plugin's completed, pending, and provisional
projections and renders the same widget. It releases its view subscriptions on unmount;
it does not start or stop the runtime, capture audio, or own the microphone. For
recognition input and session lifetime, see the
[transcript-ingestion reference](../plugins/transcript-ingestion.md).
