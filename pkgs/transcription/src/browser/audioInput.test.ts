import { afterEach, expect, it, vi } from 'vitest';
import { createFileAudioInput, createMicrophoneInput, createTabAudioInput } from './index';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const grant = () => {
  const audio = { stop: vi.fn(), onended: null as null | (() => void) };
  const video = { stop: vi.fn(), onended: null as null | (() => void) };
  const stream = { getTracks: () => [audio, video], getAudioTracks: () => [audio] };
  return { stream, video, audio };
};

const browser = () => {
  const tab = grant();
  const getDisplayMedia = vi.fn(async () => tab.stream);
  const getUserMedia = vi.fn(async () => grant().stream);
  vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia, getUserMedia } });
  const source = { connect: vi.fn(), disconnect: vi.fn() };
  const close = vi.fn(async () => {});
  const addModule = vi.fn(async () => {});
  vi.stubGlobal(
    'AudioContext',
    class extends EventTarget {
      state = 'running';
      sampleRate = 48000;
      resume = async () => {};
      close = close;
      audioWorklet = { addModule };
      createMediaStreamSource = () => source;
      createMediaElementSource = () => source;
    }
  );
  const ports: Port[] = [];
  class Port {
    onmessage!: (event: { data: Float32Array | string }) => void;
    postMessage = vi.fn(() => this.onmessage({ data: 'flushed' }));
    close = vi.fn();
  }
  vi.stubGlobal(
    'AudioWorkletNode',
    class {
      port = new Port();
      constructor() {
        ports.push(this.port);
      }
    }
  );
  return { ...tab, getDisplayMedia, getUserMedia, addModule, ports, close };
};

it('requests the picker in the gesture, waits for start, and observes a browser stop', async () => {
  const { getDisplayMedia, addModule, video, audio, close } = browser();
  const input = createTabAudioInput();
  const phases: string[] = [];
  const ended = Promise.withResolvers<void>();
  const unsubscribe = input.subscribe(state => {
    phases.push(state.phase);
    if (state.phase === 'ended') ended.resolve();
  });
  const ready = input.prepare();
  expect(getDisplayMedia).toHaveBeenCalledOnce();
  await ready;
  expect(addModule).not.toHaveBeenCalled();
  const starting = input.start();
  expect(input.start()).toBe(starting);
  const stream = await starting;
  expect(input.current).toBe(stream);
  expect(getDisplayMedia).toHaveBeenCalledOnce();
  video.onended!();
  await ended.promise;
  expect(input.current).toBeUndefined();
  expect(audio.stop).toHaveBeenCalledOnce();
  expect(video.stop).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledOnce();
  unsubscribe();
  await input.start();
  expect(getDisplayMedia).toHaveBeenCalledTimes(2);
  await Promise.all([input.dispose(), input.dispose()]);
  expect(phases).toEqual(['preparing', 'ready', 'starting', 'running', 'stopping', 'ended']);
  expect(input.state.phase).toBe('disposed');
  await expect(input.start()).rejects.toThrow('disposed');
  await expect(input.prepare()).rejects.toThrow('disposed');
});

it('cancels a pending chooser, releases a late grant and leaves the replacement alone', async () => {
  const { getDisplayMedia, close, audio } = browser();
  const old = grant();
  const picker = Promise.withResolvers<typeof old.stream>();
  getDisplayMedia.mockReturnValueOnce(picker.promise);
  const input = createTabAudioInput();
  const first = input.start();
  await input.stop();
  expect(await first).toBeUndefined();
  expect(close).toHaveBeenCalledOnce();
  const next = await input.start();
  picker.resolve(old.stream);
  await picker.promise;
  expect(old.audio.stop).toHaveBeenCalledOnce();
  expect(old.video.stop).toHaveBeenCalledOnce();
  expect(audio.stop).not.toHaveBeenCalled();
  expect(input.current).toBe(next);
  await input.dispose();
});

it('disposal cancels a queued restart while the previous graph is closing', async () => {
  const { getUserMedia, close } = browser();
  const closing = Promise.withResolvers<void>();
  close.mockReturnValueOnce(closing.promise);
  const input = createMicrophoneInput();
  await input.start();
  const stop = input.stop();
  const restart = input.start();
  const dispose = input.dispose();
  expect(await restart).toBeUndefined();
  closing.resolve();
  await Promise.all([stop, dispose]);
  expect(getUserMedia).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledOnce();
  expect(input.state.phase).toBe('disposed');
});

it('a listener can stop during preparation before permission is requested', async () => {
  const { getUserMedia, close } = browser();
  const input = createMicrophoneInput();
  const unsubscribe = input.subscribe(state => {
    if (state.phase === 'preparing') void input.stop();
  });
  expect(await input.start()).toBeUndefined();
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalledOnce();
  unsubscribe();
  await input.start();
  expect(input.current).toBeDefined();
  await input.dispose();
});

