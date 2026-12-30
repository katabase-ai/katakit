import { resolveObjectURL } from 'node:buffer';
import { runInNewContext } from 'node:vm';
import { afterEach, expect, it, vi } from 'vitest';
import { createMicrophoneStream } from './index';

const mockMicrophone = () => {
  const track = {
    stop: vi.fn(),
    onended: null as null | (() => void),
    getSettings: vi.fn(() => ({ noiseSuppression: true })),
  };
  const mic = { getTracks: () => [track], getAudioTracks: () => [track] };
  const getUserMedia = vi.fn(async () => mic);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });

  const source = { connect: vi.fn(), disconnect: vi.fn() };
  const addModule = vi.fn(async (_url: string) => {});
  const closeContext = vi.fn(async () => {});
  vi.stubGlobal(
    'AudioContext',
    class {
      constructor(options?: AudioContextOptions) {
        this.sampleRate = options?.sampleRate ?? 48_000;
      }
      sampleRate: number;
      audioWorklet = { addModule };
      resume = async () => {};
      close = closeContext;
      createAnalyser = () => ({ fftSize: 2048 });
      createMediaStreamSource = () => source;
    }
  );
  const port = {
    onmessage: null as null | ((event: MessageEvent<Float32Array>) => void),
    close: vi.fn(),
  };
  const workletNode = vi.fn((_context: AudioContext, _name: string) => ({ port }));
  vi.stubGlobal('AudioWorkletNode', workletNode);
  return { track, getUserMedia, source, addModule, closeContext, port, workletNode };
};

afterEach(() => vi.unstubAllGlobals());

it('reports the actual browser setting even when the requested setting differs', async () => {
  const { getUserMedia } = mockMicrophone();
  const mic = await createMicrophoneStream({ noiseSuppression: false, sampleRate: 44100 });
  expect(mic.sampleRate).toBe(44100);
  expect(getUserMedia).toHaveBeenCalledWith({
    audio: { echoCancellation: true, noiseSuppression: false },
  });
  expect(mic.noiseSuppression).toBe(true);
  await mic.stop();
});

it('requests echo cancellation and noise suppression when opening the microphone', async () => {
  const { getUserMedia } = mockMicrophone();
  const { stop } = await createMicrophoneStream();
  await stop();

  expect(getUserMedia).toHaveBeenCalledWith({
    audio: { echoCancellation: true, noiseSuppression: true },
  });
});

it('shares ordered worklet buffers and keeps capturing when one reader cancels', async () => {
  const { port, track, closeContext, source, addModule, workletNode } = mockMicrophone();
  type Processor = { process(inputs: Float32Array[][]): boolean };
  const registerProcessor = vi.fn<(name: string, processor: new () => Processor) => void>();
  addModule.mockImplementation(async url => {
    const script = await resolveObjectURL(url)!.text();
    runInNewContext(script, {
      registerProcessor,
      AudioWorkletProcessor: class {
        port = {
          postMessage: (data: Float32Array) =>
            port.onmessage!(new MessageEvent('message', { data })),
        };
      },
    });
  });
  const { getStream, sampleRate, stop } = await createMicrophoneStream();
  const reader = getStream().getReader();
  const other = getStream().getReader();
  expect(sampleRate).toBe(48_000);
  const [name, Processor] = registerProcessor.mock.calls[0]!;
  expect(source.connect).toHaveBeenCalledWith(workletNode.mock.results[0]!.value);
  expect(workletNode.mock.calls[0]![1]).toBe(name);
  const processor = new Processor();
  const first = new Float32Array([0.25, -0.5]);
  const second = new Float32Array([0.75]);
  expect(processor.process([[]])).toBe(true);
  expect(processor.process([[first]])).toBe(true);
  expect(await reader.read()).toEqual({ value: first, done: false });
  expect(await other.read()).toEqual({ value: first, done: false });
  await reader.cancel();
  expect(track.stop).not.toHaveBeenCalled();
  expect(processor.process([[second]])).toBe(true);
  expect(await other.read()).toEqual({ value: second, done: false });
  await stop();
  expect(await other.read()).toEqual({ value: undefined, done: true });
  expect(port.close).toHaveBeenCalledOnce();
  expect(source.disconnect).toHaveBeenCalledOnce();
  expect(track.stop).toHaveBeenCalledOnce();
  expect(closeContext).toHaveBeenCalledOnce();
});

it('completes a pending read and releases the graph when the microphone track ends', async () => {
  const { track, port, source, closeContext } = mockMicrophone();
  const { getStream } = await createMicrophoneStream();
  const pending = getStream().getReader().read();
  track.onended!();
  expect(await pending).toEqual({ done: true, value: undefined });
  expect(port.close).toHaveBeenCalledOnce();
  expect(source.disconnect).toHaveBeenCalledOnce();
  expect(closeContext).toHaveBeenCalledOnce();
});

it('allows Pause to stop a locked stream and drain queued audio, even when cleanup stops it again', async () => {
  const { track, port, closeContext } = mockMicrophone();
  const microphone = await createMicrophoneStream();
  const reader = microphone.getStream().getReader();
  const chunk = new Float32Array([0.25]);
  port.onmessage!(new MessageEvent('message', { data: chunk }));

  await Promise.all([microphone.stop(), microphone.stop()]);
  expect(await reader.read()).toEqual({ value: chunk, done: false });
  expect(await reader.read()).toEqual({ value: undefined, done: true });
  await reader.cancel();
  expect(track.stop).toHaveBeenCalledOnce();
  expect(closeContext).toHaveBeenCalledOnce();
});

it('closes the audio context when microphone permission is denied', async () => {
  const { getUserMedia, addModule, closeContext } = mockMicrophone();
  const denied = new DOMException('Denied', 'NotAllowedError');
  getUserMedia.mockRejectedValue(denied);
  await expect(createMicrophoneStream()).rejects.toBe(denied);
  expect(addModule).not.toHaveBeenCalled();
  expect(closeContext).toHaveBeenCalledOnce();
});

it('releases the acquired track if the worklet fails to load', async () => {
  const { track, addModule, closeContext } = mockMicrophone();
  const error = new Error('Worklet failed to load');
  addModule.mockRejectedValue(error);
  await expect(createMicrophoneStream()).rejects.toBe(error);
  expect(track.stop).toHaveBeenCalledOnce();
  expect(closeContext).toHaveBeenCalledOnce();
});
