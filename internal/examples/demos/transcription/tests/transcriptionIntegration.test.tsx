// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { moonshine } from '@katakit/transcription/adapters/moonshine';
import { vosk } from '@katakit/transcription/adapters/vosk';
import { useMicrophone } from '@katakit/transcription/react';
import { afterEach, expect, test, vi } from 'vitest';
import { SideBySideTranscription, Transcription } from '../src/transcription/transcription';

vi.mock('@katakit/transcription/adapters/moonshine', { spy: true });
vi.mock('@katakit/transcription/adapters/vosk', { spy: true });
vi.mock('@katakit/transcription/react', async importOriginal => ({
  ...(await importOriginal<typeof import('@katakit/transcription/react')>()),
  useMicrophone: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const model = (adapter: ReturnType<typeof moonshine>) => {
  const startup = Promise.withResolvers<void>();
  const { emitter } = adapter.create();
  const addAudioChunk = vi.fn();
  const start = vi.fn(async (signal: AbortSignal) => {
    await startup.promise;
    signal.throwIfAborted();
    return { addAudioChunk };
  });
  adapter.create = () => ({ emitter, start });
  return { adapter, emitter, start, startup, addAudioChunk };
};

test('permission retry, pause and switching models preserve the transcript and detach the old recognizer', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('crossOriginIsolated', true);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn() } });
  const small = model(moonshine({ arch: 'small' }));
  const english = model(vosk());
  vi.mocked(moonshine).mockReturnValue(small.adapter);
  vi.mocked(vosk).mockReturnValue(english.adapter);
  const microphone = {
    enabled: false,
    getStream: undefined,
    sampleRate: undefined,
    getLevel: undefined,
    enable: vi.fn(async () => {
      microphone.enabled = true;
    }),
    disable: vi.fn(() => {
      microphone.enabled = false;
    }),
  };
  vi.mocked(useMicrophone).mockReturnValue(microphone);
  const view = render(<Transcription />);
  const button = () =>
    view.container
      .querySelector('[data-katakit-audio-capture-controls]')!
      .shadowRoot!.querySelector('button')!;
  const transcript = () =>
    view.container.querySelector('[data-katakit-transcript-turns]')!.shadowRoot!.textContent;
  const picker = () => screen.getByRole<HTMLSelectElement>('combobox');
  const click = () =>
    act(async () => {
      fireEvent.click(button());
    });

  act(() => small.emitter.emit('loading', { loaded: 2, total: 4 }));
  expect(screen.getByText(/50%/)).toBeTruthy();
  expect(picker().disabled).toBe(false);
  fireEvent.change(picker(), { target: { value: 'vosk' } });
  expect(small.start.mock.calls[0]![0].aborted).toBe(true);
  expect(screen.getByText('Preparing speech recognition…')).toBeTruthy();
  fireEvent.change(picker(), { target: { value: 'moonshine-small' } });
  expect(english.start.mock.calls[0]![0].aborted).toBe(true);
  expect(microphone.enable).not.toHaveBeenCalled();
  await act(async () => small.startup.resolve());
  microphone.enable.mockRejectedValueOnce(new Error('Permission denied'));
  await click();
  expect(screen.getByRole('alert').textContent).toContain('Permission denied');
  await click();
  expect(picker().disabled).toBe(true);
  act(() => small.emitter.emit('provisionalSegment', { text: 'first draft' }));
  expect(transcript()).toContain('first draft');
  act(() => small.emitter.emit('segment', { text: 'First model.', startMs: 10, endMs: 450 }));
  fireEvent.click(button());
  expect(microphone.disable).toHaveBeenCalledOnce();
  view.rerender(<Transcription />);
  expect(picker().disabled).toBe(false);
  act(() => small.emitter.emit('turnEnd'));
  expect(screen.getByText('1 completed turn')).toBeTruthy();
  await click();
  act(() => small.emitter.emit('segment', { text: 'Before switch.', startMs: 500, endMs: 800 }));
  fireEvent.click(button());
  view.rerender(<Transcription />);
  fireEvent.change(picker(), { target: { value: 'vosk' } });
  expect(screen.getByText('2 completed turns')).toBeTruthy();
  expect(small.start.mock.calls[1]![0].aborted).toBe(true);
  expect(english.start).toHaveBeenCalledTimes(2);
  await act(async () => english.startup.resolve());
  await click();
  act(() => {
    small.emitter.emit('segment', { text: 'Old worker.', startMs: 0, endMs: 50 });
    english.emitter.emit('segment', { text: 'Second model.', startMs: 0, endMs: 50 });
  });
  expect(transcript()).toContain('First model.');
  expect(transcript()).toContain('Second model.');
  expect(transcript()).not.toContain('Old worker.');
  fireEvent.click(button());
  view.rerender(<Transcription />);
  fireEvent.change(picker(), { target: { value: 'moonshine-small' } });
  expect(english.start.mock.calls[1]![0].aborted).toBe(true);
  await act(async () => {});
  expect(small.start).toHaveBeenCalledTimes(3);
  expect(screen.getByText('3 completed turns')).toBeTruthy();
});

