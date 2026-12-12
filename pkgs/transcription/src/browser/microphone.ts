import { captureTraceEnabled, traceCapture } from '../captureTrace';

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

export const createMicrophoneStream = async () => {
  const startedAt = performance.now();
  traceCapture('microphone.create');
  const audioContext = new AudioContext();
  traceCapture('audio-context.created', {
    state: audioContext.state,
    sampleRate: audioContext.sampleRate,
  });
  if (captureTraceEnabled())
    audioContext.addEventListener('statechange', () =>
      traceCapture('audio-context.state', { state: audioContext.state })
    );

  const workletUrl = makeWorkletUrl();

  let mic: MediaStream | undefined;
  let healthTimer: ReturnType<typeof setInterval> | undefined;

  try {
    await audioContext.resume();
    traceCapture('audio-context.resumed', { state: audioContext.state });
    traceCapture('microphone.permission.request');
    mic = await getMicMediaStream();
    const track = mic.getAudioTracks()[0]!;
    traceCapture('microphone.permission.granted', {
      elapsedMs: Math.round(performance.now() - startedAt),
      trackState: track.readyState,
      muted: track.muted,
      enabled: track.enabled,
    });
    if (captureTraceEnabled()) {
      track.addEventListener('mute', () => traceCapture('microphone.track.muted'));
      track.addEventListener('unmute', () => traceCapture('microphone.track.unmuted'));
      track.addEventListener('ended', () => traceCapture('microphone.track.ended'));
    }
    await audioContext.audioWorklet.addModule(workletUrl);
    traceCapture('microphone.worklet.loaded', {
      elapsedMs: Math.round(performance.now() - startedAt),
      contextState: audioContext.state,
      trackState: track.readyState,
    });

    const source = audioContext.createMediaStreamSource(mic);

    const readLevel = createGetLevel({ audioContext, source });
    let levelReads = 0;
    let peakLevel = 0;
    const getLevel = () => {
      const level = readLevel();
      levelReads++;
      peakLevel = Math.max(peakLevel, level);
      return level;
    };

    const node = new AudioWorkletNode(audioContext, 'mic', { numberOfOutputs: 0 });
    if (captureTraceEnabled())
      node.addEventListener('processorerror', () =>
        traceCapture('microphone.worklet.processor-error')
      );
    let frames = 0;
    let samples = 0;

    let closing: Promise<void> | undefined;
    const close = () => {
      if (closing) return closing;
      if (healthTimer) clearInterval(healthTimer);
      traceCapture('microphone.close', {
        elapsedMs: Math.round(performance.now() - startedAt),
        trackState: track.readyState,
        contextState: audioContext.state,
        frames,
        samples,
      });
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
          frames++;
          samples += event.data.length;
          controller.enqueue(event.data);
        };
        track.onended = stop;
        source.connect(node);
        traceCapture('microphone.stream.connected', {
          trackState: track.readyState,
          contextState: audioContext.state,
          sampleRate: audioContext.sampleRate,
        });
      },
      cancel: close,
    });

    if (captureTraceEnabled())
      healthTimer = setInterval(() => {
        traceCapture('microphone.health', {
          trackState: track.readyState,
          muted: track.muted,
          enabled: track.enabled,
          contextState: audioContext.state,
          frames,
          samples,
          levelReads,
          peakLevel: Number(peakLevel.toFixed(4)),
        });
        frames = 0;
        samples = 0;
        levelReads = 0;
        peakLevel = 0;
      }, 2000);

    return { stream, sampleRate: audioContext.sampleRate, getLevel, stop };
  } catch (error) {
    traceCapture('microphone.create.failed', {
      elapsedMs: Math.round(performance.now() - startedAt),
      errorName: error instanceof Error ? error.name : 'Unknown',
    });
    if (healthTimer) clearInterval(healthTimer);
    for (const track of mic?.getTracks() ?? []) {
      track.stop();
    }
    await audioContext.close();
    throw error;
  } finally {
    URL.revokeObjectURL(workletUrl);
  }
};
