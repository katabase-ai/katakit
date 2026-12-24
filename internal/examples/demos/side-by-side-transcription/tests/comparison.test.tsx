// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { moonshine } from '@katakit/transcription/adapters/moonshine';
import { vosk } from '@katakit/transcription/adapters/vosk';
import { useMicrophone } from '@katakit/transcription/react';
import { afterEach, expect, test, vi } from 'vitest';
import { SideBySideTranscription } from '../src/SideBySideTranscription';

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

test('permission denial leaves both models available for a single retry', async () => {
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
  const view = render(<SideBySideTranscription />);
  const button = () =>
    view.container
      .querySelector('[data-katakit-audio-capture-controls]')!
      .shadowRoot!.querySelector('button')!;
  const pickers = screen.getAllByRole<HTMLSelectElement>('combobox');
  const click = () =>
    act(async () => {
      fireEvent.click(button());
    });

  await act(async () => {
    small.startup.resolve();
    english.startup.resolve();
  });
  microphone.enable.mockRejectedValueOnce(new Error('Permission denied'));
  await click();
  expect(screen.getByRole('alert').textContent).toContain('Permission denied');
  expect(pickers.every(el => !el.disabled)).toBe(true);
  await click();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(pickers.every(el => el.disabled)).toBe(true);
  expect(microphone.enable).toHaveBeenCalledTimes(2);
  expect(small.start).toHaveBeenCalledOnce();
  expect(english.start).toHaveBeenCalledOnce();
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
  expect(panels[0]!.querySelector<HTMLOptionElement>('option[value=vosk]')?.disabled).toBe(true);
  expect(
    panels[1]!.querySelector<HTMLOptionElement>('option[value=moonshine-small]')?.disabled
  ).toBe(true);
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