it('rejects a silent grant, cleans up, and permits retry', async () => {
  const { getDisplayMedia, stream, video } = browser();
  getDisplayMedia.mockResolvedValueOnce({ ...stream, getAudioTracks: () => [] });
  const input = createTabAudioInput();
  await expect(input.prepare()).rejects.toThrow('Share tab audio');
  expect(video.stop).toHaveBeenCalledOnce();
  expect(input.state.phase).toBe('error');
  await input.start();
  expect(input.state.phase).toBe('running');
  await input.stop();
});

it('cancels during worklet loading without exposing an obsolete stream', async () => {
  const { addModule, ports, audio, video } = browser();
  const loading = Promise.withResolvers<void>();
  const requested = Promise.withResolvers<void>();
  addModule.mockImplementationOnce(() => {
    requested.resolve();
    return loading.promise;
  });
  const input = createTabAudioInput();
  const start = input.start();
  await requested.promise;
  await input.stop();
  expect(await start).toBeUndefined();
  expect(audio.stop).toHaveBeenCalledOnce();
  expect(video.stop).toHaveBeenCalledOnce();
  const current = await input.start();
  loading.resolve();
  await loading.promise;
  expect(ports).toHaveLength(1);
  expect(input.current).toBe(current);
  await input.dispose();
});

it('surfaces a playback failure and closes all clip readers', async () => {
  const { close } = browser();
  const failure = new Error('Playback blocked');
  const media = {
    currentTime: 0,
    play: vi.fn().mockRejectedValue(failure),
    pause: vi.fn(),
    removeAttribute: vi.fn(),
    load: vi.fn(),
  };
  vi.stubGlobal('document', { createElement: () => media });
  const clip = createFileAudioInput(new File([], 'blocked.wav'));
  const stream = (await clip.start())!;
  const a = stream.getStream().getReader();
  const b = stream.getStream().getReader();
  expect((await a.read()).done).toBe(true);
  expect((await b.read()).done).toBe(true);
  await clip.stop();
  expect(clip.state).toEqual({ phase: 'error', error: failure });
  expect(close).toHaveBeenCalledOnce();
  expect(media.play).toHaveBeenCalledOnce();
});

it('delivers queued PCM before EOF and leaves a second input running', async () => {
  const { ports } = browser();
  const mic = createMicrophoneInput();
  const tab = createTabAudioInput();
  const first = (await mic.start())!.getStream().getReader();
  const second = (await tab.start())!.getStream().getReader();
  const port = ports[0]!;
  port.postMessage.mockImplementation(() => {});
  const stopping = mic.stop();
  expect(port.postMessage).toHaveBeenCalledWith('flush');
  const data = new Float32Array([0.5]);
  port.onmessage({ data });
  port.onmessage({ data: 'flushed' });
  await stopping;
  expect((await first.read()).value).toEqual(data);
  expect((await first.read()).done).toBe(true);
  ports[1]!.onmessage({ data });
  expect((await second.read()).value).toEqual(data);
  expect(tab.current?.getLevel()).toBe(0.5);
  await tab.stop();
});

it('waits for a reader before playing, resumes after stop, and rewinds on completion', async () => {
  browser();
  const makeMedia = () => ({
    ended: false,
    currentTime: 0,
    duration: 10,
    play: vi.fn(async () => {}),
    pause: vi.fn(),
    removeAttribute: vi.fn(),
    load: vi.fn(),
    onended: null as null | (() => void),
    onloadedmetadata: null as null | (() => void),
  });
  const first = makeMedia();
  const second = makeMedia();
  vi.stubGlobal('document', {
    createElement: vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second),
  });
  const revoke = vi.spyOn(URL, 'revokeObjectURL');
  const clip = createFileAudioInput(new File([], 'sample.wav'));
  clip.seek(2);
  await clip.prepare();
  expect(first.currentTime).toBe(2);
  first.onloadedmetadata!();
  expect(clip.duration).toBe(10);
  const stream = await clip.start();
  expect(first.play).not.toHaveBeenCalled();
  stream!.getStream();
  stream!.getStream();
  expect(first.play).toHaveBeenCalledOnce();
  first.currentTime = 6;
  await clip.stop();
  expect(first.pause).toHaveBeenCalledOnce();
  expect(clip.position).toBe(6);
  (await clip.start())!.getStream();
  expect(second.currentTime).toBe(6);
  second.ended = true;
  second.onended!();
  await clip.stop();
  expect(clip.state.phase).toBe('ended');
  expect(clip.position).toBe(0);
  expect(revoke).toHaveBeenCalledTimes(4);
});
