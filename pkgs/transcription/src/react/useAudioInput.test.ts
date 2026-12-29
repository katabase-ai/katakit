// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createInput } from '../browser/audioInput';
import { useAudioInput, useAudioLevel } from './index';

afterEach(() => vi.useRealTimers());

it('observes capture across Strict Mode cleanup and releases only on owner unmount', async () => {
  vi.useFakeTimers();
  const stop = vi.fn(async () => {});
  const create = () =>
    createInput(() => ({
      prepare: async () => {},
      start: async () => ({
        sampleRate: 48000,
        getLevel: () => 0.25,
        getStream: () => new ReadableStream<Float32Array>(),
      }),
      stop,
    }));
  const owner = renderHook(
    () => {
      const input = useAudioInput(create);
      return { input, phase: input.state.phase, stream: input.current };
    },
    { reactStrictMode: true }
  );
  expect(owner.result.current.phase).toBe('idle');
  await act(async () => {
    await owner.result.current.input.start();
  });
  expect(owner.result.current.phase).toBe('running');
  const meter = renderHook(() => useAudioLevel(owner.result.current.stream));
  act(() => {
    vi.advanceTimersByTime(50);
  });
  expect(meter.result.current).toBe(0.25);
  meter.unmount();
  expect(stop).not.toHaveBeenCalled();
  owner.unmount();
  expect(stop).toHaveBeenCalledOnce();
});
