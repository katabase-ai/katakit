import type { TranscriptionSegment } from './events';

/** A recognized word with estimated positions on the segment's audio clock. */
export type TranscriptionWord = Pick<TranscriptionSegment, 'text' | 'startMs' | 'endMs'>;

const words = new Intl.Segmenter('und', { granularity: 'word' });
const graphemes = new Intl.Segmenter('und', { granularity: 'grapheme' });

/** Internal offsets also let chunks retain the original punctuation and spacing. */
export const timedWords = ({ text, startMs, endMs }: TranscriptionSegment) => {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    throw new RangeError('Segment audio timestamps must be finite and ordered.');
  }
  const tokens = Array.from(words.segment(text)).filter(token => token.isWordLike);
  let units = 0;
  let previousEnd = 0;
  const spans = tokens.map(({ segment, index }) => {
    const between = text.slice(previousEnd, index);
    const gap = /\s+/u.exec(between);
    if (gap && previousEnd > 0) units += 0.25;
    const start = units;
    units += Array.from(graphemes.segment(segment)).length;
    const separatorStart = gap ? previousEnd + gap.index : index;
    previousEnd = index + segment.length;
    return { word: segment, start, end: units, separatorStart, separator: gap?.[0] ?? '' };
  });
  const msPerUnit = (endMs - startMs) / units;
  const timeAt = (unit: number) => startMs + unit * msPerUnit;
  return spans.map((span, index) => ({
    text: span.word,
    startMs: index === 0 ? startMs : timeAt(span.start),
    endMs: index === spans.length - 1 ? endMs : timeAt(span.end),
    separator: span.separator,
    displayText: text
      .slice(
        index === 0 ? 0 : span.separatorStart + span.separator.length,
        spans[index + 1]?.separatorStart ?? text.length
      )
      .trim(),
  }));
};

/**
 * Estimate word times using Unicode word boundaries and grapheme counts. Each
 * inter-word whitespace gap weighs one quarter of a grapheme. Word text excludes
 * surrounding punctuation; text without word-like tokens yields an empty array.
 */
export const extractWordsFromSegment = (segment: TranscriptionSegment): TranscriptionWord[] =>
  timedWords(segment).map(({ text, startMs, endMs }) => ({ text, startMs, endMs }));
