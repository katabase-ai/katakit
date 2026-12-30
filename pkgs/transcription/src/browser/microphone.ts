import { multicast } from '../misc/multicast';

const makeWorkletUrl = () =>
  URL.createObjectURL(
    new Blob(
      [
        `
          registerProcessor("mic", class extends AudioWorkletProcessor {
            process(inputs) {
              const samples = inputs[0][0];
              if (samples?.length) this.port.postMessage(samples);
              return true;
            }
          });
        `,
      ],
      { type: 'text/javascript' }
    )
  );

const getMicMediaStream = async (noiseSuppression: boolean) => {
  return await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression },
  });
};

const createGetLevel = ({
  audioContext,
  source,
}: {
  audioContext: AudioContext;
  source: MediaStreamAudioSourceNode;
}) => {
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);

  const waveform = new Float32Array(analyser.fftSize);

  const readLevel = () => {
    analyser.getFloatTimeDomainData(waveform);

    let sumSquares = 0;
    for (const sample of waveform) sumSquares += sample * sample;
    return Math.sqrt(sumSquares / waveform.length);
  };

  return readLevel;
};

/** Open one microphone. Browser noise suppression defaults to requested; inspect the reported setting on the handle. */
export const createMicrophoneStream = async ({
  noiseSuppression = true,
  sampleRate,
}: { noiseSuppression?: boolean; sampleRate?: number } = {}) => {
  const audioContext = new AudioContext(sampleRate === undefined ? undefined : { sampleRate });

  const workletUrl = makeWorkletUrl();

  let mic: MediaStream | undefined;

  try {
    await audioContext.resume();
    mic = await getMicMediaStream(noiseSuppression);
    await audioContext.audioWorklet.addModule(workletUrl);

    const track = mic.getAudioTracks()[0]!;
    const source = audioContext.createMediaStreamSource(mic);

    const getLevel = createGetLevel({ audioContext, source });

    const node = new AudioWorkletNode(audioContext, 'mic', { numberOfOutputs: 0 });

    let closing: Promise<void> | undefined;
    const close = () => {
      if (closing) return closing;
      track.onended = null;
      node.port.onmessage = null;
      node.port.close();
      source.disconnect();
      track.stop();
      closing = audioContext.close();
      return closing;
    };

    let controller: ReadableStreamDefaultController<Float32Array>;
    const stop = () => {
      if (!closing) controller.close();
      return close();
    };

    const stream = new ReadableStream<Float32Array>({
      start(streamController) {
        controller = streamController;
        node.port.onmessage = (event: MessageEvent<Float32Array>) => {
          controller.enqueue(event.data);
        };
        track.onended = stop;
        source.connect(node);
      },
      cancel: close,
    });

    const { subscribe: getStream } = multicast(stream);
    const reported = track.getSettings?.().noiseSuppression;

    return {
      getStream,
      sampleRate: audioContext.sampleRate,
      getLevel,
      stop,
      ...(reported === undefined ? {} : { noiseSuppression: reported }),
    };
  } catch (error) {
    for (const track of mic?.getTracks() ?? []) {
      track.stop();
    }
    await audioContext.close();
    throw error;
  } finally {
    URL.revokeObjectURL(workletUrl);
  }
};
