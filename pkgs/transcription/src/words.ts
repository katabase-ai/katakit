import type { TranscriptionSegment } from './types';

/** A text-only word from a finalized utterance. Its index is within that utterance. */
export type TranscriptionWord = {
  sourceId: string;
  utteranceId: string;
  index: number;
  text: string;
};

/**
 * Derive words from finalized utterances in input order, using Unicode word
 * segmentation for the given BCP 47 locale. Punctuation and whitespace are
 * excluded; no audio timing, speaker attribution, or turn boundary is inferred.
 * Rerunning this projection with the same inputs, locale, and segmentation
 * implementation gives the same output; pin the implementation if persisted
 * histories must replay identically across runtimes.
 */
export const projectUtteranceWords = (
  utterances: readonly TranscriptionSegment[],
  locale: string
): TranscriptionWord[] => {
  const segmenter = new Intl.Segmenter(locale, { granularity: 'word' });
  return utterances.flatMap(utterance => {
    const words: TranscriptionWord[] = [];
    for (const part of segmenter.segment(utterance.text)) {
      if (part.isWordLike) {
        words.push({
          sourceId: utterance.sourceId,
          utteranceId: utterance.id,
          index: words.length,
          text: part.segment,
        });
      }
    }
    return words;
  });
};
