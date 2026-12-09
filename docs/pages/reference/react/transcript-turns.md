# TranscriptTurns

`TranscriptTurns` from `@katakit/react` displays completed conversation turns,
the current turn, and provisional recognition text from host-supplied data.

## Preview

![Two completed turns, a current turn, and provisional text in the dark transcript panel.](/widgets/transcript-turns.png)

The preview uses sample text and audio offsets. In the local docs viewer, change
the ordering, show durations, or switch to an empty transcript. Current and
provisional labels make the different kinds of text explicit.

## Use TranscriptTurns

```tsx
import { TranscriptTurns } from '@katakit/react';

<TranscriptTurns
  completedTurns={[{ id: 'first', text: 'Hello.', startMs: 1000, endMs: 1800 }]}
  currentTurn={{ text: 'A finalized segment still in progress', startMs: 2200 }}
  provisionalText="Revisable recognition draft"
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

`startMs` and `endMs` are optional audio offsets. If there is no trustworthy timing,
omit them. By default starting timestamps appear when supplied; `showTimestamps={false}`
hides them. `showDuration` defaults to false; when enabled, the widget computes
`endMs - startMs` only when both endpoints exist and are valid. This elapsed interval
can include pauses between segments; it is not speaking time. `formatTime` overrides
starting-time formatting and can return `undefined` to hide a time. It receives
`undefined` for an untimed turn, so callers can explicitly label missing times.

`emptyMessage` replaces “No turns yet.” when all content inputs are empty.
`currentLabel` and `provisionalLabel` add optional status text beneath those entries.

## Presentation and accessibility

The widget bundles its styles in a shadow root and uses a fixed dark palette.
The host supplies the surrounding layout and any visible heading. `label` sets the
accessible name of the transcript region; its default is “Transcript”.

Only newly appended completed turns are politely announced. Mounting an existing
transcript and revising draft text do not repeatedly announce it.

## Ownership and lifecycle

The host supplies plain data and owns recognition, storage, and runtime lifetime.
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

`running` is the host's started Katakit instance, with `ingestion` configured as a
plugin. The adapter subscribes to the plugin's completed, pending, and provisional
projections and renders the same widget. It releases its view subscriptions on unmount;
it does not start or stop the runtime, capture audio, or own the microphone. For
recognition input and session lifetime, see the
[transcript-ingestion reference](../plugins/transcript-ingestion.md).
