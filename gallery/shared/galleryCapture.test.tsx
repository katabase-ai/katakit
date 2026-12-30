// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { moonshine } from '@katakit/transcription/adapters/moonshine';
import { vosk } from '@katakit/transcription/adapters/vosk';
import { createMicrophoneStream } from '@katakit/transcription/browser';
import { inputs, legacyMicrophone } from './galleryAudioCompat';
import * as galleryMedia from './galleryMedia';
import { createGallerySpeech } from './createGallerySpeech';
import { GallerySpeechProvider } from './GallerySpeechProvider';
import { GalleryPublicSettings } from './GalleryPublicSettings';
import { GalleryCaptureControls } from './GalleryCaptureControls';
import { GalleryDemo } from './GalleryDemo';
import { createGalleryCapture } from './galleryCapture';
import { GalleryColorRound } from './GalleryColorRound';
import { SideBySideGalleryDemo } from './SideBySideGalleryDemo';
import {
  createGalleryMicrophoneInput,
  GalleryMicrophoneProvider,
} from './GalleryMicrophoneProvider';

vi.mock('@katakit/transcription/adapters/moonshine', { spy: true });
vi.mock('@katakit/transcription/adapters/vosk', { spy: true });
vi.mock('@katakit/transcription/browser', async original => ({
  ...(await original<typeof import('@katakit/transcription/browser')>()),
  createMicrophoneStream: vi.fn(),
}));

afterEach(() => {
  cleanup();
  if (vi.isMockFunction(galleryMedia.createGalleryMicrophone))
    galleryMedia.createGalleryMicrophone.mockRestore();
  vi.unstubAllGlobals();
  localStorage.clear();
  vi.resetAllMocks();
});

