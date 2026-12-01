import type { TranscriptIngestionInput } from '@katakit/transcript-ingestion';
import type { TranscriptCallbacks } from './types';

/** Private worker transport; public adapters expose the individual domain callbacks. */
export type TranscriptEvidence = Exclude<TranscriptIngestionInput, { type: 'audioSourceAdded' }>;

export const evidenceCallbacks = (
  send: (event: TranscriptEvidence) => void
): Omit<TranscriptCallbacks, 'onAudioSource'> => ({
  onWordAdded: word => send({ type: 'wordAdded', word }),
  onWordUpdated: word => send({ type: 'wordUpdated', word }),
  onWordFinalized: word => send({ type: 'wordFinalized', word }),
  onUtteranceAdded: utterance => send({ type: 'utteranceAdded', utterance }),
  onUtteranceUpdated: utterance => send({ type: 'utteranceUpdated', utterance }),
  onUtteranceFinalized: utterance => send({ type: 'utteranceFinalized', utterance }),
  onTurnAdded: turn => send({ type: 'turnAdded', turn }),
  onTurnUpdated: turn => send({ type: 'turnUpdated', turn }),
  onTurnFinalized: turn => send({ type: 'turnFinalized', turn }),
});

export const deliverEvidence = (callbacks: TranscriptCallbacks, event: TranscriptEvidence) => {
  switch (event.type) {
    case 'wordAdded':
      return callbacks.onWordAdded?.(event.word);
    case 'wordUpdated':
      return callbacks.onWordUpdated?.(event.word);
    case 'wordFinalized':
      return callbacks.onWordFinalized?.(event.word);
    case 'utteranceAdded':
      return callbacks.onUtteranceAdded?.(event.utterance);
    case 'utteranceUpdated':
      return callbacks.onUtteranceUpdated?.(event.utterance);
    case 'utteranceFinalized':
      return callbacks.onUtteranceFinalized?.(event.utterance);
    case 'turnAdded':
      return callbacks.onTurnAdded?.(event.turn);
    case 'turnUpdated':
      return callbacks.onTurnUpdated?.(event.turn);
    case 'turnFinalized':
      return callbacks.onTurnFinalized?.(event.turn);
  }
};
