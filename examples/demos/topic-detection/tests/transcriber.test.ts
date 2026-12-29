import { afterEach, expect, test, vi } from 'vitest';
import { createBrowserTranscriber, createMicrophoneTranscriber } from '../src/audio/transcriber';
import { deferred } from './helpers';

const mocks = vi.hoisted(() => ({
  adapters: [] as {
    start: ReturnType<typeof vi.fn>;
    addAudioChunk: ReturnType<typeof vi.fn>;
    signal?: AbortSignal;
    handlers: Map<string, (value: any) => void>;
  }[],
  microphone: vi.fn(),
}));
vi.mock('@katakit/transcription/browser', () => ({
  createMicrophoneStream: mocks.microphone,
}));
vi.mock('@katakit/transcription/adapters/moonshine', () => ({
  moonshine: () => {
    return {
      create: () => {
        const handlers = new Map<string, (value: any) => void>();
        const adapter = {
          start: vi.fn(async (signal: AbortSignal) => {
            adapter.signal = signal;
            return { addAudioChunk: adapter.addAudioChunk };
          }),
          addAudioChunk: vi.fn(async () => {}),
          signal: undefined as AbortSignal | undefined,
          handlers,
          emitter: {
            on: (name: string, handler: (value: any) => void) => handlers.set(name, handler),
            off: (name: string) => handlers.delete(name),
          },
        };
        mocks.adapters.push(adapter);
        return adapter;
      },
    };
  },
}));

afterEach(() => {
  mocks.adapters.length = 0;
  mocks.microphone.mockReset();
});

test('native finish delivers the last words before stop and reuses the loaded model', async () => {
  const onFinal = vi.fn();
  const input = createBrowserTranscriber({ onFinal });
  const adapter = mocks.adapters[0]!;
  const finish = vi.fn(async () => {
    adapter.handlers.get('segment')?.({ text: 'tail', startMs: 1, endMs: 3 });
  });
  adapter.start.mockResolvedValue({ addAudioChunk: adapter.addAudioChunk, finish });
  for (const sourceId of ['one', 'two']) {
    await input.start({ sourceId });
    input.write(new Float32Array([0.1]), 16_000);
    await input.stop();
    expect(onFinal).toHaveBeenLastCalledWith(expect.objectContaining({ sourceId, text: 'tail' }));
  }
  expect(adapter.start).toHaveBeenCalledOnce();
  expect(adapter.addAudioChunk).toHaveBeenCalledTimes(2);
  expect(finish).toHaveBeenCalledTimes(2);
  await input.dispose();
});

test('legacy stop keeps final callbacks attached until the recognizer drains and creates a fresh session', async () => {
  const onFinal = vi.fn();
  const onTurnEnd = vi.fn();
  const onStop = vi.fn();
  const input = createBrowserTranscriber({ onFinal, onTurnEnd, onStop });
  await input.start({ sourceId: 'clip-1' });
  const first = mocks.adapters[0]!;
  const drain = deferred<void>();
  first.addAudioChunk.mockImplementationOnce(async () => {
    await drain.promise;
    first.handlers.get('segment')?.({ text: 'tail', startMs: 1, endMs: 3 });
    first.handlers.get('turnEnd')?.(undefined);
  });
  input.write(new Float32Array([0.1]), 16_000);
  const stopping = input.stop();
  expect(onStop).not.toHaveBeenCalled();
  expect(first.signal?.aborted).toBe(false);
  drain.resolve();
  await stopping;
  expect(first.addAudioChunk).toHaveBeenCalledOnce();
  expect(onFinal).toHaveBeenCalledOnce();
  expect(onFinal).toHaveBeenCalledWith(
    expect.objectContaining({ sourceId: 'clip-1', text: 'tail', startMs: 1, endMs: 3 })
  );
  expect(onTurnEnd).toHaveBeenCalledWith('clip-1');
  expect(first.signal?.aborted).toBe(true);
  expect(onStop).toHaveBeenCalledOnce();
  await input.start({ sourceId: 'clip-2' });
  expect(mocks.adapters[1]!.start).toHaveBeenCalledOnce();
  await input.dispose();
});

test('stop cancels a pending model load without waiting for its download', async () => {
  const onStop = vi.fn();
  const input = createBrowserTranscriber({ onFinal: vi.fn(), onStop });
  const adapter = mocks.adapters[0]!;
  adapter.start.mockImplementation(
    (signal: AbortSignal) =>
      new Promise((_resolve, reject) => {
        adapter.signal = signal;
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      })
  );
  const starting = input.start();
  // Observe the rejection immediately; assert it after stop completes.
  const outcome = (async () => {
    try {
      await starting;
    } catch (error) {
      return error;
    }
  })();
  await vi.waitFor(() => expect(adapter.start).toHaveBeenCalledOnce());
  await input.stop();
  await expect(outcome).resolves.toMatchObject({ name: 'AbortError' });
  expect(adapter.signal?.aborted).toBe(true);
  expect(onStop).toHaveBeenCalledOnce();
  await input.dispose();
});

test('stop does not wait for an uncancellable microphone permission dialog; a late grant is released', async () => {
  const permission = deferred<{
    getStream: () => ReadableStream<Float32Array>;
    sampleRate: number;
    getLevel: () => number;
    stop: () => Promise<void>;
  }>();
  mocks.microphone.mockReturnValue(permission.promise);
  const input = createMicrophoneTranscriber({ onFinal: vi.fn() });
  const starting = input.start({ sourceId: 'mic' });
  await vi.waitFor(() => expect(mocks.microphone).toHaveBeenCalledOnce());
  await input.stop();
  await starting;
  const stop = vi.fn(async () => {});
  permission.resolve({
    getStream: () => new ReadableStream<Float32Array>(),
    sampleRate: 16_000,
    getLevel: () => 0,
    stop,
  });
  await vi.waitFor(() => expect(stop).toHaveBeenCalledOnce());
  await input.dispose();
});

test('recognizer still closes if stopping the microphone stream fails', async () => {
  let controller!: ReadableStreamDefaultController<Float32Array>;
  mocks.microphone.mockResolvedValue({
    getStream: () => new ReadableStream<Float32Array>({ start: next => (controller = next) }),
    sampleRate: 16_000,
    getLevel: () => 0,
    stop: vi.fn(async () => {
      controller.close();
      throw new Error('Stream failed to close');
    }),
  });
  const input = createMicrophoneTranscriber({ onFinal: vi.fn() });
  await input.start();
  const adapter = mocks.adapters[0]!;
  await expect(input.stop()).rejects.toThrow('Stream failed to close');
  expect(adapter.signal?.aborted).toBe(true);
  await input.dispose();
});
