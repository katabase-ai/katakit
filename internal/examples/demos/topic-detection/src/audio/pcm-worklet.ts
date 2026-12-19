declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare const registerProcessor: (name: string, processor: typeof AudioWorkletProcessor) => void;

/** Local media adapter. The connected output is silent; clip playback has a separate output. */
class TopicPcm extends AudioWorkletProcessor {
  samples = new Float32Array(2048);
  used = 0;

  constructor() {
    super();
    this.port.onmessage = () => {
      this.emit();
      this.port.postMessage({ type: 'flushed' });
    };
  }

  emit() {
    if (!this.used) return;
    const samples = this.samples.slice(0, this.used);
    this.port.postMessage({ type: 'audio', samples }, [samples.buffer]);
    this.used = 0;
  }

  process(inputs: Float32Array[][]) {
    const channels = inputs[0];
    if (channels?.length) {
      for (let frame = 0; frame < channels[0]!.length; frame++) {
        let mono = 0;
        for (const channel of channels) mono += channel[frame]! / channels.length;
        this.samples[this.used++] = mono;
        if (this.used === this.samples.length) this.emit();
      }
    }
    return true;
  }
}

registerProcessor('topic-pcm', TopicPcm);
