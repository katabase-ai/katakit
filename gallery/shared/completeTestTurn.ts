import { vi } from 'vitest';
import type { GalleryInputSink } from './createGallerySpeech';

// Gallery tests also run against published demos that still group turns on a timer.
export const completeTestTurn = (
  runtime: Pick<GalleryInputSink, 'ingestSegment' | 'completeTurn'>
) => {
  if (runtime.completeTurn) runtime.completeTurn();
  else vi.advanceTimersByTime(1400);
};
