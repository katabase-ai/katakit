import { afterEach, expect, test, vi } from 'vitest';
import { createTranscriptionDemo } from '../../examples/demos/transcription/src/transcription/createTranscriptionDemo';
import { createNotesDemo } from '../../examples/demos/notes/src/createNotesDemo';
import {
  transcriptionDemoDetails,
  transcriptCleanupDemoDetails,
  sideBySideDemoDetails,
  bingoDemoDetails,
  notesDemoDetails,
  colorClashDemoDetails,
  listExtractionDemoDetails,
  topicDetectionDemoDetails,
  wordRushDemoDetails,
} from './galleryDemoDetails';
import {
  transcriptionGalleryDemo,
  transcriptCleanupGalleryDemo,
  sideBySideGalleryDemo,
  bingoGalleryDemo,
  notesGalleryDemo,
  colorClashGalleryDemo,
  listExtractionGalleryDemo,
  topicDetectionGalleryDemo,
  wordRushGalleryDemo,
} from './galleryDemos';

afterEach(() => vi.useRealTimers());

test('the comparison has its own public source and catalogue entry', () => {
  expect(sideBySideGalleryDemo).toMatchObject({
    id: 'side-by-side-transcription',
    section: 'Basics',
    sourcePath: 'examples/demos/side-by-side-transcription',
    copyDirectory: 'side-by-side-transcription',
    load: sideBySideDemoDetails.load,
  });
});

test('each named loader carries its matching metadata independent of catalogue position', () => {
  for (const [entry, details] of [
    [transcriptionGalleryDemo, transcriptionDemoDetails],
    [transcriptCleanupGalleryDemo, transcriptCleanupDemoDetails],
    [sideBySideGalleryDemo, sideBySideDemoDetails],
    [bingoGalleryDemo, bingoDemoDetails],
    [notesGalleryDemo, notesDemoDetails],
    [colorClashGalleryDemo, colorClashDemoDetails],
    [listExtractionGalleryDemo, listExtractionDemoDetails],
    [topicDetectionGalleryDemo, topicDetectionDemoDetails],
    [wordRushGalleryDemo, wordRushDemoDetails],
  ] as const) {
    expect(entry).toMatchObject(details);
  }
});

test('transcription and notes visits keep separate transcripts and finalize pending input on close', () => {
  vi.useFakeTimers();
  const transcript = createTranscriptionDemo();
  const notes = createNotesDemo();
  const completed = vi.fn();
  const notesCompleted = vi.fn();
  transcript.state$.subscribe({ complete: completed });
  notes.pendingTurns$.subscribe({ complete: notesCompleted });
  transcript.ingestSegment({ id: 'first', sourceId: 'one', text: 'a private transcript' });
  expect(transcript.state$.get().currentTurn?.text).toBe('a private transcript');
  expect(notes.pendingTurns$.get()).toEqual([]);
  notes.ingestSegment({ id: 'third', sourceId: 'three', text: 'private notes input' });
  transcript.close();
  notes.close();
  expect(transcript.state$.get().completedTurns.map(turn => turn.text)).toEqual([
    'a private transcript',
  ]);
  expect(notes.pendingTurns$.get().map(turn => turn.text)).toEqual(['private notes input']);
  expect(completed).toHaveBeenCalledOnce();
  expect(notesCompleted).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});
