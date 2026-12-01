/**
 * Admission decides whether incoming transcript evidence can enter the event log.
 * It validates and copies snapshots, checks references and lifecycle transitions,
 * ignores identical retransmissions, and rejects conflicting additions or updates
 * to unknown units. Corrections to finalized units produce a live warning.
 * The plugin runs these checks before recording live input; replay projects already
 * accepted events without repeating validation or warnings.
 */

import type { AudioSegment, TranscriptIngestionInput, Turn, Utterance, Word } from './events';
import type { TranscriptState } from './projection';

/** A live diagnostic for accepted corrections. It never contains transcript text. */
export type TranscriptWarning = {
  code: 'finalized-unit-corrected';
  unit: 'word' | 'utterance' | 'turn';
  id: string;
};

const requireId = (id: string) => {
  if (typeof id !== 'string' || !id.trim())
    throw new Error('Transcript IDs must be nonempty strings.');
};

const requireText = (text: string) => {
  if (typeof text !== 'string') throw new Error('Transcript text must be a string.');
};

const copyAudio = (audio: AudioSegment | undefined, state: TranscriptState) => {
  if (!audio) return undefined;
  requireId(audio.audioSourceId);
  if (!state.audioSources.has(audio.audioSourceId))
    throw new Error(`Unknown audio source: ${audio.audioSourceId}`);
  for (const value of [audio.startMs, audio.endMs]) {
    if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
      throw new Error('Audio offsets must be finite, nonnegative milliseconds.');
    }
  }
  if (audio.startMs !== undefined && audio.endMs !== undefined && audio.endMs < audio.startMs) {
    throw new Error('An audio segment cannot end before it starts.');
  }
  return { audioSourceId: audio.audioSourceId, startMs: audio.startMs, endMs: audio.endMs };
};

const copyCommon = (value: Word | Utterance | Turn, state: TranscriptState) => {
  requireId(value.id);
  if (value.speakerId !== undefined) requireId(value.speakerId);
  return { id: value.id, audio: copyAudio(value.audio, state), speakerId: value.speakerId };
};

const copyIds = (ids: readonly string[], known: ReadonlyMap<string, unknown>) => {
  if (!Array.isArray(ids)) throw new Error('Constituent IDs must be an array.');
  if (new Set(ids).size !== ids.length)
    throw new Error('A composition cannot repeat a constituent ID.');
  for (const id of ids) {
    requireId(id);
    if (!known.has(id)) throw new Error(`Unknown constituent: ${id}`);
  }
  return [...ids];
};

/** Validate and copy the typed command at live admission, before anything reaches the log. */
export const prepareInput = (
  event: TranscriptIngestionInput,
  state: TranscriptState
): TranscriptIngestionInput => {
  switch (event.type) {
    case 'audioSourceAdded': {
      const source = event.audioSource;
      requireId(source.id);
      if (!(source.startedAt instanceof Date) || !Number.isFinite(source.startedAt.getTime())) {
        throw new Error('AudioSource.startedAt must be a valid Date.');
      }
      // Metadata is application-defined (including non-cloneable values). Its owner must
      // treat it as immutable and choose a serializer before persisting the history.
      return {
        type: event.type,
        audioSource: { ...source, startedAt: new Date(source.startedAt) },
      };
    }
    case 'wordAdded':
    case 'wordUpdated':
    case 'wordFinalized':
      requireText(event.word.text);
      return {
        type: event.type,
        word: { ...copyCommon(event.word, state), text: event.word.text },
      };
    case 'utteranceAdded':
    case 'utteranceUpdated':
    case 'utteranceFinalized': {
      const { content } = event.utterance;
      if (content.kind === 'text') requireText(content.text);
      else if (content.kind === 'words') {
        if (content.separator !== undefined) requireText(content.separator);
      } else throw new Error('Unknown utterance content kind.');
      return {
        type: event.type,
        utterance: {
          ...copyCommon(event.utterance, state),
          content:
            content.kind === 'text'
              ? { kind: 'text', text: content.text }
              : {
                  kind: 'words',
                  wordIds: copyIds(content.wordIds, state.words),
                  separator: content.separator,
                },
        },
      };
    }
    case 'turnAdded':
    case 'turnUpdated':
    case 'turnFinalized': {
      const { content } = event.turn;
      if (content.kind === 'text') requireText(content.text);
      else if (content.kind === 'utterances') {
        if (content.separator !== undefined) requireText(content.separator);
      } else throw new Error('Unknown turn content kind.');
      return {
        type: event.type,
        turn: {
          ...copyCommon(event.turn, state),
          content:
            content.kind === 'text'
              ? { kind: 'text', text: content.text }
              : {
                  kind: 'utterances',
                  utteranceIds: copyIds(content.utteranceIds, state.utterances),
                  separator: content.separator,
                },
        },
      };
    }
    default:
      throw new Error(
        'Unknown transcript event. Legacy histories require an explicit conversion outside ingestion.'
      );
  }
};

/** Decide whether an admitted snapshot changes the history. */
export const checkTransition = (
  event: TranscriptIngestionInput,
  state: TranscriptState
): { changed: boolean; warning?: TranscriptWarning } => {
  if (event.type === 'audioSourceAdded') {
    const previous = state.audioSources.get(event.audioSource.id);
    if (!previous) return { changed: true };
    if (previous.startedAt.getTime() !== event.audioSource.startedAt.getTime()) {
      throw new Error('An audio source cannot change its time origin. Use a new source ID.');
    }
    // Source metadata is registered once; retransmission never replaces its original snapshot.
    return { changed: false };
  }
  const unit = 'word' in event ? 'word' : 'utterance' in event ? 'utterance' : 'turn';
  const value = 'word' in event ? event.word : 'utterance' in event ? event.utterance : event.turn;
  const previous =
    unit === 'word'
      ? state.words.get(value.id)
      : unit === 'utterance'
        ? state.utterances.get(value.id)
        : state.turns.get(value.id);
  const added = event.type.endsWith('Added');
  const finalized = event.type.endsWith('Finalized');
  if (!previous) {
    if (!added && !finalized) throw new Error(`Cannot update unknown ${unit}: ${value.id}`);
    return { changed: true };
  }
  const identical = JSON.stringify(previous.value) === JSON.stringify(value);
  if (added) {
    if (!identical) throw new Error(`Duplicate ${unit} ID with different content: ${value.id}`);
    return { changed: false };
  }
  if (identical && (!finalized || previous.status === 'final')) return { changed: false };
  return {
    changed: true,
    warning:
      previous.status === 'final' && !identical
        ? { code: 'finalized-unit-corrected', unit, id: value.id }
        : undefined,
  };
};
