import type { KatakitEvent } from '@katakit/core';
import { concatMap, EMPTY, filter, Observable, tap, type OperatorFunction } from 'rxjs';
import type { TranscriptionSegment, TranscriptionSegmentAddedEvent } from './events';
import { timedWords } from './words';

/** A disjoint run of words from one speaker, on the input audio clock. */
export type TranscriptChunk = Omit<TranscriptionSegment, 'id'>;

/** Enable one or more independent chunk boundaries. */
export type TranscriptChunkOptions = {
  /** Emit as soon as the chunk contains this many words. */
  maxWords?: number;
  /** Maximum audio span in milliseconds; a single longer word stays intact. */
  maxDurationMs?: number;
  /** Emit pending words after this many milliseconds without a finalized segment. */
  idleMs?: number;
};

/**
 * Project finalized segments from the event log into non-overlapping chunks.
 * A speaker change or normal completion flushes remaining words. Unsubscription
 * and errors discard the remainder and cancel the subscription's idle timer.
 */
export const chunkifyTranscript = ({
  maxWords = Infinity,
  maxDurationMs = Infinity,
  idleMs,
}: TranscriptChunkOptions): OperatorFunction<KatakitEvent, TranscriptChunk> => {
  if (maxWords !== Infinity && (!Number.isSafeInteger(maxWords) || maxWords < 1)) {
    throw new RangeError('maxWords must be a positive integer.');
  }
  if (!(maxDurationMs > 0)) throw new RangeError('maxDurationMs must be positive.');
  if (idleMs !== undefined && (!Number.isFinite(idleMs) || idleMs <= 0 || idleMs > 2_147_483_647)) {
    throw new RangeError('idleMs must be a positive timer interval.');
  }
  if (maxWords === Infinity && maxDurationMs === Infinity && idleMs === undefined) {
    throw new RangeError('Specify at least one chunk boundary.');
  }

  return source =>
    new Observable(subscriber => {
      let pending: TranscriptChunk | undefined;
      let count = 0;
      let deadline = 0;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let replaying = true;
      const cancelTimer = () => {
        clearTimeout(timer);
        timer = undefined;
      };
      const flush = () => {
        cancelTimer();
        const chunk = pending;
        pending = undefined;
        count = 0;
        if (chunk) subscriber.next(chunk);
      };
      const scheduleIdle = () => {
        if (idleMs === undefined || !pending || subscriber.closed) return;
        cancelTimer();
        const delay = deadline - Date.now();
        if (delay <= 0) flush();
        else timer = setTimeout(flush, delay);
      };
      subscriber.add(cancelTimer);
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
            let firstInSegment = true;
            for (const word of timedWords(segment)) {
              if (subscriber.closed) break;
              if (
                pending &&
                Math.max(pending.endMs, word.endMs) - Math.min(pending.startMs, word.startMs) >
                  maxDurationMs
              )
                flush();
              if (pending) {
                pending.text += (firstInSegment ? ' ' : word.separator) + word.displayText;
                pending.startMs = Math.min(pending.startMs, word.startMs);
                pending.endMs = Math.max(pending.endMs, word.endMs);
              } else {
                pending = {
                  text: word.displayText,
                  speaker: segment.speaker,
                  startMs: word.startMs,
                  endMs: word.endMs,
                };
              }
              count++;
              firstInSegment = false;
              if (count === maxWords || pending.endMs - pending.startMs >= maxDurationMs) flush();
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
