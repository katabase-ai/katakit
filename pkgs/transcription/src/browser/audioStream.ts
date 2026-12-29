import { createInput, type AudioInput, type AudioStream } from './audioInput';
import { multicast } from '../misc/multicast';

type Source = {
  connect(context: AudioContext): AudioNode;
  play?(): Promise<void>;
};

// Post every render quantum. The acknowledgement follows all previously posted PCM
// on the same port, including messages still queued when the owner calls stop.
const worklet = `
registerProcessor('katakit-pcm', class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.port.onmessage = () => {
      this.finished = true;
      this.port.postMessage('flushed');
    };
  }
  process(inputs) {
    if (this.finished) return false;
    const samples = inputs[0]?.[0];
    if (samples?.length) this.port.postMessage(samples);
    return true;
  }
});`;

export const browserInput = (
  acquire: (signal: AbortSignal, end: (error?: Error) => void) => Promise<Source>
): AudioInput => {
  return createInput<AudioStream>(end => {
    const context = new AudioContext();
    const controller = new AbortController();
    const { signal } = controller;
    let source: Source;
    let node: AudioNode | undefined;
    let processor: AudioWorkletNode | undefined;
    let output: ReadableStreamDefaultController<Float32Array> | undefined;
    let flush: PromiseWithResolvers<void> | undefined;
    let failed = false;
    let level = 0;
    return {
      async prepare() {
        // Neither operation may wait for the other to consume user activation.
        [source] = await Promise.all([acquire(signal, end), context.resume()]);
      },
      async start() {
        const url = URL.createObjectURL(new Blob([worklet], { type: 'text/javascript' }));
        try {
          await context.audioWorklet.addModule(url);
        } finally {
          URL.revokeObjectURL(url);
        }
        signal.throwIfAborted();
        node = source.connect(context);
        processor = new AudioWorkletNode(context, 'katakit-pcm', {
          numberOfOutputs: 0,
          channelCount: 1,
          channelCountMode: 'explicit',
        });
        const pcm = multicast(
          new ReadableStream<Float32Array>({
            start(stream) {
              output = stream;
            },
          })
        );
        processor.onprocessorerror = () => {
          failed = true;
          const error = new Error('Audio processing failed.');
          flush?.reject(error);
          end(error);
        };
        processor.port.onmessage = ({ data }: MessageEvent<Float32Array | 'flushed'>) => {
          if (data === 'flushed') return flush?.resolve();
          let sum = 0;
          for (const value of data) sum += value * value;
          level = Math.sqrt(sum / data.length);
          output!.enqueue(data);
        };
        node.connect(processor);
        let playing = false;
        return {
          sampleRate: context.sampleRate,
          getLevel: () => level,
          getStream() {
            const reader = pcm.subscribe();
            // React may attach the first reader well after start() resolves.
            if (source.play && !playing && !signal.aborted) {
              playing = true;
              const play = source.play;
              void (async () => {
                try {
                  await play();
                } catch (error) {
                  end(error instanceof Error ? error : new Error(String(error)));
                }
              })();
            }
            return reader;
          },
        };
      },
      async stop() {
        controller.abort();
        node?.disconnect();
        try {
          if (processor && !failed && context.state === 'running') {
            flush = Promise.withResolvers<void>();
            const changed = () => {
              if (context.state !== 'running') flush?.resolve();
            };
            const timeout = setTimeout(
              () => flush?.reject(new Error('Audio flush timed out.')),
              2000
            );
            context.addEventListener('statechange', changed);
            try {
              processor.port.postMessage('flush');
              await flush.promise;
            } finally {
              clearTimeout(timeout);
              context.removeEventListener('statechange', changed);
            }
          }
        } finally {
          if (processor) {
            processor.onprocessorerror = null;
            processor.port.onmessage = null;
            processor.port.close();
          }
          output?.close();
          level = 0;
          if (context.state !== 'closed') await context.close();
        }
      },
    };
  });
};
