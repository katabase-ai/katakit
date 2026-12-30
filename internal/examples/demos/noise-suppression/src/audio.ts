import worklet from './capture.js?url';
import { createMicrophoneSession, createMicrophoneStream } from '@katakit/transcription/browser';
import { clipStream, rate, seconds, tracks, type Signals, type Track } from './comparison';

// Decode once so both hosts can seek through the aligned result without playing the source aloud.
export const decodeClip = async (source: File | string, signal: AbortSignal) => {
  if (typeof source !== 'string' && source.size > 64 * 1024 * 1024)
    throw new Error('Choose a clip smaller than 64 MB.');
  const data = typeof source === 'string' ? await fetch(source, { signal }) : source;
  const bytes = await data.arrayBuffer();
  signal.throwIfAborted();
  const buffer = await new OfflineAudioContext(1, 1, rate).decodeAudioData(bytes);
  signal.throwIfAborted();
  return { duration: buffer.duration, stream: clipStream(buffer) };
};

type Input = {
  stream: ReadableStream<Float32Array>;
  stop: () => void | Promise<void>;
  suppression?: boolean;
};
type TabInput = (context: AudioContext, signal: AbortSignal) => Promise<Input>;

export const createInputs = (
  openTab: TabInput = captureTab,
  openMic = () => createMicrophoneStream({ noiseSuppression: false, sampleRate: rate })
) => {
  const mic = createMicrophoneSession(openMic);
  let active: AbortController | undefined;
  let stopping = Promise.resolve();
  const stopCapture = () => active?.abort();
  const capture = async (context: AudioContext, tab: boolean, signal: AbortSignal) => {
    stopCapture();
    const operation = new AbortController();
    active = operation;
    const cancel = () => operation.abort();
    signal.addEventListener('abort', cancel, { once: true });
    let input: Input | undefined;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      if (active !== operation) return;
      active = undefined;
      clearTimeout(deadline);
      signal.removeEventListener('abort', cancel);
      stopping = Promise.resolve(tab ? input?.stop() : mic.disable());
    };
    operation.signal.addEventListener('abort', stop, { once: true });
    try {
      signal.throwIfAborted();
      if (tab) input = await openTab(context, operation.signal);
      else {
        const handle = await mic.enable();
        operation.signal.throwIfAborted();
        if (!handle || handle.sampleRate !== rate)
          throw new Error('48 kHz capture is unavailable.');
        input = {
          stream: handle.getStream({ maxQueuedChunks: 12000 }),
          suppression: handle.noiseSuppression,
          stop,
        };
      }
      operation.signal.throwIfAborted();
      // Release even if the processor is still downloading or the source goes silent.
      deadline = setTimeout(stop, seconds * 1000);
      return { ...input, stop };
    } catch (error) {
      stop();
      throw error;
    }
  };
  return {
    capture,
    decodeClip,
    stopCapture,
    close: async () => {
      stopCapture();
      await stopping;
    },
  };
};

const captureTab: TabInput = async (context, signal) => {
  const media = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
  let node: AudioWorkletNode | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let end: (() => void) | undefined;
  const stop = () => {
    if (node) {
      node.port.onmessage = null;
      node.port.close();
      node.disconnect();
    }
    source?.disconnect();
    for (const track of media.getTracks()) track.stop();
    signal.removeEventListener('abort', stop);
    end?.();
    end = undefined;
  };
  try {
    signal.throwIfAborted();
    const track = media.getAudioTracks()[0];
    if (!track) throw new Error('Choose a browser tab and enable Share tab audio.');
    signal.addEventListener('abort', stop, { once: true });
    await context.audioWorklet.addModule(worklet);
    signal.throwIfAborted();
    source = context.createMediaStreamSource(media);
    const sink = new AudioWorkletNode(context, 'capture', {
      numberOfOutputs: 0,
      channelCount: 1,
      channelCountMode: 'explicit',
    });
    node = sink;
    const stream = new ReadableStream<Float32Array>(
      {
        start(controller) {
          end = () => controller.close();
          sink.port.onmessage = ({ data }) => {
            if (!end) return;
            if (!controller.desiredSize) {
              end = undefined;
              controller.error(new Error('Audio processing fell behind. Try recording again.'));
              stop();
            } else controller.enqueue(data);
          };
        },
        cancel() {
          end = undefined;
          stop();
        },
      },
      { highWaterMark: Math.ceil((rate * seconds) / 128) }
    );
    for (const t of media.getTracks()) t.onended = stop;
    if (track.readyState === 'ended') stop();
    else source.connect(node);
    return { stream, stop };
  } catch (error) {
    stop();
    throw error;
  }
};

// All three signals start on the same audio clock. Switching only changes gains.
export const mixer = (context: AudioContext) => {
  const gains = tracks.map(() => {
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(context.destination);
    return gain;
  });
  const playing = new Set<AudioBufferSourceNode>();
  let next = 0;
  const select = (track?: Track) => {
    gains.forEach((gain, i) => {
      gain.gain.setTargetAtTime(tracks[i] === track ? 1 : 0, context.currentTime, 0.004);
    });
  };
  const stop = () => {
    for (const node of playing) {
      node.stop();
      node.disconnect();
    }
    playing.clear();
    next = 0;
  };
  const play = (signals: Signals, offset = 0, live = false) => {
    const when = live ? Math.max(context.currentTime + 0.02, next) : context.currentTime;
    tracks.forEach((name, i) => {
      const samples = signals[name];
      const buffer = context.createBuffer(1, samples.length, rate);
      buffer.getChannelData(0).set(samples);
      const node = context.createBufferSource();
      node.buffer = buffer;
      node.connect(gains[i]!);
      node.onended = () => playing.delete(node);
      playing.add(node);
      node.start(when, offset);
    });
    next = when + signals.Original.length / rate - offset;
    return when - offset;
  };
  return { select, play, stop };
};
