import { afterEach, expect, test, vi } from 'vitest';
import { createBrowserTranscriber, createMicrophoneTranscriber } from '../src/audio/transcriber';
import { deferred } from './helpers';

const mocks = vi.hoisted(() => ({
  adapters: [] as {
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    addAudioChunk: ReturnType<typeof vi.fn>;
    handlers: Map<string, (value: any) => void>;
  }[],
  microphone: vi.fn(),
}));
vi.mock('@katakit/transcription/browser', () => ({
  createMicrophoneStream: mocks.microphone,
}));
vi.mock('@katakit/transcription/adapters/moonshine', () => ({
  moonshine: () => {
    const handlers = new Map<string, (value: any) => void>();
    const adapter = {
      start: vi.fn(async () => {}),
      stop: vi.fn(async () => {}),
      addAudioChunk: vi.fn(),
      handlers,
      emitter: {
        on: (name: string, handler: (value: any) => void) => handlers.set(name, handler),
        off: (name: string) => handlers.delete(name),
      },
    };
    mocks.adapters.push(adapter);
    return adapter;
  },
}));

afterEach(() => {
  mocks.adapters.length = 0;
  mocks.microphone.mockReset();
});

test('stop keeps final callbacks attached until the recognizer drains and creates a fresh session', async () => {
  const onFinal = vi.fn();
  const onStop = vi.fn();
  const input = createBrowserTranscriber({ onFinal, onStop });
  await input.start({ sourceId: 'clip-1' });
  const first = mocks.adapters[0]!;
  const drain = deferred<void>();
  first.stop.mockImplementation(() => drain.promise);
  input.write(new Float32Array([0.1]), 16_000);
  const stopping = input.stop();
  first.handlers.get('segment')?.({ text: 'tail', startMs: 1, endMs: 3 });
  expect(onFinal).toHaveBeenCalledWith(
    expect.objectContaining({ sourceId: 'clip-1', text: 'tail', startMs: 1, endMs: 3 })
  );
  expect(onStop).not.toHaveBeenCalled();
  drain.resolve();
  await stopping;
  expect(onStop).toHaveBeenCalledOnce();
  await input.start({ sourceId: 'clip-2' });
  expect(mocks.adapters[1]!.start).toHaveBeenCalledOnce();
  await input.dispose();
});

test('stop does not wait for an uncancellable microphone permission dialog; a late grant is released', async () => {
  const permission = deferred<{
    stream: ReadableStream<Float32Array>;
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
    stream: new ReadableStream<Float32Array>(),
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
    stream: new ReadableStream<Float32Array>({ start: next => (controller = next) }),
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
  expect(adapter.stop).toHaveBeenCalledOnce();
  await input.dispose();
});
