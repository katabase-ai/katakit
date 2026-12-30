import { expect, it, vi } from 'vitest';
import { multicast } from '../misc/multicast';
import { processAudio, rnnoise, type AudioProcessorSession } from './index';

const pcm = (...samples: number[]) => Float32Array.from(samples);
const live = () => {
  let source!: ReadableStreamDefaultController<Float32Array>;
  const { subscribe } = multicast(
    new ReadableStream<Float32Array>({
      start(c) {
        source = c;
      },
    })
  );
  return { source, getStream: subscribe, sampleRate: 48000 };
};
const collect = async (stream: ReadableStream<Float32Array>) => {
  const reader = stream.getReader();
  const result: number[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) return result;
    result.push(...value);
  }
};
const stage = (overrides: Partial<AudioProcessorSession> = {}): AudioProcessorSession => ({
  start() {},
  process: chunk => [chunk],
  flush: () => [],
  dispose: vi.fn(),
  ...overrides,
});

it('shares a run across readers and sends each flush through the remaining stages', async () => {
  const mic = live();
  const original = collect(mic.getStream());
  const process = vi.fn((chunk: Float32Array) => [chunk.map(x => x * 2)]);
  const clean = await processAudio(mic, [
    { key: 'buffer', create: () => stage({ flush: () => [pcm(3)] }) },
    { key: 'double', create: () => stage({ process, flush: () => [pcm(7)] }) },
  ]);
  const first = collect(clean.getStream());
  const second = collect(clean.getStream());
  await clean.getStream().cancel();
  mic.source.enqueue(pcm(1, 2));
  mic.source.close();
  expect(await original).toEqual([1, 2]);
  expect(await first).toEqual([2, 4, 6, 7]);
  expect(await second).toEqual([2, 4, 6, 7]);
  expect(process).toHaveBeenCalledTimes(2);
  await clean.done;
});

it('can stop before any reader subscribes without opening the input', async () => {
  const getStream = vi.fn();
  const session = stage();
  const clean = await processAudio({ sampleRate: 48000, getStream }, [
    { key: 'idle', create: () => session },
  ]);
  await clean.stop();
  expect(getStream).not.toHaveBeenCalled();
  expect(session.dispose).toHaveBeenCalledOnce();
});

it('reports a failed subscription once and releases every stage even if disposal fails', async () => {
  const error = new Error('subscription failed');
  const getStream = vi.fn(() => {
    throw error;
  });
  const first = stage();
  const second = stage({
    dispose() {
      throw new Error('dispose failed');
    },
  });
  const clean = await processAudio(
    { sampleRate: 48000, getStream },
    [first, second].map((session, i) => ({ key: String(i), create: () => session }))
  );
  const results = [clean.done, collect(clean.getStream()), collect(clean.getStream())];
  await Promise.all(results.map(async result => expect(result).rejects.toBe(error)));
  expect(getStream).toHaveBeenCalledOnce();
  expect(first.dispose).toHaveBeenCalledOnce();
});

it('aborts incomplete startup and releases sessions in reverse order', async () => {
  const controller = new AbortController();
  const loading = Promise.withResolvers<void>();
  const disposed: number[] = [];
  const start = processAudio(
    live(),
    [1, 2].map(i => ({
      key: String(i),
      create: () =>
        stage({
          start() {
            if (i === 2) {
              loading.resolve();
              return new Promise<void>(() => {});
            }
          },
          dispose() {
            disposed.push(i);
          },
        }),
    })),
    { signal: controller.signal }
  );
  await loading.promise;
  controller.abort();
  await expect(start).rejects.toMatchObject({ name: 'AbortError' });
  expect(disposed).toEqual([2, 1]);
});

