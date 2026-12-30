import { expect, it, vi } from 'vitest';
import { compare, comparison, clipStream, rate, seconds } from '../src/comparison';
import { createInputs } from '../src/audio';

const controlled = () => ({
  key: 'controlled',
  create: vi.fn(() => ({
    start() {},
    process: (chunk: Float32Array) => [chunk.map(x => x / 2)],
    flush: () => [],
    dispose: vi.fn(),
  })),
});

it('reconstructs all three tracks from one accepted comparison without processing again', () => {
  const log = comparison();
  const raw = Float32Array.of(-0.5, 0.25);
  const clean = Float32Array.of(-0.25, 0.125);
  const signals = log.accept('clip', raw, clean);
  expect(signals.Removed).toEqual(Float32Array.of(-0.25, 0.125));
  const history = log.events();
  const restored = comparison(history);
  expect(restored.project()).toEqual(signals);
  expect(restored.events()).toEqual(history);
  expect(() => restored.accept('clip', raw, clean)).toThrow('one aligned pair');
  expect(() => comparison().accept('clip', raw, new Float32Array())).toThrow('one aligned pair');
});

it('downmixes a stereo clip, preserves the last partial block and previews aligned samples', async () => {
  const channel = new Float32Array(4801).fill(0.5);
  const clip = clipStream({
    length: channel.length,
    numberOfChannels: 2,
    getChannelData: (index: number) => (index ? new Float32Array(channel.length) : channel),
  } as AudioBuffer);
  const preview = vi.fn();
  const processor = controlled();
  const result = await compare('clip', clip, new AbortController().signal, preview, processor);
  expect(result.Original).toEqual(new Float32Array(4801).fill(0.25));
  expect(result.Processed).toEqual(result.Removed);
  expect(preview.mock.calls[1]?.[1]).toBe(4800);
  expect(preview.mock.calls[1]?.[0].Processed).toEqual(Float32Array.of(0.125));
  expect(processor.create.mock.results[0]?.value.dispose).toHaveBeenCalledOnce();
});

it('bounds recording length and cancels a continuous source', async () => {
  const cancel = vi.fn();
  const stream = new ReadableStream<Float32Array>({
    pull(c) {
      c.enqueue(new Float32Array(11000));
    },
    cancel,
  });
  const result = await compare(
    'tab',
    stream,
    new AbortController().signal,
    undefined,
    controlled()
  );
  expect(result.Removed.length).toBe(rate * seconds);
  expect(cancel).toHaveBeenCalledOnce();
});

it('releases a microphone granted after replacing the source', async () => {
  const stop = vi.fn(async () => {});
  const handle = {
    stop,
    sampleRate: rate,
    getStream: () => new ReadableStream<Float32Array>(),
    getLevel: () => 0,
  };
  const grant = Promise.withResolvers<typeof handle>();
  const { capture } = createInputs(undefined, () => grant.promise);
  const controller = new AbortController();
  const pending = capture({} as AudioContext, false, controller.signal);
  controller.abort();
  grant.resolve(handle);
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  expect(stop).toHaveBeenCalledOnce();
});
