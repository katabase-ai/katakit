import { afterEach, expect, test, vi } from 'vitest';
import { prepareMediaCapture } from '../src/audio/mediaCapture';
import { deferred } from './helpers';

afterEach(() => vi.unstubAllGlobals());
const fixture = () => {
  const context = { resume: vi.fn(async () => {}), close: vi.fn(async () => {}), state: 'running' };
  vi.stubGlobal(
    'AudioContext',
    class {
      constructor() {
        return context;
      }
    }
  );
  const getDisplayMedia = vi.fn();
  vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia } });
  const signal = new AbortController();
  const onError = vi.fn();
  const create = () =>
    prepareMediaCapture({
      position: 0,
      signal: signal.signal,
      onEnded: vi.fn(),
      onProgress: vi.fn(),
      onError,
    });
  return { context, getDisplayMedia, signal, create, onError };
};
test('Share tab requests the chooser synchronously; cancelling releases its audio context', async () => {
  const f = fixture();
  f.getDisplayMedia.mockRejectedValue(new DOMException('Cancelled', 'NotAllowedError'));
  const capture = f.create();
  expect(f.getDisplayMedia).toHaveBeenCalledWith(
    expect.objectContaining({ video: true, audio: true })
  );
  await expect(capture.start(vi.fn())).rejects.toThrow('Cancelled');
  expect(f.context.close).toHaveBeenCalledOnce();
});
test('sharing without audio releases every track and provides actionable guidance', async () => {
  const f = fixture();
  const video = { stop: vi.fn(), removeEventListener: vi.fn() };
  f.getDisplayMedia.mockResolvedValue({ getTracks: () => [video], getAudioTracks: () => [] });
  const capture = f.create();
  await expect(capture.start(vi.fn())).rejects.toThrow('Share tab audio');
  expect(video.stop).toHaveBeenCalled();
  expect(f.context.close).toHaveBeenCalledOnce();
});
test('navigation does not wait for the picker and releases a later grant without creating a graph', async () => {
  const f = fixture();
  const grant = deferred<MediaStream>();
  f.getDisplayMedia.mockReturnValue(grant.promise);
  const capture = f.create();
  const start = capture.start(vi.fn());
  f.signal.abort();
  await capture.stop();
  await expect(start).rejects.toThrow('aborted');
  const track = { stop: vi.fn() };
  grant.resolve({ getTracks: () => [track] } as unknown as MediaStream);
  await vi.waitFor(() => expect(track.stop).toHaveBeenCalledOnce());
  expect(f.context.close).toHaveBeenCalledOnce();
});
