// @vitest-environment happy-dom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { moonshine } from '@katakit/transcription/adapters/moonshine';
import { vosk } from '@katakit/transcription/adapters/vosk';
import { useMicrophone } from '@katakit/transcription/react';
import { createGallerySpeech } from '../shared/createGallerySpeech';
import { GallerySpeechProvider } from '../shared/GallerySpeechProvider';
import { GalleryCaptureControls } from '../shared/GalleryCaptureControls';
import { GalleryDemo } from '../shared/GalleryDemo';
import { createGalleryCapture } from './galleryCapture';
import { GalleryColorRound } from './GalleryColorRound';
import {
  createGalleryMicrophoneInput,
  GalleryMicrophoneProvider,
} from './GalleryMicrophoneProvider';

vi.mock('@katakit/transcription/adapters/moonshine', { spy: true });
vi.mock('@katakit/transcription/adapters/vosk', { spy: true });
vi.mock('@katakit/transcription/react', async original => ({
  ...(await original<typeof import('@katakit/transcription/react')>()),
  useMicrophone: vi.fn(),
}));

afterEach(() => vi.resetAllMocks());

const mockMicrophone = () => {
  const microphone = {
    enabled: false,
    getStream: undefined,
    sampleRate: undefined,
    getLevel: undefined,
    enable: vi.fn(async () => {}),
    disable: vi.fn(),
  };
  vi.mocked(useMicrophone).mockReturnValue(microphone);
  return microphone;
};

const createSink = () => ({
  ingestSegment: vi.fn(),
  completeTurn: vi.fn(),
  updateProvisional: vi.fn(),
  close: vi.fn(),
});

const setup = () => {
  const microphone = mockMicrophone();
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
  return { view, owner, sink: createSink, microphone };
};

test('the public picker keeps Vosk across visits and replaces it without discarding a pending turn', async () => {
  const microphone = mockMicrophone();
  const adapter = vosk();
  const { emitter } = adapter.create();
  const startup = Promise.withResolvers<void>();
  const start = vi.fn(async (_signal: AbortSignal) => {
    await startup.promise;
    return { addAudioChunk: vi.fn() };
  });
  adapter.create = () => ({ emitter, start });
  vi.mocked(vosk).mockReturnValue(adapter);
  const first = createSink();
  const sink = createSink();
  const content = (visit: number) => (
    <GallerySpeechProvider>
      <GalleryDemo
        key={visit}
        create={() => (visit === 1 ? first : sink)}
        render={() => <GalleryCaptureControls />}
      />
    </GallerySpeechProvider>
  );
  const view = render(content(1));
  const picker = () =>
    screen.getByRole<HTMLSelectElement>('combobox', { name: 'Transcription model' });
  await screen.findByRole('button', { name: 'Start listening' });
  expect(picker().value).toBe('moonshine-small');
  await act(async () => fireEvent.change(picker(), { target: { value: 'vosk' } }));
  expect(start).not.toHaveBeenCalled();
  view.rerender(content(2));
  const listen = await screen.findByRole('button', { name: 'Start listening' });
  expect(picker().value).toBe('vosk');
  await act(async () => fireEvent.click(listen));
  expect(picker().disabled).toBe(true);
  expect(microphone.enable).not.toHaveBeenCalled();
  expect(screen.getByText('Downloading speech model…')).toBeDefined();
  await act(async () => startup.resolve());
  expect(picker().disabled).toBe(true);
  act(() => emitter.emit('segment', { text: 'blue', startMs: 20, endMs: 90 }));
  expect(sink.ingestSegment).toHaveBeenCalledWith(expect.objectContaining({ text: 'blue' }));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Pause listening' })));
  expect(picker().disabled).toBe(false);
  await act(async () => fireEvent.change(picker(), { target: { value: 'moonshine-tiny' } }));
  expect(sink.completeTurn).toHaveBeenCalledOnce();
  expect(start.mock.calls[0]![0].aborted).toBe(true);
  expect(first.close).toHaveBeenCalledOnce();
  expect(sink.close).not.toHaveBeenCalled();
  expect(microphone.enable).toHaveBeenCalledOnce();
  view.unmount();
});

test('Color clash can switch models between rounds without losing the score or starting early', async () => {
  const microphone = mockMicrophone();
  const small = moonshine({ arch: 'small' });
  const english = vosk();
  for (const adapter of [small, english]) {
    const { emitter } = adapter.create();
    adapter.create = () => ({ emitter, start: async () => ({ addAudioChunk: vi.fn() }) });
  }
  vi.mocked(moonshine).mockReturnValue(small);
  vi.mocked(vosk).mockClear().mockReturnValue(english);
  const Game = () => {
    const [round, setRound] = useState(0);
    return (
      <GalleryDemo
        create={createGalleryMicrophoneInput}
        render={({ emitter }) => (
          <GalleryMicrophoneProvider emitter={emitter}>
            <GalleryColorRound
              key={round}
              onPlayAgain={() => setRound(round + 1)}
              renderAction={action => <GalleryCaptureControls action={action} />}
            />
          </GalleryMicrophoneProvider>
        )}
      />
    );
  };
  const view = render(
    <GallerySpeechProvider>
      <Game />
    </GallerySpeechProvider>
  );
  const picker = () =>
    screen.getByRole<HTMLSelectElement>('combobox', { name: 'Transcription model' });
  const play = await screen.findByRole('button', { name: 'Play' });
  vi.useFakeTimers();
  try {
    await act(async () => fireEvent.click(play));
    expect(picker().disabled).toBe(true);
    const text = screen.getByLabelText(/written in/).getAttribute('data-ink')!;
    act(() => small.create().emitter.emit('segment', { text, startMs: 0, endMs: 100 }));
    await act(async () => vi.advanceTimersByTimeAsync(20000));
    expect(picker().disabled).toBe(false);
    await act(async () => fireEvent.change(picker(), { target: { value: 'vosk' } }));
    expect(microphone.disable).toHaveBeenCalledOnce();
    expect(screen.getByText('Time’s up')).toBeDefined();
    expect(screen.getByText('1', { selector: '.color-clash-score strong' })).toBeDefined();
    expect(vosk).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Play Again' })));
    expect(microphone.enable).toHaveBeenCalledTimes(2);
    expect(vosk).toHaveBeenCalled();
    expect(screen.getByText('20s')).toBeDefined();
    expect(picker().value).toBe('vosk');
    expect(picker().disabled).toBe(true);
  } finally {
    view.unmount();
    vi.useRealTimers();
  }
});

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
