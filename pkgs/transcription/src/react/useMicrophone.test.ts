// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useMicrophone } from './useMicrophone';

afterEach(() => vi.unstubAllGlobals());

it('releases a microphone granted after the owner has unmounted', async () => {
  const permission = Promise.withResolvers<{ getTracks(): { stop(): void }[] }>();
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => permission.promise } });
  const close = vi.fn(async () => {});
  vi.stubGlobal(
    'AudioContext',
    class {
      resume = async () => {};
      close = close;
    }
  );
  const { result, unmount } = renderHook(useMicrophone);
  let enabling!: Promise<void>;
  act(() => {
    enabling = result.current.enable();
  });
  unmount();
  await enabling;
  expect(close).toHaveBeenCalledOnce();
  const stop = vi.fn(async () => {});
  permission.resolve({ getTracks: () => [{ stop }] });
  await permission.promise;
  expect(stop).toHaveBeenCalledOnce();
});
