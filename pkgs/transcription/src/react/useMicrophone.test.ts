// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { createMicrophoneStream } from '../browser/microphone';
import { useMicrophone } from './useMicrophone';

vi.mock('../browser/microphone', () => ({ createMicrophoneStream: vi.fn() }));

// Pending: the hook does not yet release a permission grant that arrives after unmount.
it.skip('releases a microphone granted after the owner has unmounted', async () => {
  const permission = Promise.withResolvers<Awaited<ReturnType<typeof createMicrophoneStream>>>();
  vi.mocked(createMicrophoneStream).mockReturnValueOnce(permission.promise);
  const { result, unmount } = renderHook(useMicrophone);
  const enabling = result.current.enable();
  unmount();
  const stop = vi.fn(async () => {});
  permission.resolve({
    getStream: () => new ReadableStream<Float32Array>(),
    getLevel: () => 0,
    sampleRate: 48_000,
    stop,
  });
  await enabling;
  expect(stop).toHaveBeenCalledOnce();
});
