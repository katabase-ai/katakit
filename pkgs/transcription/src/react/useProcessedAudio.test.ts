// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useProcessedAudio } from './useProcessedAudio';

it('preserves sessions across rerenders and releases on disable and unmount', async () => {
  const getStream = () => new ReadableStream<Float32Array>();
  const start = vi.fn();
  const dispose = vi.fn();
  const { result, rerender, unmount } = renderHook(
    (enabled: boolean) =>
      useProcessedAudio(enabled ? { getStream, sampleRate: 48000 } : {}, [
        {
          key: 'example',
          create: () => ({ start, process: chunk => [chunk], flush: () => [], dispose }),
        },
      ]),
    { initialProps: false }
  );
  expect(result.current.status).toBe('idle');
  await act(async () => rerender(true));
  expect(result.current.status).toBe('active');
  const stream = result.current.getStream;
  rerender(true);
  expect(result.current.getStream).toBe(stream);
  expect(start).toHaveBeenCalledOnce();
  await act(async () => rerender(false));
  expect(result.current.getStream).toBeUndefined();
  expect(dispose).toHaveBeenCalledOnce();
  await act(async () => rerender(true));
  await act(async () => unmount());
  expect(dispose).toHaveBeenCalledTimes(2);
});

it('exposes loading and startup errors without falling back to the microphone', async () => {
  const start = Promise.withResolvers<void>();
  const input = { getStream: vi.fn(), sampleRate: 48000 };
  const { result, unmount } = renderHook(() =>
    useProcessedAudio(input, [
      {
        key: 'failure',
        create: () => ({
          start: () => start.promise,
          process: () => [],
          flush: () => [],
          dispose() {},
        }),
      },
    ])
  );
  expect(result.current.status).toBe('loading');
  const error = new Error('download');
  await act(async () => start.reject(error));
  expect(result.current).toMatchObject({ status: 'error', error, getStream: undefined });
  expect(input.getStream).not.toHaveBeenCalled();
  unmount();
});
