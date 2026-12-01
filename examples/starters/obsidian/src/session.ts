import { createTranscriptSession, type AudioSource } from '@katakit/transcript-ingestion';

/** One view's history. Each deliberately recorded single-speaker clip is one contribution. */
export const createTextSession = () => {
  const session = createTranscriptSession();
  return {
    turns$: session.views.turns$,
    acceptRecognized(text: string, source: AudioSource) {
      if (!text.trim()) throw new Error('No speech recognized. Try a shorter recording.');
      session.callbacks.onAudioSource(source);
      // The user ends a contribution with Stop. Clip edges are not aligned speech boundaries.
      session.callbacks.onTurnFinalized({
        id: JSON.stringify([source.id, 'clip-turn']),
        content: { kind: 'text', text: text.trim() },
        audio: { audioSourceId: source.id },
      });
    },
    close: session.close,
  };
};
