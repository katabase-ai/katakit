// @vitest-environment happy-dom
import { act, render } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { moonshine } from '@katakit/transcription/adapters/moonshine';
import { useMicrophone } from '@katakit/transcription/react';
import { createGallerySpeech } from '../shared/createGallerySpeech';
import { createGalleryCapture } from './galleryCapture';

vi.mock('@katakit/transcription/adapters/moonshine', { spy: true });
vi.mock('@katakit/transcription/react', async original => ({
  ...(await original<typeof import('@katakit/transcription/react')>()),
  useMicrophone: vi.fn(),
}));

afterEach(() => vi.resetAllMocks());

const setup = () => {
  const microphone = {
    enabled: false,
    getStream: undefined,
    sampleRate: undefined,
    getLevel: undefined,
    enable: vi.fn(async () => {}),
    disable: vi.fn(),
  };
  vi.mocked(useMicrophone).mockReturnValue(microphone);
  let owner!: ReturnType<typeof createGallerySpeech>;
  const Host = () => {
    const [engine, renderEngine] = useState<ReactNode>(null);
    [owner] = useState(() =>
      createGallerySpeech({
        createTranscriber: options => createGalleryCapture(options, renderEngine),
      })
    );
    return engine;
  };
  const view = render(<Host />);
  const sink = () => ({
    ingestSegment: vi.fn(),
    completeTurn: vi.fn(),
    updateProvisional: vi.fn(),
    close: vi.fn(),
  });
  return { view, owner, sink, microphone };
};

const pendingStart = async () => {
  const adapter = moonshine({ arch: 'small' });
  const { emitter } = adapter.create();
  const startup = Promise.withResolvers<void>();
  const start = vi.fn(async (signal: AbortSignal) => {
    await startup.promise;
    signal.throwIfAborted();
    return { addAudioChunk: vi.fn() };
  });
  adapter.create = () => ({ emitter, start });
  vi.mocked(moonshine).mockReturnValue(adapter);
  const { view, owner, sink, microphone } = setup();
  const first = sink();
  const lease = owner.attach(() => first);
  await lease.ready;
  let starting!: ReturnType<typeof owner.start>;
  await act(async () => {
    starting = owner.start();
  });
  expect(start).toHaveBeenCalledOnce();
  return { view, owner, microphone, first, lease, start, starting, startup, emitter };
};

test('navigating away while Start is pending aborts recognition before opening the microphone', async () => {
  const { view, owner, microphone, first, lease, start, starting, startup } = await pendingStart();
  await act(() => lease.release());
  expect(start.mock.calls[0]![0].aborted).toBe(true);
  await act(async () => {
    startup.resolve();
    await starting;
  });
  expect(microphone.enable).not.toHaveBeenCalled();
  expect(first.close).toHaveBeenCalledOnce();
  await act(() => owner.dispose());
  view.unmount();
});

test('100% download progress does not open the microphone until recognition is active', async () => {
  const { view, owner, microphone, starting, startup, emitter } = await pendingStart();
  await act(async () => emitter.emit('loading', { loaded: 4, total: 4 }));
  expect(owner.getSnapshot()).toMatchObject({
    input: { phase: 'loading', progress: 1 },
    starting: true,
    modelDownloaded: false,
  });
  expect(microphone.enable).not.toHaveBeenCalled();

  await act(async () => startup.resolve());
  await starting;
  expect(microphone.enable).toHaveBeenCalledOnce();
  expect(owner.getSnapshot().input.phase).toBe('running');
  await act(() => owner.dispose());
  view.unmount();
});

test('a failed model start settles the gallery command and allows a retry', async () => {
  const { view, owner, microphone, starting, startup, start } = await pendingStart();
  await act(async () => startup.reject(new Error('Model unavailable')));
  expect(owner.getSnapshot()).toMatchObject({
    input: { phase: 'error', error: { code: 'model-load-failed' } },
    starting: false,
    transitioning: false,
  });
  await starting;
  expect(microphone.enable).not.toHaveBeenCalled();
  expect(start.mock.calls[0]![0].aborted).toBe(true);

  start.mockResolvedValueOnce({ addAudioChunk: vi.fn() });
  let retry!: ReturnType<typeof owner.start>;
  await act(async () => {
    retry = owner.start();
  });
  await retry;
  expect(start).toHaveBeenCalledTimes(2);
  expect(microphone.enable).toHaveBeenCalledOnce();
  expect(owner.getSnapshot().input.phase).toBe('running');
  await act(() => owner.dispose());
  view.unmount();
});

test('preload keeps capture off; pause and navigation route streaming segments to the current lease', async () => {
  const adapter = moonshine({ arch: 'small' });
  const { emitter } = adapter.create();
  const start = vi.fn(async (_signal: AbortSignal) => ({ addAudioChunk: vi.fn() }));
  adapter.create = () => ({ emitter, start });
  vi.mocked(moonshine).mockReturnValue(adapter);
  const { view, owner, sink, microphone } = setup();
  const first = sink();
  const lease = owner.attach(() => first);
  await lease.ready;
  let loaded!: ReturnType<typeof owner.load>;
  await act(async () => {
    loaded = owner.load();
  });
  await loaded;
  expect(microphone.enable).not.toHaveBeenCalled();
  await act(() => owner.start());
  const segment = { text: 'first', startMs: 200, endMs: 500 };
  act(() => emitter.emit('segment', segment));
  expect(first.ingestSegment).toHaveBeenCalledWith({
    ...segment,
    id: expect.any(String),
    sourceId: expect.any(String),
  });
  await act(() => owner.stop());
  act(() => emitter.emit('turnEnd'));
  expect(first.completeTurn).toHaveBeenCalledOnce();
  await act(() => owner.start());
  act(() => emitter.emit('segment', segment));
  await act(() => lease.release());
  expect(microphone.disable).toHaveBeenCalledTimes(2);
  const second = sink();
  await owner.attach(() => second).ready;
  act(() => emitter.emit('segment', segment));
  expect(second.ingestSegment).not.toHaveBeenCalled();
  await act(() => owner.start());
  act(() => emitter.emit('turnEnd'));
  expect(first.completeTurn).toHaveBeenCalledOnce();
  expect(second.completeTurn).not.toHaveBeenCalled();
  act(() => emitter.emit('provisionalSegment', { text: 'second draft' }));
  expect(second.updateProvisional).toHaveBeenCalledWith('second draft');
  expect(start).toHaveBeenCalledOnce();
  expect(start.mock.calls[0]![0].aborted).toBe(false);
  await act(() => owner.dispose());
  expect(start.mock.calls[0]![0].aborted).toBe(true);
  view.unmount();
});
