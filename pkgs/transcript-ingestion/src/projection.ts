import type { AudioSource, TranscriptIngestionInput, Turn, Utterance, Word } from './events';

/** Status belongs to the projection; updates cannot independently rewrite it. */
export type TranscriptUnitState<T> = {
  value: T;
  status: 'provisional' | 'final';
};

/** Replay-derived transcript content, indexed by IDs unique within each unit type. */
export type TranscriptState = {
  audioSources: ReadonlyMap<string, AudioSource>;
  words: ReadonlyMap<string, TranscriptUnitState<Word>>;
  utterances: ReadonlyMap<string, TranscriptUnitState<Utterance>>;
  turns: ReadonlyMap<string, TranscriptUnitState<Turn>>;
};

export const emptyTranscript = (): TranscriptState => ({
  audioSources: new Map(),
  words: new Map(),
  utterances: new Map(),
  turns: new Map(),
});

const update = <T extends { id: string }>(
  units: ReadonlyMap<string, TranscriptUnitState<T>>,
  value: T,
  finalized: boolean
): ReadonlyMap<string, TranscriptUnitState<T>> =>
  new Map(units).set(value.id, {
    value,
    status: finalized || units.get(value.id)?.status === 'final' ? 'final' : 'provisional',
  });

/** Apply an already accepted event. No clocks, warnings, IDs, or live policies run here. */
export const projectTranscript = (
  state: TranscriptState,
  event: TranscriptIngestionInput
): TranscriptState => {
  switch (event.type) {
    case 'audioSourceAdded':
      return {
        ...state,
        audioSources: new Map(state.audioSources).set(event.audioSource.id, event.audioSource),
      };
    case 'wordAdded':
    case 'wordUpdated':
    case 'wordFinalized':
      return { ...state, words: update(state.words, event.word, event.type === 'wordFinalized') };
    case 'utteranceAdded':
    case 'utteranceUpdated':
    case 'utteranceFinalized':
      return {
        ...state,
        utterances: update(state.utterances, event.utterance, event.type === 'utteranceFinalized'),
      };
    case 'turnAdded':
    case 'turnUpdated':
    case 'turnFinalized':
      return { ...state, turns: update(state.turns, event.turn, event.type === 'turnFinalized') };
  }
};

/** Resolve an utterance's text from its single chosen authority. */
export const utteranceText = (state: TranscriptState, utterance: Utterance): string =>
  utterance.content.kind === 'text'
    ? utterance.content.text
    : utterance.content.wordIds
        .map(id => {
          const word = state.words.get(id);
          if (!word) throw new Error(`Unknown word: ${id}`);
          return word.value.text;
        })
        .join(utterance.content.separator ?? '');

/** Resolve a turn's text, including corrections to its composed descendants. */
export const turnText = (state: TranscriptState, turn: Turn): string =>
  turn.content.kind === 'text'
    ? turn.content.text
    : turn.content.utteranceIds
        .map(id => {
          const utterance = state.utterances.get(id);
          if (!utterance) throw new Error(`Unknown utterance: ${id}`);
          return utteranceText(state, utterance.value);
        })
        .join(turn.content.separator ?? '');
