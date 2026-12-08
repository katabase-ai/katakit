import type { KatakitEvent } from '@katakit/core';
import { concatMap, EMPTY, filter, Observable, tap, type OperatorFunction } from 'rxjs';
import type { TranscriptionSegment, TranscriptionSegmentAddedEvent } from './events';
import { timedWords } from './words';

/** A disjoint run of words from one speaker, on the input audio clock. */
export type TranscriptChunk = Omit<TranscriptionSegment, 'id'>;

/** Choose a word count or an audio duration, optionally flushing earlier on idle; idle alone is also valid. */
export type TranscriptChunkOptions = (
  | { maxWords: number; maxDurationMs?: never }
  | { maxDurationMs: number; maxWords?: never }
  | { idleMs: number; maxWords?: never; maxDurationMs?: never }
) & {
  /** Emit pending words after this many milliseconds without a finalized segment. */
  idleMs?: number;
};

/**
 * Project finalized segments from the event log into non-overlapping chunks.
 * A speaker change or normal completion flushes remaining words. Unsubscription
 * and errors discard the remainder and cancel the subscription's idle timer.
 */
export const chunkifyTranscript = ({
  maxWords,
  maxDurationMs,
  idleMs,
}: TranscriptChunkOptions): OperatorFunction<KatakitEvent, TranscriptChunk> => {
  if (maxWords !== undefined && maxDurationMs !== undefined) {
    throw new RangeError('Choose either maxWords or maxDurationMs, not both.');
  }
  if (maxWords !== undefined && (!Number.isSafeInteger(maxWords) || maxWords < 1)) {
    throw new RangeError('maxWords must be a positive integer.');
  }
  if (maxDurationMs !== undefined && (!Number.isFinite(maxDurationMs) || maxDurationMs <= 0)) {
    throw new RangeError('maxDurationMs must be finite and positive.');
  }
  if (idleMs !== undefined && (!Number.isFinite(idleMs) || idleMs <= 0 || idleMs > 2_147_483_647)) {
    throw new RangeError('idleMs must be a positive timer interval.');
  }
  if (maxWords === undefined && maxDurationMs === undefined && idleMs === undefined) {
    throw new RangeError('Specify at least one chunk boundary.');
  }

  return source =>
    new Observable(subscriber => {
      let pending: TranscriptChunk | undefined;
      let count = 0;
      let deadline = 0;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let replaying = true;
      const flush = () => {
        clearTimeout(timer);
        const chunk = pending;
        pending = undefined;
        count = 0;
        if (chunk) subscriber.next(chunk);
      };
      const append = (word: TranscriptChunk, separator: string) => {
        if (!pending) pending = word;
        else {
          pending.text += separator + word.text;
          pending.startMs = Math.min(pending.startMs, word.startMs);
          pending.endMs = Math.max(pending.endMs, word.endMs);
        }
        return pending;
      };
      const acceptWord = (word: TranscriptChunk, separator: string) => {
        if (maxWords !== undefined) {
          append(word, separator);
          if (++count === maxWords) flush();
        } else if (maxDurationMs !== undefined) {
          if (
            pending &&
            Math.max(pending.endMs, word.endMs) - Math.min(pending.startMs, word.startMs) >
              maxDurationMs
          )
            flush();
          const chunk = append(word, separator);
          if (chunk.endMs - chunk.startMs >= maxDurationMs) flush();
        } else {
          append(word, separator);
        }
      };
      const scheduleIdle = () => {
        if (idleMs === undefined || !pending || subscriber.closed) return;
        clearTimeout(timer);
        const delay = deadline - Date.now();
        if (delay <= 0) flush();
        else timer = setTimeout(flush, delay);
      };
      subscriber.add(() => clearTimeout(timer));
      source
        .pipe(
          filter(
            (event): event is TranscriptionSegmentAddedEvent =>
              event.type === 'transcriptionSegmentAdded'
          ),
          // A chunk consumer may synchronously log another segment. Finish all
          // words in this segment before consuming that one.
          concatMap(segment => {
            const delivered = segment.meta.timestamp.getTime();
            if (
              pending &&
              (segment.speaker !== pending.speaker ||
                (idleMs !== undefined && delivered >= deadline))
            ) {
              flush();
            }
            if (idleMs !== undefined) deadline = delivered + idleMs;
            for (const [index, word] of timedWords(segment).entries()) {
              if (subscriber.closed) break;
              acceptWord(
                {
                  text: word.displayText,
                  speaker: segment.speaker,
                  startMs: word.startMs,
                  endMs: word.endMs,
                },
                index === 0 ? ' ' : word.separator
              );
            }
            if (!replaying) scheduleIdle();
            return EMPTY;
          }),
          tap({ complete: flush })
        )
        .subscribe(subscriber);
      // The event log synchronously replays history. Compare recorded deliveries
      // first; only the final outstanding deadline needs a real timer.
      replaying = false;
      scheduleIdle();
    });
};