const mockMicrophone = () => {
  vi.spyOn(galleryMedia, 'createGalleryMicrophone').mockImplementation(legacyMicrophone);
  const readers = new Set<ReadableStreamDefaultController<Float32Array>>();
  const close = async () => {
    for (const reader of readers) reader.close();
    readers.clear();
  };
  const stream = {
    getStream: vi.fn(() => {
      let reader: ReadableStreamDefaultController<Float32Array>;
      return new ReadableStream<Float32Array>({
        start(controller) {
          reader = controller;
          readers.add(controller);
        },
        cancel() {
          readers.delete(reader);
        },
      });
    }),
    sampleRate: 16000,
    getLevel: () => 0,
    stop: vi.fn(close),
  };
  const open = vi.mocked(createMicrophoneStream).mockResolvedValue(stream);
  return { open, stream, close };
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

const comparisonSetup = () => {
  const microphone = mockMicrophone();
  const worker = (adapter: ReturnType<typeof moonshine>) => {
    const { emitter } = adapter.create();
    const startup = Promise.withResolvers<void>();
    const start = vi.fn(async (signal: AbortSignal) => {
      await startup.promise;
      signal.throwIfAborted();
      return { addAudioChunk: vi.fn() };
    });
    adapter.create = () => ({ emitter, start });
    return { adapter, start, emitter, startup };
  };
  const small = worker(moonshine({ arch: 'small' }));
  const tiny = worker(moonshine({ arch: 'tiny' }));
  const english = worker(vosk());
  vi.mocked(moonshine).mockImplementation(({ arch }) =>
    arch === 'tiny' ? tiny.adapter : small.adapter
  );
  vi.mocked(vosk).mockReturnValue(english.adapter);
  const next = createSink();
  const page = (compare: boolean) => (
    <GallerySpeechProvider>
      {compare ? (
        <SideBySideGalleryDemo />
      ) : (
        <GalleryDemo create={() => next} render={() => <GalleryCaptureControls />} />
      )}
    </GallerySpeechProvider>
  );
  const view = render(page(true));
  const listen = () => screen.findByRole('button', { name: 'Start listening' });
  const start = async () => {
    const button = await listen();
    await act(async () => fireEvent.click(button));
  };
  const pause = async () => {
    const button = await screen.findByRole('button', { name: 'Pause listening' });
    await act(async () => fireEvent.click(button));
  };
  const leave = async () => {
    view.rerender(page(false));
    await listen();
  };
  const transcripts = () =>
    Array.from(
      view.container.querySelectorAll('[data-katakit-transcript-turns]'),
      el => el.shadowRoot!.textContent
    );
  return { view, start, pause, leave, transcripts, next, microphone, small, tiny, english };
};

test('comparison waits for both workers, separates results and keeps only the gallery model on exit', async () => {
  const { view, start, pause, leave, transcripts, next, microphone, small, english, tiny } =
    comparisonSetup();
  const a = await screen.findByRole<HTMLSelectElement>('combobox', { name: 'Model A' });
  const b = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Model B' });
  expect([a.value, b.value]).toEqual(['moonshine-small', 'vosk']);
  expect(a.querySelector<HTMLOptionElement>('option[value=vosk]')?.disabled).toBe(true);
  await screen.findByRole('button', { name: 'Cancel' });
  expect(small.start).toHaveBeenCalledOnce();
  await act(async () => small.startup.resolve());
  expect(english.start).toHaveBeenCalledOnce();
  expect(microphone.open).not.toHaveBeenCalled();
  expect(a.disabled && b.disabled).toBe(true);
  await act(async () => english.startup.resolve());
  expect(microphone.open).not.toHaveBeenCalled();
  await start();
  expect(microphone.open).toHaveBeenCalledOnce();
  expect(microphone.stream.getStream).toHaveBeenCalledTimes(2);
  expect(a.disabled && b.disabled).toBe(true);
  const final = { startMs: 200, endMs: 500, text: 'four' };
  act(() => {
    small.emitter.emit('provisionalSegment', { text: 'draft A' });
    english.emitter.emit('provisionalSegment', { text: 'draft B' });
  });
  expect(transcripts()).toEqual([
    expect.stringContaining('draft A'),
    expect.stringContaining('draft B'),
  ]);
  act(() => {
    small.emitter.emit('segment', { ...final, text: '4' });
    english.emitter.emit('segment', final);
    english.emitter.emit('turnEnd');
  });
  expect(screen.getAllByText('1 completed turn')).toHaveLength(1);
  await pause();
  act(() => small.emitter.emit('turnEnd'));
  expect(screen.getAllByText('1 completed turn')).toHaveLength(2);
  expect(a.disabled || b.disabled).toBe(false);
  expect(transcripts()[0]).not.toContain('four');
  expect(transcripts()[1]).toContain('four');
  await act(async () => fireEvent.change(b, { target: { value: 'moonshine-tiny' } }));
  expect(english.start.mock.calls[0]![0].aborted).toBe(true);
  expect(transcripts()[1]).toContain('four');
  expect(microphone.open).toHaveBeenCalledOnce();
  await act(async () => tiny.startup.resolve());
  expect(microphone.open).toHaveBeenCalledOnce();
  await start();
  expect(microphone.open).toHaveBeenCalledTimes(2);
  await leave();
  expect(microphone.stream.stop).toHaveBeenCalledTimes(2);
  expect(tiny.start.mock.calls[0]![0].aborted).toBe(true);
  expect(small.start.mock.calls[0]![0].aborted).toBe(false);
  await start();
  expect(small.start).toHaveBeenCalledOnce();
  act(() => {
    tiny.emitter.emit('segment', final);
    small.emitter.emit('segment', final);
  });
  expect(next.ingestSegment).toHaveBeenCalledOnce();
  view.unmount();
});

test('cancelling while the second model loads aborts both workers and never opens a microphone', async () => {
  const { view, start, microphone, small, english } = comparisonSetup();
  await screen.findByRole('button', { name: 'Cancel' });
  await act(async () => small.startup.resolve());
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' })));
  await act(async () => english.startup.resolve());
  expect(microphone.open).not.toHaveBeenCalled();
  for (const worker of [small, english]) expect(worker.start.mock.calls[0]![0].aborted).toBe(true);
  await start();
  expect(microphone.open).toHaveBeenCalledOnce();
  view.unmount();
});

test('a failed second worker can be replaced without starting a one-sided recording', async () => {
  const { view, start, microphone, small, english, tiny } = comparisonSetup();
  await screen.findByRole('button', { name: 'Cancel' });
  await act(async () => english.startup.reject(new Error('offline')));
  expect(screen.getByRole('alert').textContent).toContain('Vosk');
  expect(microphone.open).not.toHaveBeenCalled();
  expect(small.start.mock.calls[0]![0].aborted).toBe(true);
  const picker = screen.getByRole('combobox', { name: 'Model B' });
  await act(async () => fireEvent.change(picker, { target: { value: 'moonshine-tiny' } }));
  expect(screen.queryByRole('alert')).toBeNull();
  await act(async () => tiny.startup.resolve());
  expect(microphone.open).not.toHaveBeenCalled();
  await act(async () => small.startup.resolve());
  expect(microphone.open).not.toHaveBeenCalled();
  await start();
  expect(microphone.open).toHaveBeenCalledOnce();
  view.unmount();
});

test('changing Model A leaves the default intact for the next demo', async () => {
  const { view, leave, start, small, tiny, english } = comparisonSetup();
  const a = await screen.findByRole('combobox', { name: 'Model A' });
  await screen.findByRole('button', { name: 'Cancel' });
  await act(async () => {
    small.startup.resolve();
    english.startup.resolve();
  });
  await act(async () => fireEvent.change(a, { target: { value: 'moonshine-tiny' } }));
  expect(tiny.start).toHaveBeenCalledOnce();
  await leave();
  expect(tiny.start.mock.calls[0]![0].aborted).toBe(true);
  await start();
  expect(small.start).toHaveBeenCalledTimes(2);
  view.unmount();
});

test('public settings keep Vosk across visits and replace it without discarding a pending turn', async () => {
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
      <GalleryPublicSettings />
      <GalleryDemo
        key={visit}
        create={() => (visit === 1 ? first : sink)}
        render={() => <GalleryCaptureControls />}
      />
    </GallerySpeechProvider>
  );
  const view = render(content(1));
  const picker = () =>
    screen.getByRole<HTMLSelectElement>('combobox', { name: 'Default transcription model' });
  await screen.findByRole('button', { name: 'Start listening' });
  expect(picker().value).toBe('moonshine-small');
  await act(async () => fireEvent.change(picker(), { target: { value: 'vosk' } }));
  expect(start).not.toHaveBeenCalled();
  view.rerender(content(2));
  const listen = await screen.findByRole('button', { name: 'Start listening' });
  expect(picker().value).toBe('vosk');
  await act(async () => fireEvent.click(listen));
  expect(picker().disabled).toBe(true);
  expect(microphone.open).not.toHaveBeenCalled();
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
  expect(microphone.open).toHaveBeenCalledOnce();
  view.unmount();
});

