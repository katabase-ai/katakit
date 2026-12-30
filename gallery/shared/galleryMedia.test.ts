// @vitest-environment happy-dom
import { afterEach, expect, test, vi } from 'vitest';
import { openGalleryTab, prepareGalleryMedia } from './galleryMedia';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const setup = () => {
  const close = vi.fn(async () => {});
  const grant = Promise.withResolvers<MediaStream>();
  const track = { readyState: 'live', stop: vi.fn(), onended: null as (() => void) | null };
  const stream = {
    getTracks: () => [track],
    getAudioTracks: () => [track],
  } as unknown as MediaStream;
  const port = {
    onmessage: undefined as undefined | ((event: { data: Float32Array }) => void),
    close: vi.fn(),
  };
  const source = { connect: vi.fn(), disconnect: vi.fn() };
  const worklet = { port, disconnect: vi.fn(), onprocessorerror: null as (() => void) | null };
  vi.stubGlobal(
    'AudioContext',
    class {
      sampleRate = 48000;
      audioWorklet = { addModule: async () => {} };
      resume = async () => {};
      createMediaStreamSource = () => source;
      createMediaElementSource = () => source;
      close = close;
    }
  );
  vi.stubGlobal(
    'AudioWorkletNode',
    vi.fn(function () {
      return worklet;
    })
  );
  const getDisplayMedia = vi.fn((_options: DisplayMediaStreamOptions) => grant.promise);
  vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia } });
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:gallery-test');
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  return { close, grant, track, stream, port, source, revoke, getDisplayMedia, worklet };
};

test('each chooser requests focus retention on its own controller before sharing', async () => {
  const { getDisplayMedia, grant, stream } = setup();
  class Controller {
    focus?: string;
    setFocusBehavior(value: string) {
      this.focus = value;
    }
  }
  vi.stubGlobal('CaptureController', Controller);
  const controllers: Controller[] = [];
  getDisplayMedia.mockImplementation(options => {
    const { controller } = options as DisplayMediaStreamOptions & { controller: Controller };
    expect(controller.focus).toBe('focus-capturing-application');
    controllers.push(controller);
    return grant.promise;
  });
  const first = prepareGalleryMedia();
  const second = prepareGalleryMedia();
  expect(controllers).toHaveLength(2);
  expect(controllers[0]).not.toBe(controllers[1]);
  grant.resolve(stream);
  await Promise.all([first.ready, second.ready]);
  await Promise.all([first.stop(), second.stop()]);
});

test('a rejected focus preference still opens the normal chooser once', async () => {
  const { getDisplayMedia, grant, stream } = setup();
  vi.stubGlobal(
    'CaptureController',
    class {
      setFocusBehavior() {
        throw new Error('Unsupported focus behavior');
      }
    }
  );
  const media = prepareGalleryMedia();
  expect(getDisplayMedia).toHaveBeenCalledOnce();
  expect(getDisplayMedia.mock.calls[0]![0]).not.toHaveProperty('controller');
  grant.resolve(stream);
  await media.ready;
  await media.stop();
});

test('a late grant releases its tracks even after navigation', async () => {
  const { grant, track, stream, close } = setup();
  const media = prepareGalleryMedia();
  await media.stop();
  grant.resolve(stream);
  await media.ready;
  expect(track.stop).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledOnce();
});

test('all callers await the same pending context shutdown', async () => {
  const { close, grant, stream, track } = setup();
  const closed = Promise.withResolvers<void>();
  close.mockReturnValue(closed.promise);
  const media = prepareGalleryMedia();
  grant.resolve(stream);
  await media.open();
  const stopping = media.stop();
  expect(media.stop()).toBe(stopping);
  expect(track.stop).toHaveBeenCalledOnce();
  closed.resolve();
  await stopping;
  expect(close).toHaveBeenCalledOnce();
});

test('a worklet failure rejects the raw reader and stops the shared tab', async () => {
  const { grant, stream, track, worklet } = setup();
  const tab = openGalleryTab(new AudioContext(), new AbortController().signal);
  grant.resolve(stream);
  const input = await tab;
  const pending = input.stream.getReader().read();
  worklet.onprocessorerror!();
  await expect(pending).rejects.toThrow('Audio processing failed');
  await input.stop();
  expect(track.stop).toHaveBeenCalledOnce();
});

test('raw tab audio drains on share end without a transcriber', async () => {
  const { grant, track, stream, port, close } = setup();
  const tab = openGalleryTab(new AudioContext(), new AbortController().signal);
  grant.resolve(stream);
  const input = await tab;
  const reader = input.stream.getReader();
  const data = Float32Array.of(0.2, -0.2);
  port.onmessage!({ data });
  track.onended!();
  expect((await reader.read()).value).toEqual(data);
  expect((await reader.read()).done).toBe(true);
  await input.stop();
  expect(close).toHaveBeenCalledOnce();
});

test('tab samples reach both models and an ended track signals the lease', async () => {
  const { grant, track, stream, port, close } = setup();
  const media = prepareGalleryMedia();
  media.onEnded = vi.fn();
  grant.resolve(stream);
  const audio = await media.open();
  const a = audio.getStream().getReader(),
    b = audio.getStream().getReader();
  const data = new Float32Array([0.25, -0.25]);
  port.onmessage!({ data });
  expect((await a.read()).value).toEqual(data);
  expect((await b.read()).value).toEqual(data);
  expect(audio.getLevel()).toBe(0.25);
  track.onended!();
  expect(media.onEnded).toHaveBeenCalledOnce();
  await audio.stop();
  await media.stop();
  expect((await b.read()).done).toBe(true);
  expect(track.stop).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledOnce();
});

test('clip resumes locally, plays once for two consumers, and releases its URL', async () => {
  const { revoke, source } = setup();
  const video = document.createElement('video');
  const play = vi.spyOn(video, 'play').mockResolvedValue();
  vi.spyOn(document, 'createElement').mockReturnValue(video);
  const clip = { file: new File(['audio'], 'private.wav'), position: 4 };
  const media = prepareGalleryMedia(clip);
  const audio = await media.open();
  expect(video.currentTime).toBe(4);
  expect(play).not.toHaveBeenCalled();
  audio.getStream();
  audio.getStream();
  expect(play).toHaveBeenCalledOnce();
  video.currentTime = 7;
  await media.stop();
  expect(clip.position).toBe(7);
  expect(source.disconnect).toHaveBeenCalledOnce();
  expect(revoke).toHaveBeenCalledTimes(2);
});
