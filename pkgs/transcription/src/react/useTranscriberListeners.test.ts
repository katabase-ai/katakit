// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react';
import mitt from 'mitt';
import { expect, it, vi } from 'vitest';
import type { MoonshineEvents } from '../adapters/moonshine/moonshine';
import { useTranscriberListeners } from './useTranscriberListeners';

it('starts and stops listening for a newly enabled event on the same emitter', () => {
  const emitter = mitt<MoonshineEvents>();
  const segment = vi.fn();
  const { rerender, unmount } = renderHook(
    enabled => useTranscriberListeners({ emitter }, { segment: enabled ? segment : undefined }),
    { initialProps: false }
  );
  const line = { text: 'Hello', startMs: 0, endMs: 500 };
  rerender(true);
  emitter.emit('segment', line);
  rerender(false);
  emitter.emit('segment', { ...line, text: 'Ignored' });
  unmount();
  expect(segment).toHaveBeenCalledExactlyOnceWith(line);
});

it('detaches the previous emitter when the emitter and callback change together', () => {
  const first = mitt<MoonshineEvents>();
  const next = mitt<MoonshineEvents>();
  const previous = vi.fn();
  const current = vi.fn();
  const { rerender, unmount } = renderHook(
    ({ emitter, segment }) => useTranscriberListeners({ emitter }, { segment }),
    { initialProps: { emitter: first, segment: previous } }
  );
  rerender({ emitter: next, segment: current });
  const line = { text: 'Hello', startMs: 0, endMs: 500 };
  first.emit('segment', line);
  next.emit('segment', line);
  unmount();
  next.emit('segment', line);
  expect(previous).not.toHaveBeenCalled();
  expect(current).toHaveBeenCalledExactlyOnceWith(line);
});
