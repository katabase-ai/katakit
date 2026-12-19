# useTranscriberListeners

`useTranscriberListeners(transcriber, handlers)` from
`@katakit/transcription/react` subscribes to a transcriber's emitter for the
component's lifetime. Put it in the component that consumes recognition
results, rather than making a [microphone owner](use-microphone.md) depend on
one application runtime.

```tsx
import type { MoonshineEvents } from '@katakit/transcription/adapters/moonshine';
import { useTranscriber, useTranscriberListeners } from '@katakit/transcription/react';

function RecognitionResults({
  transcriber,
}: {
  transcriber: ReturnType<typeof useTranscriber<MoonshineEvents>>;
}) {
  useTranscriberListeners(transcriber, {
    segment: ({ text }) => console.log('Final:', text),
    provisionalSegment: ({ text }) => console.log('Preview:', text),
  });
  return null;
}
```

The hook waits if `transcriber.emitter` is `null`, then subscribes to its
events and removes its listener on cleanup. Handler values may change without
replacing the emitter. Provider-specific notifications are transient; they
are not recorded Katakit events. Unmount a listener before stopping or
replacing its receiving runtime so late notifications do not target the wrong
session. The [ingestion connection](../plugins/transcript-ingestion.md#connect-recognized-text)
shows how to admit results as recorded segments. To create the transcriber
itself, see [`useTranscriber`](use-transcriber.md).
