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

const getMicMediaStream = async () => {
  return await navigator.mediaDevices.getUserMedia({ audio: true });
};

export const createMicrophoneStream = async () => {
  const audioContext = new AudioContext();

  const workletUrl = makeWorkletUrl();

  let mic: MediaStream | undefined;

  try {
    await audioContext.resume();
    mic = await getMicMediaStream();
    await audioContext.audioWorklet.addModule(workletUrl);

    const track = mic.getAudioTracks()[0]!;
    const source = audioContext.createMediaStreamSource(mic);
    const node = new AudioWorkletNode(audioContext, 'mic', { numberOfOutputs: 0 });

    const stop = () => {
      track.onended = null;
      node.port.onmessage = null;
      node.port.close();
      source.disconnect();
      track.stop();
      return audioContext.close();
    };

    const stream = new ReadableStream<Float32Array>({
      start(controller) {
        node.port.onmessage = (event: MessageEvent<Float32Array>) => {
          controller.enqueue(event.data);
        };
        track.onended = () => {
          controller.close();
          void stop();
        };
        source.connect(node);
      },
      cancel: stop,
    });

    return { stream, sampleRate: audioContext.sampleRate, stop };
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
