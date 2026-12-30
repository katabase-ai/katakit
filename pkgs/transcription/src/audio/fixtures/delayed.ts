// Simulate the pinned WASM module's frame delay, without downloading model weights.
export const Rnnoise = {
  load: async () => ({
    createDenoiseState() {
      const delay = [new Float32Array(480), new Float32Array(480)];
      return {
        processFrame(frame: Float32Array) {
          if (frame.length !== 480) throw new Error('Expected 10 ms at 48 kHz');
          delay.push(frame.slice());
          frame.set(delay.shift()!);
        },
        destroy() {},
      };
    },
  }),
};
