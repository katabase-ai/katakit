import { from, ReplaySubject, Subject, take } from 'rxjs';
import { afterEach, expect, test, vi } from 'vitest';
import type { KatakitEvent } from '@katakit/core';
import {
  chunkifyTranscript,
  extractWordsFromSegment,
  type TranscriptChunk,
  type TranscriptionSegmentAddedEvent,
} from './index';

const segment = (
  text: string,
  startMs = 0,
  endMs = 100,
  delivered = 0,
  speaker = 'mic'
): TranscriptionSegmentAddedEvent => {
  return {
    type: 'transcriptionSegmentAdded',
    id: text,
    text,
    startMs,
    endMs,
    speaker,
    meta: { seq: 0, timestamp: new Date(delivered) },
  };
};
afterEach(() => vi.useRealTimers());

test('word count and audio duration cannot both size a chunk', () => {
  const mixed = { maxWords: 2, maxDurationMs: 100 };
  // @ts-expect-error The same configuration is rejected for TypeScript callers.
  expect(() => chunkifyTranscript(mixed)).toThrow(/either maxWords or maxDurationMs/);
});

test('graphemes determine word times, with a small gap for whitespace', () => {
  expect(extractWordsFromSegment(segment(' e\u0301,   猫! ', 10, 235))).toEqual([
    { text: 'e\u0301', startMs: 10, endMs: 110 },
    { text: '猫', startMs: 135, endMs: 235 },
  ]);
  expect(extractWordsFromSegment(segment('a cat!', 0, 425))).toEqual([
    { text: 'a', startMs: 0, endMs: 100 },
    { text: 'cat', startMs: 125, endMs: 425 },
  ]);
  expect(extractWordsFromSegment(segment('...'))).toEqual([]);
  expect(extractWordsFromSegment(segment('hello', 7, 7))).toEqual([
    { text: 'hello', startMs: 7, endMs: 7 },
  ]);
  expect(() => extractWordsFromSegment(segment('hello', 7, 6))).toThrow(RangeError);
});

test('word limits cut within and across segments, preserving original text and speaker', () => {
  const chunks: TranscriptChunk[] = [];
  from([
    segment('“One,  two!” (three)', 0, 600),
    segment('four five.', 620, 900),
    segment('谢谢。', 0, 50, 0, 'other'),
  ])
    .pipe(chunkifyTranscript({ maxWords: 2 }))
    .subscribe(chunk => chunks.push(chunk));
  expect(chunks.map(chunk => chunk.text)).toEqual([
    '“One,  two!”',
    '(three) four',
    'five.',
    '谢谢。',
  ]);
  expect(chunks.at(-1)).toEqual({ text: '谢谢。', speaker: 'other', startMs: 0, endMs: 50 });
  expect(chunks[0]!.endMs).toBeLessThan(chunks[1]!.startMs);
});

test('audio duration respects gaps, exact boundaries and indivisible long words', () => {
  const messages: string[] = [];
  from([segment('a b c', 0, 350), segment('d', 900, 920), segment('long', 920, 1400)])
    .pipe(chunkifyTranscript({ maxDurationMs: 225 }))
    .subscribe(({ text }) => messages.push(text));
  expect(messages).toEqual(['a b', 'c', 'd', 'long']);
});

test('a chunk consumer can append another segment without interrupting the current one', () => {
  const source = new Subject<KatakitEvent>();
  const messages: string[] = [];
  source.pipe(chunkifyTranscript({ maxWords: 1 })).subscribe(({ text }) => {
    messages.push(text);
    if (text === 'one') source.next(segment('three'));
  });
  source.next(segment('one two'));
  expect(messages).toEqual(['one', 'two', 'three']);
});

test('replay and live deliveries make the same idle cuts; unrelated events do not restart the clock', () => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  const source = new Subject<KatakitEvent>();
  const history: KatakitEvent[] = [];
  const live: TranscriptChunk[] = [];
  const operator = chunkifyTranscript({ maxWords: 3, idleMs: 100 });
  source.subscribe(event => history.push(event));
  source.pipe(operator).subscribe(chunk => live.push(chunk));
  source.next(segment('one'));
  vi.advanceTimersByTime(60);
  source.next(segment('two', 100, 200, 60));
  vi.advanceTimersByTime(80);
  source.next({
    type: 'provisionalTranscriptionSegmentAdded',
    meta: { seq: 2, timestamp: new Date(140) },
  });
  expect(live).toEqual([]);
  vi.advanceTimersByTime(20);
  expect(live.map(chunk => chunk.text)).toEqual(['one two']);
  source.next(segment('three four five six', 300, 600, 160));
  vi.advanceTimersByTime(100);
  expect(live.map(chunk => chunk.text)).toEqual(['one two', 'three four five', 'six']);
  const replayed: TranscriptChunk[] = [];
  from(history)
    .pipe(operator)
    .subscribe(chunk => replayed.push(chunk));
  expect(replayed).toEqual(live);
  expect(vi.getTimerCount()).toBe(0);
});

test('a late subscriber waits only for the remaining idle interval', () => {
  vi.useFakeTimers();
  vi.setSystemTime(130);
  const log = new ReplaySubject<KatakitEvent>();
  log.next(segment('past', 0, 40, 0));
  log.next(segment('recent', 50, 80, 110));
  const messages: string[] = [];
  log.pipe(chunkifyTranscript({ idleMs: 100 })).subscribe(({ text }) => messages.push(text));
  expect(messages).toEqual(['past']);
  vi.advanceTimersByTime(79);
  expect(messages).toEqual(['past']);
  vi.advanceTimersByTime(1);
  expect(messages).toEqual(['past', 'recent']);
  expect(vi.getTimerCount()).toBe(0);
  log.complete();
});

test('unsubscribe and error dispose pending idle timers without flushing', () => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  const source = new Subject<KatakitEvent>();
  const chunks = source.pipe(chunkifyTranscript({ idleMs: 100 }));
  const receive = vi.fn();
  const onError = vi.fn();
  const subscription = chunks.subscribe(receive);
  chunks.subscribe({ next: receive, error: onError });
  source.next(segment('buffered'));
  subscription.unsubscribe();
  expect(vi.getTimerCount()).toBe(1);
  source.error(new Error('source failed'));
  expect(vi.getTimerCount()).toBe(0);
  expect(onError).toHaveBeenCalledOnce();
  expect(receive).not.toHaveBeenCalled();
  from([segment('one two three')])
    .pipe(chunkifyTranscript({ maxWords: 1, idleMs: 100 }), take(1))
    .subscribe(receive);
  expect(receive).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});
