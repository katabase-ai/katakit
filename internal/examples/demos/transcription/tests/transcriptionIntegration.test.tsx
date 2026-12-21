// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { moonshine } from '@katakit/transcription/adapters/moonshine';
import { useMicrophone } from '@katakit/transcription/react';
import { afterEach, expect, test, vi } from 'vitest';
import { Transcription } from '../src/transcription/transcription';

vi.mock('@katakit/transcription/adapters/moonshine', { spy: true });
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

test('permission retry, pause and switching models preserve the transcript and detach the old recognizer', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('crossOriginIsolated', true);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn() } });
  const model = (arch: 'small' | 'tiny') => {
    const adapter = moonshine({ arch });
    const startup = Promise.withResolvers<void>();
    const { emitter } = adapter.create();
    const start = vi.fn(async (signal: AbortSignal) => {
      await startup.promise;
      signal.throwIfAborted();
      return { addAudioChunk: vi.fn() };
    });
    adapter.create = () => ({ emitter, start });
    return { adapter, emitter, start, startup };
  };
  const small = model('small');
  const tiny = model('tiny');
  vi.mocked(moonshine).mockImplementation(({ arch }) =>
    arch === 'tiny' ? tiny.adapter : small.adapter
  );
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
  expect(picker().disabled).toBe(true);
  act(() => small.emitter.emit('loading', { loaded: 4, total: 4 }));
  expect(picker().disabled).toBe(true);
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
  expect(screen.getByText('1 completed turns')).toBeTruthy();
  await click();
  act(() => small.emitter.emit('segment', { text: 'Before switch.', startMs: 500, endMs: 800 }));
  fireEvent.click(button());
  view.rerender(<Transcription />);
  fireEvent.change(picker(), { target: { value: 'tiny' } });
  expect(screen.getByText('2 completed turns')).toBeTruthy();
  expect(small.start.mock.calls[0]![0].aborted).toBe(true);
  expect(tiny.start).toHaveBeenCalledOnce();
  await act(async () => tiny.startup.resolve());
  await click();
  act(() => {
    small.emitter.emit('segment', { text: 'Old worker.', startMs: 0, endMs: 50 });
    tiny.emitter.emit('segment', { text: 'Second model.', startMs: 0, endMs: 50 });
  });
  expect(transcript()).toContain('First model.');
  expect(transcript()).toContain('Second model.');
  expect(transcript()).not.toContain('Old worker.');
});