test('Color clash reuses the configured model between rounds without a picker', async () => {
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
  const play = await screen.findByRole('button', { name: 'Play' });
  expect(screen.queryByRole('combobox')).toBeNull();
  vi.useFakeTimers();
  try {
    await act(async () => fireEvent.click(play));
    const text = screen.getByLabelText(/written in/).getAttribute('data-ink')!;
    act(() => small.create().emitter.emit('segment', { text, startMs: 0, endMs: 100 }));
    await act(async () => vi.advanceTimersByTimeAsync(20000));
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByText('Time’s up')).toBeDefined();
    expect(screen.getByText('1', { selector: '.color-clash-score strong' })).toBeDefined();
    expect(vosk).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Play Again' })));
    expect(microphone.open).toHaveBeenCalledOnce();
    expect(screen.getByText('20s')).toBeDefined();
  } finally {
    view.unmount();
    vi.useRealTimers();
  }
});

const pendingStart = async (source?: galleryMedia.GalleryMedia | 'browser') => {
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
  if (source === 'browser') vi.mocked(galleryMedia.createGalleryMicrophone).mockRestore();
  await act(async () => {
    starting = owner.start(source === 'browser' ? undefined : source);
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
  expect(microphone.open).not.toHaveBeenCalled();
  expect(first.close).toHaveBeenCalledOnce();
  await act(() => owner.dispose());
  view.unmount();
});

test('navigation during model loading releases the handed-off tab without opening it', async () => {
  const source = { ready: Promise.resolve(), open: vi.fn(), stop: vi.fn(async () => {}) };
  const { owner, lease, startup, starting } = await pendingStart(source);
  await act(() => lease.release());
  await act(async () => startup.resolve());
  await starting;
  expect(source.open).not.toHaveBeenCalled();
  expect(source.stop).toHaveBeenCalledOnce();
  await act(() => owner.dispose());
});

test('a failed model load releases prepared media before the visit closes', async () => {
  const release = Promise.withResolvers<void>();
  const source = { ready: Promise.resolve(), open: vi.fn(), stop: vi.fn(() => release.promise) };
  const { owner, first, lease, startup } = await pendingStart(source);
  await act(async () => startup.reject(new Error('Model unavailable')));
  const leaving = lease.release();
  await act(async () => {});
  expect(source.open).not.toHaveBeenCalled();
  expect(source.stop).toHaveBeenCalledOnce();
  expect(first.close).not.toHaveBeenCalled();
  release.resolve();
  await act(() => leaving);
  expect(first.close).toHaveBeenCalledOnce();
  expect(source.stop).toHaveBeenCalledOnce();
  await act(() => owner.dispose());
});

test('a microphone granted after navigation is stopped without reaching either visit', async () => {
  const { view, owner, lease, microphone, starting, startup } = await pendingStart();
  const permission = Promise.withResolvers<typeof microphone.stream>();
  microphone.open.mockReturnValueOnce(permission.promise);
  await act(async () => startup.resolve());
  expect(microphone.open).toHaveBeenCalledOnce();
  await act(() => lease.release());
  await starting;
  await owner.attach(createSink).ready;
  await act(async () => permission.resolve(microphone.stream));
  expect(microphone.stream.stop).toHaveBeenCalledOnce();
  expect(microphone.stream.getStream).not.toHaveBeenCalled();
  expect(owner.getSnapshot().input.phase).toBe('idle');
  await act(() => owner.dispose());
  view.unmount();
});

// The registry copy has only the legacy opener exercised above. In the
// workspace, exercise the real input lifecycle through the gallery lease.
const browserMicrophone = () => {
  const track = { stop: vi.fn(), onended: null as (() => void) | null };
  const grant = { getTracks: () => [track], getAudioTracks: () => [track] };
  const getUserMedia = vi.fn(async () => grant);
  const close = vi.fn(async () => {});
  const addModule = vi.fn(async () => {});
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  vi.stubGlobal(
    'AudioContext',
    class {
      sampleRate = 48000;
      resume = async () => {};
      close = close;
      audioWorklet = { addModule };
      createMediaStreamSource = () => ({ connect: vi.fn(), disconnect: vi.fn() });
    }
  );
  vi.stubGlobal(
    'AudioWorkletNode',
    class {
      port = { close: vi.fn() };
    }
  );
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:microphone';
      static revokeObjectURL = () => {};
    }
  );
  return { track, grant, getUserMedia, close, addModule };
};

