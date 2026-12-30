import { EventLogPlugin, makeKatakit, type KatakitEvent } from '@katakit/core';
import { processAudio, rnnoise, type AudioProcessor } from '@katakit/transcription/audio';

export const rate = 48000;
export const seconds = 30;
export const tracks = ['Original', 'Processed', 'Removed'] as const;
export type Track = (typeof tracks)[number];
export type Signals = Record<Track, Float32Array>;

type Compared = KatakitEvent<{
  type: 'audioCompared';
  source: string;
  original: Float32Array;
  processed: Float32Array;
}>;

export const difference = (a: Float32Array, b: Float32Array) => a.map((x, i) => x - b[i]!);

// Each finished comparison owns its history. Replacing it drops both PCM buffers.
export const comparison = (history: Compared[] = []) => {
  const kit = makeKatakit({ plugins: [], existingEvents: history });
  const events = () => kit.getObservables(EventLogPlugin).events$.getAll() as Compared[];
  const project = (): Signals => {
    const event = events()[0];
    if (!event) throw new Error('No comparison available');
    const { original, processed } = event;
    return { Original: original, Processed: processed, Removed: difference(original, processed) };
  };
  const accept = (source: string, original: Float32Array, processed: Float32Array) => {
    if (events().length || !original.length || original.length !== processed.length)
      throw new Error('Expected one aligned pair of audio tracks.');
    const running = kit.start();
    try {
      const event: Omit<Compared, 'meta'> = { type: 'audioCompared', source, original, processed };
      running.getMethods(EventLogPlugin).emitEvent(event);
    } finally {
      running.stop();
    }
    return project();
  };
  return { accept, events, project };
};

export const compare = async (
  source: string,
  input: ReadableStream<Float32Array>,
  signal: AbortSignal,
  preview?: (signals: Signals, offset: number) => void,
  processor: AudioProcessor = rnnoise()
) => {
  const original = new Float32Array(rate * seconds);
  const processed = new Float32Array(original.length);
  let received = 0;
  let written = 0;
  const clean = await processAudio(
    {
      sampleRate: rate,
      getStream: () =>
        input.pipeThrough(
          new TransformStream<Float32Array, Float32Array>({
            transform(chunk, controller) {
              const part = chunk.subarray(0, original.length - received);
              original.set(part, received);
              received += part.length;
              controller.enqueue(part);
              if (received === original.length) controller.terminate();
            },
          })
        ),
    },
    [processor],
    { signal }
  );
  try {
    const reader = clean.getStream().getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      processed.set(value, written);
      if (preview) {
        const raw = original.subarray(written, written + value.length);
        preview({ Original: raw, Processed: value, Removed: difference(raw, value) }, written);
      }
      written += value.length;
    }
    signal.throwIfAborted();
    return comparison().accept(source, original.slice(0, received), processed.slice(0, written));
  } finally {
    await clean.stop();
  }
};

export const clipStream = (buffer: AudioBuffer) => {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
    buffer.getChannelData(i)
  );
  let offset = 0;
  return new ReadableStream<Float32Array>({
    pull(controller) {
      if (offset >= buffer.length) return controller.close();
      const chunk = new Float32Array(Math.min(4800, buffer.length - offset));
      for (const channel of channels) {
        for (let i = 0; i < chunk.length; i++)
          chunk[i] = chunk[i]! + channel[offset + i]! / channels.length;
      }
      offset += chunk.length;
      controller.enqueue(chunk);
    },
  });
};
