// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { createMicrophoneStream } from '../browser/microphone';
import { useMicrophone } from './useMicrophone';

vi.mock('../browser/microphone', () => ({ createMicrophoneStream: vi.fn() }));

it.each(['unmount', 'disable'] as const)('releases a microphone granted after %s', async action => {
  const permission = Promise.withResolvers<Awaited<ReturnType<typeof createMicrophoneStream>>>();
  vi.mocked(createMicrophoneStream).mockReturnValueOnce(permission.promise);
  const { result, unmount } = renderHook(useMicrophone);
  const enabling = result.current.enable();
  if (action === 'unmount') unmount();
  else act(() => result.current.disable());
  const stop = vi.fn(async () => {});
  permission.resolve({
    getStream: () => new ReadableStream<Float32Array>(),
    getLevel: () => 0,
    sampleRate: 48_000,
    stop,
  });
  await enabling;
  expect(stop).toHaveBeenCalledOnce();
  expect(result.current.enabled).toBe(false);
  if (action === 'disable') unmount();
});

it('releases an enabled stream once even if disabled before React commits it', async () => {
  const stop = vi.fn(async () => {});
  vi.mocked(createMicrophoneStream).mockResolvedValueOnce({
    getStream: () => new ReadableStream<Float32Array>(),
    getLevel: () => 0,
    sampleRate: 48_000,
    stop,
  });
  const { result, unmount } = renderHook(useMicrophone);
  await act(async () => {
    await result.current.enable();
    result.current.disable();
  });
  expect(result.current.enabled).toBe(false);
  unmount();
  expect(stop).toHaveBeenCalledOnce();
});
