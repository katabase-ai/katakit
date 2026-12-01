/**
 * Assembly optionally groups accepted transcript evidence into larger speech units.
 * Known audio-time gaps between finalized words establish utterance boundaries;
 * delivery-time inactivity groups finalized utterances into turns. Source or speaker
 * changes split groups. Processing chunk boundaries do not establish speech boundaries.
 * Applications explicitly attach this policy and stop/drain input before flush(),
 * then close() to release its timer and subscription. Grouping decisions become
 * lifecycle events, so replay restores them without rerunning the policy or timers.
 */

import { skipReplay } from '@katakit/core';
import type { Observable } from 'rxjs';
import type {
  AudioSegment,
  TranscriptIngestionEvent,
  TranscriptIngestionInput,
  Turn,
  Utterance,
  Word,
} from './events';
import type { TranscriptState } from './projection';

/** Explicit live assembly rules for an input the host treats as a single-speaker stream. */
export type TranscriptAssemblyOptions = {
  /** Acoustic gap between aligned words that ends an utterance; no text splitting is used. */
  wordGapMs: number;
  /** Delivery-time inactivity after finalized utterances; this is not acoustic silence. */
  turnDeliveryGapMs: number;
};

type Input = {
  ingest: (event: TranscriptIngestionInput) => boolean;
  state$: { get: () => TranscriptState };
  events$: Observable<TranscriptIngestionEvent>;
};

const sameInput = (a: Word | Utterance | Turn, b: Word | Utterance | Turn) =>
  a.audio?.audioSourceId === b.audio?.audioSourceId && a.speakerId === b.speakerId;

const span = (
  first: AudioSegment | undefined,
  last: AudioSegment | undefined
): AudioSegment | undefined =>
  first && last && first.audioSourceId === last.audioSourceId
    ? { audioSourceId: first.audioSourceId, startMs: first.startMs, endMs: last.endMs }
    : undefined;

/**
 * Attach optional assembly to accepted live evidence. Word gaps establish utterances;
 * provider utterances are accepted as supplied. Finalized utterances feed a delivery-time
 * turn policy. The host explicitly asserts a single-speaker input when attribution is unknown.
 * IDs include the policy configuration; decisions and membership are recorded in unit events.
 * Restoring history does not arm timers. flush() applies an input-drained boundary; close()
 * only cancels the timer and subscription. Stop/drain audio before flush(), then close().
 */
export const attachTranscriptAssembly = (input: Input, options: TranscriptAssemblyOptions) => {
  for (const value of [options.wordGapMs, options.turnDeliveryGapMs]) {
    if (!Number.isFinite(value) || value < 0)
      throw new Error('Assembly intervals must be finite and nonnegative.');
  }
  const prefix = `assembly/word-gap-${options.wordGapMs}/turn-delivery-${options.turnDeliveryGapMs}/`;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  const cancel = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const pendingUtterance = () =>
    [...input.state$.get().utterances.values()].find(
      item => item.status === 'provisional' && item.value.id.startsWith(prefix)
    )?.value;
  const pendingTurn = () =>
    [...input.state$.get().turns.values()].find(
      item => item.status === 'provisional' && item.value.id.startsWith(prefix)
    )?.value;
  const finishTurn = () => {
    cancel();
    const turn = pendingTurn();
    if (turn) input.ingest({ type: 'turnFinalized', turn });
  };
  const addUtterance = (utterance: Utterance) => {
    const state = input.state$.get();
    if (
      [...state.turns.values()].some(
        ({ value }) =>
          value.content.kind === 'utterances' && value.content.utteranceIds.includes(utterance.id)
      )
    )
      return;
    cancel();
    let turn = pendingTurn();
    if (turn && !sameInput(turn, utterance)) {
      finishTurn();
      turn = undefined;
    }
    const ids = turn?.content.kind === 'utterances' ? turn.content.utteranceIds : [];
    const next: Turn = {
      id: turn?.id ?? `${prefix}turn/${crypto.randomUUID()}`,
      content: { kind: 'utterances', utteranceIds: [...ids, utterance.id], separator: ' ' },
      audio: turn ? span(turn.audio, utterance.audio) : utterance.audio,
      speakerId: utterance.speakerId,
    };
    input.ingest({ type: turn ? 'turnUpdated' : 'turnAdded', turn: next });
    timer = setTimeout(() => {
      if (!closed && !pendingUtterance()) finishTurn();
    }, options.turnDeliveryGapMs);
  };
  const addWord = (word: Word) => {
    const state = input.state$.get();
    if (
      [...state.utterances.values()].some(
        ({ value }) => value.content.kind === 'words' && value.content.wordIds.includes(word.id)
      )
    )
      return;
    cancel();
    let utterance = pendingUtterance();
    if (
      utterance &&
      (!sameInput(utterance, word) ||
        (utterance.audio?.endMs !== undefined &&
          word.audio?.startMs !== undefined &&
          word.audio.startMs - utterance.audio.endMs > options.wordGapMs))
    ) {
      input.ingest({ type: 'utteranceFinalized', utterance });
      utterance = undefined;
      cancel();
    }
    const ids = utterance?.content.kind === 'words' ? utterance.content.wordIds : [];
    const next: Utterance = {
      id: utterance?.id ?? `${prefix}utterance/${crypto.randomUUID()}`,
      content: { kind: 'words', wordIds: [...ids, word.id] },
      audio: utterance ? span(utterance.audio, word.audio) : word.audio,
      speakerId: word.speakerId,
    };
    input.ingest({ type: utterance ? 'utteranceUpdated' : 'utteranceAdded', utterance: next });
  };
  const subscription = input.events$.pipe(skipReplay()).subscribe(event => {
    if (closed) return;
    if (event.type === 'wordFinalized') addWord(event.word);
    else if (event.type === 'utteranceFinalized') addUtterance(event.utterance);
    else if (
      event.type === 'wordAdded' ||
      event.type === 'utteranceAdded' ||
      (event.type === 'utteranceUpdated' &&
        input.state$.get().utterances.get(event.utterance.id)?.status !== 'final')
    )
      cancel();
  });
  return {
    /** Called only after input has drained; records the policy's remaining boundaries. */
    flush: () => {
      if (closed) return;
      const utterance = pendingUtterance();
      if (utterance) input.ingest({ type: 'utteranceFinalized', utterance });
      finishTurn();
    },
    /** Release this policy's live resources without finalizing unfinished units. */
    close: () => {
      closed = true;
      cancel();
      subscription.unsubscribe();
    },
  };
};