test('one recording feeds the same PCM to two ready models with independent drafts and turns', async () => {
  vi.stubGlobal('crossOriginIsolated', true);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn() } });
  const small = model(moonshine({ arch: 'small' }));
  const tiny = model(moonshine({ arch: 'tiny' }));
  const english = model(vosk());
  vi.mocked(moonshine).mockImplementation(({ arch }) =>
    arch === 'tiny' ? tiny.adapter : small.adapter
  );
  vi.mocked(vosk).mockReturnValue(english.adapter);
  const permission = Promise.withResolvers<void>();
  const samples = Float32Array.of(0.1, -0.5);
  const getStream = vi.fn(
    () =>
      new ReadableStream<Float32Array>({
        start(controller) {
          controller.enqueue(samples);
        },
      })
  );
  const microphone = {
    enabled: false,
    get getStream() {
      return this.enabled ? getStream : undefined;
    },
    getLevel: undefined,
    sampleRate: 48000,
    enable: vi.fn(async () => {
      await permission.promise;
      microphone.enabled = true;
    }),
    disable: vi.fn(() => {
      microphone.enabled = false;
    }),
  };
  vi.mocked(useMicrophone).mockReturnValue(microphone);
  const view = render(<SideBySideTranscription />);
  const button = () =>
    view.container
      .querySelector('[data-katakit-audio-capture-controls]')
      ?.shadowRoot?.querySelector('button');
  const panels = screen.getAllByRole<HTMLSelectElement>('combobox');
  const texts = () =>
    Array.from(
      view.container.querySelectorAll('[data-katakit-transcript-turns]'),
      el => el.shadowRoot!.textContent
    );
  expect(panels.map(el => el.value)).toEqual(['moonshine-small', 'vosk']);
  await act(async () => small.startup.resolve());
  expect(button()).toBeFalsy();
  await act(async () => english.startup.resolve());
  fireEvent.click(button()!);
  expect(panels.every(el => el.disabled)).toBe(true);
  expect(getStream).not.toHaveBeenCalled();
  await act(async () => permission.resolve());
  expect(microphone.enable).toHaveBeenCalledOnce();
  expect(getStream).toHaveBeenCalledTimes(2);
  for (const worker of [small, english]) {
    expect(worker.addAudioChunk).toHaveBeenCalledExactlyOnceWith(samples, 48000);
  }
  act(() => {
    small.emitter.emit('provisionalSegment', { text: 'four thirty' });
    english.emitter.emit('provisionalSegment', { text: 'for thirty' });
  });
  expect(texts()).toEqual([
    expect.stringContaining('four thirty'),
    expect.stringContaining('for thirty'),
  ]);
  act(() => {
    small.emitter.emit('segment', { text: '4:30', startMs: 30, endMs: 400 });
    english.emitter.emit('segment', { text: 'four', startMs: 10, endMs: 100 });
    small.emitter.emit('turnEnd');
    english.emitter.emit('provisionalSegment', { text: 'revisable' });
  });
  expect(screen.getAllByText('1 completed turn')).toHaveLength(1);
  fireEvent.click(button()!);
  view.rerender(<SideBySideTranscription />);
  expect(microphone.disable).toHaveBeenCalledOnce();
  expect(panels.every(el => !el.disabled)).toBe(true);
  expect(texts()[1]).not.toContain('revisable');
  fireEvent.change(panels[1]!, { target: { value: 'moonshine-tiny' } });
  expect(screen.getAllByText('1 completed turn')).toHaveLength(2);
  expect(english.start.mock.calls[0]![0].aborted).toBe(true);
  expect(small.start).toHaveBeenCalledOnce();
  await act(async () => tiny.startup.reject(new Error('Could not load Tiny')));
  expect(screen.getByRole('alert').textContent).toMatch(/Could not load/);
  expect(button()).toBeFalsy();
  expect(texts()[0]).toContain('4:30');
  expect(texts()[0]).not.toContain('four');
  expect(texts()[1]).toContain('four');
  expect(texts()[1]).not.toContain('4:30');
  view.unmount();
  expect(small.start.mock.calls[0]![0].aborted).toBe(true);
  expect(tiny.start.mock.calls[0]![0].aborted).toBe(true);
});
