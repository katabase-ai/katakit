import type { AudioProcessor, AudioProcessorSession } from './index';

const sdk = 'https://cdn.jsdelivr.net/npm/@shiguredo/rnnoise-wasm@2025.1.5/dist/rnnoise.js';
type State = { processFrame(frame: Float32Array): number; destroy(): void };
type Runtime = { Rnnoise: { load(): Promise<{ createDenoiseState(): State }> } };

// Convert a single 10 ms block between 441 and 480 samples without clock drift.
const convert = (input: Float32Array, length: number, scale: number) => {
  const result = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const position = (i * input.length) / length;
    const left = Math.floor(position);
    const a = input[left]!;
    const b = input[left + 1] ?? a;
    result[i] = (a + (b - a) * (position - left)) * scale;
  }
  return result;
};

/** Suppress noise locally at 44.1 or 48 kHz. Loads the pinned browser WASM module on startup. */
export const rnnoise = ({ moduleUrl = sdk } = {}): AudioProcessor => {
  return {
    key: `rnnoise:${moduleUrl}`,
    create(): AudioProcessorSession {
      let state: State;
      let block: Float32Array;
      let filled = 0;
      // RNNoise's analysis window and delayed spectrum each retain one frame.
      let delay = 2;
      let remaining = 0;
      const processFrame = (output: Float32Array[]) => {
        const frame = convert(block, 480, 32768);
        state.processFrame(frame);
        if (delay > 0) delay--;
        else {
          const samples = convert(frame, block.length, 1 / 32768);
          output.push(samples.subarray(0, remaining));
          remaining -= Math.min(remaining, samples.length);
        }
        filled = 0;
      };
      return {
        async start(rate, signal) {
          if (rate !== 44100 && rate !== 48000)
            throw new RangeError('RNNoise requires 44100 or 48000 Hz');
          block = new Float32Array(rate / 100);
          const { Rnnoise } = (await import(/* @vite-ignore */ moduleUrl)) as Runtime;
          signal.throwIfAborted();
          const runtime = await Rnnoise.load();
          signal.throwIfAborted();
          state = runtime.createDenoiseState();
        },
        process(input) {
          const output: Float32Array[] = [];
          remaining += input.length;
          for (let offset = 0; offset < input.length;) {
            const count = Math.min(block.length - filled, input.length - offset);
            block.set(input.subarray(offset, offset + count), filled);
            offset += count;
            filled += count;
            if (filled === block.length) processFrame(output);
          }
          return output;
        },
        flush() {
          const output: Float32Array[] = [];
          const frames = remaining ? delay + Math.ceil(remaining / block.length) : 0;
          for (let i = 0; i < frames; i++) {
            block.fill(0, filled);
            processFrame(output);
          }
          return output;
        },
        dispose() {
          state?.destroy();
        },
      };
    },
  };
};
