// Web Audio mixes the input to one channel. Pass it through to the speakers
// and send a copy to the main thread every 1,280 frames (80 ms at 16 kHz).
class PlaybackPCM extends AudioWorkletProcessor {
  frames = new Float32Array(1280);
  used = 0;

  process(inputs, outputs) {
    const mono = outputs[0][0];
    if (inputs[0][0]) mono.set(inputs[0][0]);
    for (const sample of mono) {
      this.frames[this.used++] = sample;
      if (this.used === this.frames.length) {
        this.port.postMessage(this.frames);
        this.used = 0;
      }
    }
    return true;
  }
}

registerProcessor('playback-pcm', PlaybackPCM);
