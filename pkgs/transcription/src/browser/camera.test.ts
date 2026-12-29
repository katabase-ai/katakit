import { afterEach, expect, it, vi } from 'vitest';
import { createCameraStream } from './index';

const mockCamera = () => {
  const track = { stop: vi.fn(), onended: null as null | (() => void) };
  const getUserMedia = vi.fn(async () => ({ getVideoTracks: () => [track] }));
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });

  let id = 0;
  const callbacks = new Map<number, VideoFrameRequestCallback>();
  const video = {
    play: vi.fn(async () => {}),
    requestVideoFrameCallback(callback: VideoFrameRequestCallback) {
      callbacks.set(++id, callback);
      return id;
    },
    cancelVideoFrameCallback: (id: number) => callbacks.delete(id),
  };
  vi.stubGlobal('document', { createElement: () => video });
  vi.stubGlobal(
    'VideoFrame',
    class {
      timestamp: number;
      constructor(_video: HTMLVideoElement, { timestamp }: VideoFrameInit) {
        this.timestamp = timestamp!;
      }
    }
  );

  const present = async (mediaTime: number) => {
    await Promise.resolve(); // Let newly created streams pull.
    for (const [id, callback] of callbacks) {
      callbacks.delete(id);
      callback(0, { mediaTime } as VideoFrameCallbackMetadata);
    }
  };
  return { track, getUserMedia, video, present, callbacks };
};

afterEach(() => vi.unstubAllGlobals());

it('shares one camera and gives each ready reader its own fresh frame', async () => {
  const { getUserMedia, present, track } = mockCamera();
  const camera = await createCameraStream();
  const gestures = camera.getStream().getReader();
  const poses = camera.getStream().getReader();
  expect(getUserMedia).toHaveBeenCalledExactlyOnceWith({ video: true });

  const pending = Promise.all([gestures.read(), poses.read()]);
  await present(0.25);
  const [first, other] = await pending;
  expect(first.value?.timestamp).toBe(250_000);
  expect(other.value?.timestamp).toBe(250_000);
  expect(other.value).not.toBe(first.value);

  await gestures.cancel();
  expect(track.stop).not.toHaveBeenCalled();
  await present(0.5);
  const next = poses.read();
  await present(0.75);
  expect((await next).value?.timestamp).toBe(750_000);
  camera.stop();
  expect((await poses.read()).done).toBe(true);
  expect(track.stop).toHaveBeenCalledOnce();
});

it('finishes pending reads when the camera ends', async () => {
  const { track, callbacks } = mockCamera();
  const camera = await createCameraStream();
  const pending = camera.getStream().getReader().read();
  await Promise.resolve();
  track.onended!();
  expect((await pending).done).toBe(true);
  expect(callbacks.size).toBe(0);
  camera.stop();
  expect(track.stop).toHaveBeenCalledOnce();
});

it('releases the camera if playback fails', async () => {
  const { track, video } = mockCamera();
  const error = new Error('Playback failed');
  video.play.mockRejectedValue(error);
  await expect(createCameraStream()).rejects.toBe(error);
  expect(track.stop).toHaveBeenCalledOnce();
});
