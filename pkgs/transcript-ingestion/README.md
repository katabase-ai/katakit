# @katakit/transcript-ingestion

Record words, utterances, turns, and audio-source metadata in Katakit's event log. Read current
snapshots or restore them from history. Recognition and audio capture stay with the host.

The `@katakit/transcript-ingestion/types` entry exports domain-only types for adapters,
without importing core or RxJS declarations.

```ts
import { createTranscriptSession } from '@katakit/transcript-ingestion';

const transcript = createTranscriptSession();
transcript.callbacks.onUtteranceFinalized({
  id: 'hello',
  content: { kind: 'text', text: 'Hello.' },
});
console.log(transcript.views.utterances$.get());
transcript.close();
```

Use `makeTranscriptIngestionPlugin()` inside an existing Katakit runtime. Assembly is opt-in:
`createTranscriptSession({ assembly: { wordGapMs: 500, turnDeliveryGapMs: 1400 } })`, or attach
`attachTranscriptAssembly` to that runtime. Stop and drain capture before flushing and closing.

See [Concepts](../../docs/pages/concepts/README.md) for vocabulary and the
[reference](../../docs/pages/reference/plugins/transcript-ingestion.md) for lifecycle events,
composition, admission, source timelines, assembly rules, and replay. The
[transcription utilities](../transcription/README.md) expose compatible evidence callbacks.
