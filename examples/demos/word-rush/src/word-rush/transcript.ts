import {
  makeTranscriptIngestionPlugin,
  type TranscriptionSegment,
} from '@katakit/transcript-ingestion';
import { mergeMap, type Observable } from 'rxjs';

export const TranscriptIngestionPlugin = makeTranscriptIngestionPlugin();

export type FinalizedWord = {
  segmentId: string;
  index: number;
  text: string;
  startOffset: number;
  endOffset: number;
};

/**
 * Word deliveries derived from finalized segments, not separately recorded facts.
 * Positions are UTF-16 text offsets, not word-level audio times. English segmentation
 * matches the demo's recognizer. Synchronous history is retained; live-only consumers
 * can use skipReplay(). Provisional revisions and turn grouping produce no words.
 */
export const finalizedWords = (
  transcriptionSegments$: Observable<TranscriptionSegment>
): Observable<FinalizedWord> => {
  const segmenter = new Intl.Segmenter('en', { granularity: 'word' });
  return transcriptionSegments$.pipe(
    mergeMap(segment =>
      [...segmenter.segment(segment.text)]
        .filter(word => word.isWordLike)
        .map((word, index) => ({
          segmentId: segment.id,
          index,
          text: word.segment,
          startOffset: word.index,
          endOffset: word.index + word.segment.length,
        }))
    )
  );
};
