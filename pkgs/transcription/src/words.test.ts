import { describe, expect, it } from 'vitest';
import { projectUtteranceWords, type TranscriptionWord } from './index';
import type { TranscriptionSegment } from './types';

describe('projectUtteranceWords', () => {
  it('returns ordered text-only words with source and utterance identity', () => {
    const utterances: TranscriptionSegment[] = [
      { id: 'a', sourceId: 'session', text: 'Hello, world!', startMs: 0, endMs: 10_000 },
      { id: 'b', sourceId: 'session', text: '  Again. ', endMs: 12_000 },
    ];
    const words = projectUtteranceWords(utterances, 'en');
    expect(words).toEqual([
      { sourceId: 'session', utteranceId: 'a', index: 0, text: 'Hello' },
      { sourceId: 'session', utteranceId: 'a', index: 1, text: 'world' },
      { sourceId: 'session', utteranceId: 'b', index: 0, text: 'Again' },
    ] satisfies TranscriptionWord[]);
    expect(projectUtteranceWords(utterances, 'en')).toEqual(words);
    expect(utterances[0]?.text).toBe('Hello, world!');
    expect(words[0]).not.toHaveProperty('startMs');
    expect(words[0]).not.toHaveProperty('endMs');
    expect(words[0]).not.toHaveProperty('speaker');
  });

  it('uses the selected locale rather than assuming spaces delimit words', () => {
    expect(
      projectUtteranceWords(
        [{ id: 'ja', sourceId: 'recording', text: 'こんにちは世界' }],
        'ja'
      ).map(word => word.text)
    ).toEqual(['こんにちは', '世界']);
  });

  it('omits punctuation-only and empty utterances and preserves source separation', () => {
    expect(
      projectUtteranceWords(
        [
          { id: 'empty', sourceId: 'first', text: '' },
          { id: 'punctuation', sourceId: 'first', text: '... !' },
          { id: 'a', sourceId: 'first', text: 'Yes' },
          { id: 'a', sourceId: 'second', text: 'No' },
        ],
        'en'
      )
    ).toEqual([
      { sourceId: 'first', utteranceId: 'a', index: 0, text: 'Yes' },
      { sourceId: 'second', utteranceId: 'a', index: 0, text: 'No' },
    ]);
    expect(projectUtteranceWords([], 'en')).toEqual([]);
  });
});
