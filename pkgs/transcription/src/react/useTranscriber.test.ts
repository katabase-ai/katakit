// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import mitt from 'mitt';
import { afterEach, expect, it, vi } from 'vitest';
import type { StartedTranscriberAdapter, TranscriberAdapter } from '../adapters/adapter';
import type { MoonshineEvents } from '../adapters/moonshine/moonshine';
import { multicast } from '../misc/multicast';
import { useTranscriber } from './useTranscriber';
import { useTranscriberListeners } from './useTranscriberListeners';
import { useProcessedAudio } from './useProcessedAudio';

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

it('records original samples while a recognizer reads only the processed branch', async () => {
  const { source, input } = liveInput();
  const recorder = input.getStream().getReader();
  const model = session();
  const adapter = { key: 'test', create: () => model };
  const { result, unmount } = renderHook(() => {
    const clean = useProcessedAudio({ ...input, sampleRate: 48000 }, [
      {
        key: 'attenuate',
        create: () => ({
          start() {},
          process: chunk => [chunk.map(x => x / 2)],
          flush: () => [Float32Array.of(0.125)],
          dispose() {},
        }),
      },
    ]);
    useTranscriber({ adapter, input: clean, sampleRate: clean.sampleRate });
    return clean;
  });
  await model.ready();
  await act(async () => source.enqueue(Float32Array.of(0.5)));
  expect((await recorder.read()).value).toEqual(Float32Array.of(0.5));
  expect(model.addAudioChunk).toHaveBeenCalledExactlyOnceWith(Float32Array.of(0.25), 48000);
  await act(async () => source.close());
  expect(model.addAudioChunk).toHaveBeenLastCalledWith(Float32Array.of(0.125), 48000);
  expect(result.current.status).toBe('ended');
  unmount();
});

it('recovers from a failed input when a new stream replaces it', async () => {
  const first = liveInput();
  const next = liveInput();
  const model = session();
  const adapter = { key: 'test', create: () => model };
  const { result, rerender, unmount } = renderHook(
    input => useTranscriber({ adapter, input, sampleRate: 48000 }),
    { initialProps: first.input }
  );
  await model.ready();
  await act(async () => first.source.error(new Error('processing failed')));
  expect(result.current.state.status).toBe('error');
  rerender(next.input);
  await act(async () => next.source.enqueue(Float32Array.of(0.5)));
  expect(result.current.state.status).toBe('active');
  expect(model.addAudioChunk).toHaveBeenCalledOnce();
  unmount();
  next.source.close();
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
