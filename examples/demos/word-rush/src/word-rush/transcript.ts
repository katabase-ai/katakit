import { makeTranscriptIngestionPlugin, type Utterance } from '@katakit/transcript-ingestion';
import { mergeMap, type Observable } from 'rxjs';

export const TranscriptIngestionPlugin = makeTranscriptIngestionPlugin();

export type FinalizedWord = {
  utteranceId: string;
  index: number;
  text: string;
  startOffset: number;
  endOffset: number;
};

/**
 * Word deliveries derived from finalized utterances, not separately recorded facts.
 * Positions are UTF-16 text offsets, not word-level audio times. English segmentation
 * matches the demo's recognizer. Synchronous history is retained; live-only consumers
 * can use skipReplay(). Provisional revisions and turn grouping produce no words.
 */
export const finalizedWords = (utterances$: Observable<Utterance>): Observable<FinalizedWord> => {
  const segmenter = new Intl.Segmenter('en', { granularity: 'word' });
  return utterances$.pipe(
    mergeMap(utterance =>
      [...segmenter.segment(utterance.text)]
        .filter(segment => segment.isWordLike)
        .map((segment, index) => ({
          utteranceId: utterance.id,
          index,
          text: segment.segment,
          startOffset: segment.index,
          endOffset: segment.index + segment.segment.length,
        }))
    )
  );
};