test.skipIf(!inputs)('navigation closes the microphone context before a late grant', async () => {
  const { owner, lease, starting, startup } = await pendingStart('browser');
  const { grant, track, getUserMedia, close, addModule } = browserMicrophone();
  const permission = Promise.withResolvers<typeof grant>();
  getUserMedia.mockReturnValueOnce(permission.promise);
  await act(async () => startup.resolve());
  expect(getUserMedia).toHaveBeenCalledOnce();
  await act(() => lease.release());
  await starting;
  expect(close).toHaveBeenCalledOnce();
  await act(async () => permission.resolve(grant));
  expect(track.stop).toHaveBeenCalledOnce();
  expect(addModule).not.toHaveBeenCalled();
  await act(() => owner.dispose());
});

test.skipIf(!inputs)(
  'a microphone ending drains the lease and the next start reacquires',
  async () => {
    const { owner, starting, startup } = await pendingStart('browser');
    const { track, getUserMedia, close } = browserMicrophone();
    await act(async () => startup.resolve());
    await starting;
    expect(owner.getSnapshot().input.phase).toBe('running');
    await act(async () => track.onended!());
    expect(owner.getSnapshot().input.phase).toBe('ready');
    expect(close).toHaveBeenCalledOnce();
    await act(() => owner.start());
    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(owner.getSnapshot().input.phase).toBe('running');
    await act(() => owner.dispose());
  }
);

test('100% download progress does not open the microphone until recognition is active', async () => {
  const { view, owner, microphone, starting, startup, emitter } = await pendingStart();
  await act(async () => emitter.emit('loading', { loaded: 4, total: 4 }));
  expect(owner.getSnapshot()).toMatchObject({
    input: { phase: 'loading', progress: 1 },
    starting: true,
    modelDownloaded: false,
  });
  expect(microphone.open).not.toHaveBeenCalled();

  await act(async () => startup.resolve());
  await starting;
  expect(microphone.open).toHaveBeenCalledOnce();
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
  expect(microphone.open).not.toHaveBeenCalled();
  expect(start.mock.calls[0]![0].aborted).toBe(true);

  start.mockResolvedValueOnce({ addAudioChunk: vi.fn() });
  let retry!: ReturnType<typeof owner.start>;
  await act(async () => {
    retry = owner.start();
  });
  await retry;
  expect(start).toHaveBeenCalledTimes(2);
  expect(microphone.open).toHaveBeenCalledOnce();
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
  expect(microphone.open).not.toHaveBeenCalled();
  const clip = { ...microphone.stream, stop: vi.fn(microphone.close) };
  const open = vi.fn(async () => clip);
  await act(() => owner.start({ ready: Promise.resolve(), open, stop: clip.stop }));
  expect(open).toHaveBeenCalledOnce();
  expect(microphone.open).not.toHaveBeenCalled();
  expect(owner.getSnapshot().microphoneVerified).toBe(false);
  await act(() => owner.stop());
  expect(clip.stop).toHaveBeenCalledOnce();
  await act(() => owner.start());
  expect(microphone.open).toHaveBeenCalledOnce();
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
  expect(microphone.stream.stop).toHaveBeenCalledTimes(2);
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