it('stops during blocked processing without stopping the original subscription', async () => {
  const mic = live();
  const raw = collect(mic.getStream());
  const entered = Promise.withResolvers<void>();
  const session = stage({
    process: () => {
      entered.resolve();
      return new Promise<never>(() => {});
    },
  });
  const clean = await processAudio(mic, [{ key: 'blocked', create: () => session }]);
  const read = clean.getStream().getReader().read();
  mic.source.enqueue(pcm(1));
  await entered.promise;
  await Promise.all([clean.stop(), clean.stop()]);
  await expect(read).rejects.toMatchObject({ name: 'AbortError' });
  expect(session.dispose).toHaveBeenCalledOnce();
  mic.source.enqueue(pcm(2));
  mic.source.close();
  expect(await raw).toEqual([1, 2]);
});

it('fails the processed branch and keeps the original readable', async () => {
  const mic = live();
  const raw = collect(mic.getStream());
  const error = new Error('inference');
  const session = stage({
    process() {
      throw error;
    },
  });
  const clean = await processAudio(mic, [{ key: 'failure', create: () => session }]);
  const read = clean.getStream().getReader().read();
  mic.source.enqueue(pcm(1));
  await expect(read).rejects.toBe(error);
  await expect(clean.done).rejects.toBe(error);
  mic.source.enqueue(pcm(2));
  mic.source.close();
  expect(await raw).toEqual([1, 2]);
});

it('disconnects only the slow output reader', async () => {
  const mic = live();
  const clean = await processAudio(mic, []);
  const slow = clean.getStream({ maxQueuedChunks: 1 });
  const fast = collect(clean.getStream());
  mic.source.enqueue(pcm(1));
  mic.source.enqueue(pcm(2));
  mic.source.close();
  expect(await fast).toEqual([1, 2]);
  await expect(collect(slow)).rejects.toThrow('queue limit');
});

it('allows an active reader to drain a burst of frames from a large input block', async () => {
  const mic = live();
  const clean = await processAudio(mic, [
    {
      key: 'split',
      create: () => stage({ process: chunk => Array.from(chunk, value => pcm(value)) }),
    },
  ]);
  const read = collect(clean.getStream());
  mic.source.enqueue(new Float32Array(1100));
  mic.source.close();
  expect(await read).toHaveLength(1100);
});

it('bounds live microphone buffering during slow inference', async () => {
  const mic = live();
  const gate = Promise.withResolvers<Float32Array[]>();
  const clean = await processAudio(mic, [
    { key: 'slow', create: () => stage({ process: () => gate.promise }) },
  ]);
  const read = collect(clean.getStream());
  const raw = collect(mic.getStream());
  for (let i = 0; i < 520; i++) mic.source.enqueue(pcm(i));
  mic.source.close();
  expect(await raw).toHaveLength(520);
  gate.resolve([]);
  await expect(read).rejects.toThrow('queue limit');
});

it.each([44100, 48000])(
  'preserves duration and isolates irregular RNNoise frames at %i Hz',
  async sampleRate => {
    const definition = rnnoise({ moduleUrl: './fixtures/delayedRnnoise.ts' });
    const run = async (amplitude: number) => {
      const mic = live();
      const clean = await processAudio({ ...mic, sampleRate }, [definition]);
      const samples = collect(clean.getStream());
      for (const length of [1, 127, 1290, 40])
        mic.source.enqueue(new Float32Array(length).fill(amplitude));
      mic.source.close();
      const result = await samples;
      expect(result).toHaveLength(1458);
      expect(result.slice(0, -1)).toEqual(Array(1457).fill(amplitude));
      // At 44.1 kHz the final sample interpolates with zero padding.
      expect(result.at(-1)! / amplitude).toBeGreaterThan(0.75);
    };
    await Promise.all([run(0.5), run(-0.25)]);
  }
);

it('rejects unsupported rates before reading the input', async () => {
  const getStream = vi.fn();
  await expect(processAudio({ sampleRate: 16000, getStream }, [rnnoise()])).rejects.toThrow(
    '44100'
  );
  expect(getStream).not.toHaveBeenCalled();
});
