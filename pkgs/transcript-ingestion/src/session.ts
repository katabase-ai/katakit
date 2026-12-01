import { EventLogPlugin, makeKatakit, type WithEager } from '@katakit/core';
import type { Observable } from 'rxjs';
import { attachTranscriptAssembly, type TranscriptAssemblyOptions } from './assembly';
import type { TranscriptWarning } from './admission';
import type {
  AudioSource,
  TranscriptIngestionEvent,
  TranscriptIngestionInput,
  Turn,
  Utterance,
  Word,
} from './events';
import { makeTranscriptIngestionPlugin } from './plugin';

/**
 * Own an in-memory ingestion runtime and optional explicitly selected assembly policy.
 * Adapters can receive callbacks directly. The host owns capture and must stop/drain it
 * before callbacks.onStop(), then close(). No legacy history conversion is performed.
 * close() releases policy resources and ignores late callbacks, not core's retained log.
 */
export const createTranscriptSession = ({
  initialEvents = [],
  assembly,
  onWarning,
}: {
  initialEvents?: readonly TranscriptIngestionEvent[];
  assembly?: TranscriptAssemblyOptions;
  onWarning?: (warning: TranscriptWarning) => void;
} = {}) => {
  const Transcript = makeTranscriptIngestionPlugin({ onWarning });
  const kit = makeKatakit({
    existingEvents: [...initialEvents],
    plugins: [Transcript.configure({})],
  }).start();
  const methods = kit.getMethods(Transcript);
  const views = kit.getObservables(Transcript);
  const events$ = kit.getObservables(EventLogPlugin).events$ as WithEager<
    Observable<TranscriptIngestionEvent>
  >;
  const policy = assembly
    ? attachTranscriptAssembly({ ...views, ingest: methods.ingest }, assembly)
    : undefined;
  let closed = false;
  const accept = (event: TranscriptIngestionInput) => {
    if (!closed) methods.ingest(event);
  };
  const flush = () => {
    if (!closed) policy?.flush();
  };
  return {
    methods,
    views,
    events$,
    callbacks: {
      onAudioSource: (audioSource: AudioSource) =>
        accept({ type: 'audioSourceAdded', audioSource }),
      onWordAdded: (word: Word) => accept({ type: 'wordAdded', word }),
      onWordUpdated: (word: Word) => accept({ type: 'wordUpdated', word }),
      onWordFinalized: (word: Word) => accept({ type: 'wordFinalized', word }),
      onUtteranceAdded: (utterance: Utterance) => accept({ type: 'utteranceAdded', utterance }),
      onUtteranceUpdated: (utterance: Utterance) => accept({ type: 'utteranceUpdated', utterance }),
      onUtteranceFinalized: (utterance: Utterance) =>
        accept({ type: 'utteranceFinalized', utterance }),
      onTurnAdded: (turn: Turn) => accept({ type: 'turnAdded', turn }),
      onTurnUpdated: (turn: Turn) => accept({ type: 'turnUpdated', turn }),
      onTurnFinalized: (turn: Turn) => accept({ type: 'turnFinalized', turn }),
      onStop: flush,
    },
    flush,
    close: () => {
      closed = true;
      policy?.close();
    },
  };
};
