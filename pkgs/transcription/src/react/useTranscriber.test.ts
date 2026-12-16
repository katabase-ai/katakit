// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import mitt from 'mitt';
import { afterEach, expect, it, vi } from 'vitest';
import type { StartedTranscriberAdapter, TranscriberAdapter } from '../adapters/adapter';
import type { MoonshineEvents } from '../adapters/moonshine/moonshine';
import { useTranscriber } from './useTranscriber';
import { useTranscriberListeners } from './useTranscriberListeners';

afterEach(cleanup);

const session = () => {
  const emitter = mitt<MoonshineEvents>();
  const pending = Promise.withResolvers<StartedTranscriberAdapter>();
  const addAudioChunk = vi.fn();
  const start = vi.fn((_signal: AbortSignal) => pending.promise);
  const ready = () => act(async () => pending.resolve({ addAudioChunk }));
  return { emitter, start, ready, addAudioChunk };
};

const segment = { text: 'Hello', startMs: 0, endMs: 500 };

it('keeps the live subscription when Strict Mode cancels the first start', async () => {
  const first = session();
  const live = session();
  first.start.mockImplementationOnce(signal => {
    return new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason));
    });
  });
  const adapter = { key: 'small', create: vi.fn(() => live).mockReturnValueOnce(first) };
  const onSegment = vi.fn();
  const { result } = renderHook(
    () => {
      const current = useTranscriber({ adapter });
      useTranscriberListeners(current, { segment: onSegment });
      return current;
    },
    { reactStrictMode: true }
  );
  expect(first.start.mock.calls[0]![0].aborted).toBe(true);
  await live.ready();
  expect(result.current.state.status).toBe('active');
  live.emitter.emit('segment', segment);
  expect(onSegment).toHaveBeenCalledExactlyOnceWith(segment);
});

it('detaches obsolete progress and aborts each session on replacement or unmount', async () => {
  const first = session();
  const next = session();
  const { result, rerender, unmount } = renderHook(
    (adapter: TranscriberAdapter<MoonshineEvents>) => useTranscriber({ adapter }),
    { initialProps: { key: 'small', create: () => first } }
  );
  rerender({ key: 'tiny', create: () => next });
  expect(first.start.mock.calls[0]![0].aborted).toBe(true);
  await next.ready();
  act(() => first.emitter.emit('loading', { loaded: 1, total: 2 }));
  expect(result.current.state.status).toBe('active');
  unmount();
  expect(next.start.mock.calls[0]![0].aborted).toBe(true);
});

const streaming = () => {
  const first = session();
  const next = session();
  let source!: ReadableStreamDefaultController<Float32Array>;
  const input = new ReadableStream<Float32Array>({ start: controller => (source = controller) });
  const { result, rerender, unmount } = renderHook(
    (adapter: TranscriberAdapter<MoonshineEvents>) =>
      useTranscriber({ adapter, input, sampleRate: 48_000 }),
    { initialProps: { key: 'small', create: () => first } }
  );
  const replace = () => rerender({ key: 'tiny', create: () => next });
  const chunk = new Float32Array([0.25]);
  const send = () => source.enqueue(chunk);
  return { first, next, result, replace, send, chunk, unmount };
};

it('keeps routing PCM to the current session when an obsolete start resolves late', async () => {
  const { first, next, replace, send, chunk } = streaming();
  replace();
  await next.ready();
  await first.ready();
  send();
  await Promise.resolve();
  expect(first.addAudioChunk).not.toHaveBeenCalled();
  expect(next.addAudioChunk).toHaveBeenCalledExactlyOnceWith(chunk, 48_000);
});

it('stops advertising readiness and feeding the old adapter on a key change', async () => {
  const { first, result, replace, send } = streaming();
  await first.ready();
  replace();
  expect.soft(result.current.state.status).not.toBe('active');
  send();
  await Promise.resolve();
  expect(first.addAudioChunk).not.toHaveBeenCalled();
});

it('can read the same input after a model change', async () => {
  const { first, next, replace, send, chunk } = streaming();
  await first.ready();
  replace();
  await next.ready();
  send();
  await Promise.resolve();
  expect(next.addAudioChunk).toHaveBeenCalledExactlyOnceWith(chunk, 48_000);
});

it('does not send an already-read chunk to a terminated worker after unmount', async () => {
  const { first, send, unmount } = streaming();
  await first.ready();
  send();
  unmount();
  await Promise.resolve();
  expect(first.addAudioChunk).not.toHaveBeenCalled();
});

it('uses the latest callback and detaches it on unmount', async () => {
  const live = session();
  const first = vi.fn();
  const next = vi.fn();
  const { rerender, unmount } = renderHook(
    listener => {
      const current = useTranscriber({ adapter: { key: 'small', create: () => live } });
      useTranscriberListeners(current, { segment: listener });
    },
    { initialProps: first }
  );
  await live.ready();
  rerender(next);
  live.emitter.emit('segment', segment);
  unmount();
  live.emitter.emit('segment', segment);
  expect(first).not.toHaveBeenCalled();
  expect(next).toHaveBeenCalledExactlyOnceWith(segment);
});
