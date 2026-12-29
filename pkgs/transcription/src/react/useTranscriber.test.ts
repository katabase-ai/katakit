// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import mitt from 'mitt';
import { afterEach, expect, it, vi } from 'vitest';
import type { StartedTranscriberAdapter, TranscriberAdapter } from '../adapters/adapter';
import type { MoonshineEvents } from '../adapters/moonshine/moonshine';
import { multicast } from '../misc/multicast';
import { useTranscriber } from './useTranscriber';
import { useTranscriberListeners } from './useTranscriberListeners';

afterEach(cleanup);

const session = () => {
  const emitter = mitt<MoonshineEvents>();
  const pending = Promise.withResolvers<StartedTranscriberAdapter>();
  const addAudioChunk = vi.fn();
  const start = vi.fn((_signal: AbortSignal) => pending.promise);
  const ready = () => act(async () => pending.resolve({ addAudioChunk }));
  return { emitter, start, ready, reject: pending.reject, addAudioChunk };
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

const liveInput = () => {
  let source!: ReadableStreamDefaultController<Float32Array>;
  const stream = new ReadableStream<Float32Array>({ start: controller => (source = controller) });
  const { subscribe: getStream } = multicast(stream);
  return { source, input: { getStream } };
};

it('finishes after EOF and the last submission, retaining the session for another input', async () => {
  const first = liveInput();
  const second = liveInput();
  const model = session();
  const write = Promise.withResolvers<void>();
  const finish = vi.fn(async () => {});
  model.addAudioChunk.mockReturnValueOnce(write.promise);
  model.start.mockResolvedValue({ addAudioChunk: model.addAudioChunk, finish });
  const adapter = { key: 'small', create: () => model };
  const { result, rerender } = renderHook(
    (input: typeof first.input) => useTranscriber({ adapter, input, sampleRate: 16000 }),
    { initialProps: first.input }
  );
  await act(async () => {});
  first.source.enqueue(new Float32Array([1]));
  first.source.close();
  const done = result.current.finish!();
  await vi.waitFor(() => expect(model.addAudioChunk).toHaveBeenCalledOnce());
  expect(finish).not.toHaveBeenCalled();
  write.resolve();
  await done;
  expect(finish).toHaveBeenCalledOnce();
  rerender(second.input);
  second.source.enqueue(new Float32Array([2]));
  second.source.close();
  await result.current.finish!();
  expect(finish).toHaveBeenCalledTimes(2);
  expect(model.start).toHaveBeenCalledOnce();
});

const streaming = () => {
  const first = session();
  const next = session();
  const { source, input } = liveInput();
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

it('shares one live input between hooks and keeps the remaining hook listening', async () => {
  const { source, input } = liveInput();
  const listen = (key: string) => {
    const model = session();
    const adapter = { key, create: () => model };
    const { unmount } = renderHook(() => useTranscriber({ adapter, input, sampleRate: 48_000 }));
    return { ...model, unmount };
  };
  const small = listen('small');
  const tiny = listen('tiny');
  await small.ready();
  await tiny.ready();
  const first = new Float32Array([0.25]);
  const second = new Float32Array([-0.5]);
  await act(async () => source.enqueue(first));
  expect(small.addAudioChunk).toHaveBeenCalledExactlyOnceWith(first, 48_000);
  expect(tiny.addAudioChunk).toHaveBeenCalledExactlyOnceWith(first, 48_000);
  small.unmount();
  await act(async () => source.enqueue(second));
  expect(small.addAudioChunk).toHaveBeenCalledOnce();
  expect(tiny.addAudioChunk).toHaveBeenNthCalledWith(2, second, 48_000);
  source.close();
});

it('keeps routing PCM to the current session when an obsolete start resolves late', async () => {
  const { first, next, replace, send, chunk } = streaming();
  replace();
  await next.ready();
  await first.ready();
  await act(async () => send());
  expect(first.addAudioChunk).not.toHaveBeenCalled();
  expect(next.addAudioChunk).toHaveBeenCalledExactlyOnceWith(chunk, 48_000);
});

it('ignores a download failure after switching to a different model', async () => {
  const { first, next, replace, result } = streaming();
  replace();
  await next.ready();
  await act(async () => first.reject(new Error('SDK download failed')));
  expect(result.current.state.status).toBe('active');
});

it('stops advertising readiness and feeding the old adapter on a key change', async () => {
  const { first, result, replace, send } = streaming();
  await first.ready();
  replace();
  expect.soft(result.current.state.status).not.toBe('active');
  await act(async () => send());
  expect(first.addAudioChunk).not.toHaveBeenCalled();
});

it('can read the same input after a model change', async () => {
  const { first, next, replace, send, chunk } = streaming();
  await first.ready();
  replace();
  await next.ready();
  await act(async () => send());
  expect(next.addAudioChunk).toHaveBeenCalledExactlyOnceWith(chunk, 48_000);
});

it('does not send an already-read chunk to a terminated worker after unmount', async () => {
  const { first, send, unmount } = streaming();
  await first.ready();
  await act(async () => {
    send();
    unmount();
  });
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
