// Test-only RNNoise module: delay two frames without loading WASM or modifying samples.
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
