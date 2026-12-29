// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { moonshine } from '@katakit/transcription/adapters/moonshine';
import { useMicrophone } from '@katakit/transcription/react';
import { afterEach, expect, test, vi } from 'vitest';
import { App } from '../src/color-clash/ColorClashApp';

vi.mock('@katakit/transcription/react', async importOriginal => ({
  ...(await importOriginal<typeof import('@katakit/transcription/react')>()),
  useMicrophone: vi.fn(),
}));
vi.mock('@katakit/transcription/adapters/moonshine', { spy: true });

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.useRealTimers();
});

const setup = () => {
  const factory = moonshine({ arch: 'small' });
  const startup = Promise.withResolvers<void>();
  const addAudioChunk = vi.fn();
  const adapter = {
    emitter: factory.create().emitter,
    start: vi.fn(async (signal: AbortSignal) => {
      await startup.promise;
      signal.throwIfAborted();
      return { addAudioChunk };
    }),
  };
  factory.create = () => adapter;
  vi.mocked(moonshine).mockReturnValue(factory);
  const microphone: ReturnType<typeof useMicrophone> = {
    enabled: false,
    getStream: undefined,
    sampleRate: undefined,
    getLevel: undefined,
    enable: vi.fn(async () => {
      microphone.enabled = true;
      microphone.getStream = () => new ReadableStream();
      microphone.sampleRate = 48000;
    }),
    disable: vi.fn(() => {
      microphone.enabled = false;
      microphone.getStream = undefined;
      microphone.sampleRate = undefined;
    }),
  };
  vi.mocked(useMicrophone).mockImplementation(() => ({ ...microphone }));
  const view = render(<App />);
  const click = (name: string) =>
    act(async () => {
      fireEvent.click(screen.getByRole('button', { name }));
    });
  const progress = (loaded: number) =>
    act(() => adapter.emitter.emit('loading', { loaded, total: 100 }));
  const finishStartup = () => act(async () => startup.resolve());
  return { view, adapter, microphone, click, progress, finishStartup, addAudioChunk };
};

test('permission and loading do not spend round time; speech scores once and expiry releases capture', async () => {
  vi.useFakeTimers();
  const { view, adapter, microphone, click, progress, finishStartup, addAudioChunk } = setup();
  progress(42);
  expect(screen.getByRole('status').textContent).toContain('42%');
  act(() => vi.advanceTimersByTime(30000));
  expect(microphone.enable).not.toHaveBeenCalled();
  expect(screen.queryByLabelText(/written in/)).toBeNull();
  progress(100);
  expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
  await finishStartup();
  const permission = Promise.withResolvers<void>();
  const chunk = new Float32Array([0.25]);
  const getStream = vi.fn(
    () =>
      new ReadableStream<Float32Array>({
        start: controller => controller.enqueue(chunk),
      })
  );
  vi.mocked(microphone.enable).mockImplementationOnce(async () => {
    await permission.promise;
    microphone.enabled = true;
    microphone.getStream = getStream;
    microphone.sampleRate = 48000;
  });
  await click('Play');
  expect(screen.getByRole('status').textContent).toContain('Allow microphone');
  act(() => vi.advanceTimersByTime(30000));
  expect(screen.queryByLabelText(/written in/)).toBeNull();
  await act(async () => permission.resolve());
  view.rerender(<App />);
  expect(getStream).toHaveBeenCalledOnce();
  expect(addAudioChunk).toHaveBeenCalledExactlyOnceWith(chunk, 48000);
  const text = screen.getByLabelText(/written in/).getAttribute('data-ink')!;
  await act(async () => adapter.emitter.emit('provisionalSegment', { text }));
  expect(screen.getByRole('log').textContent).toContain(text);
  await act(async () => adapter.emitter.emit('segment', { text, startMs: 0, endMs: 200 }));
  expect(screen.getByLabelText(/written in/).className).not.toContain('mistake');
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByText('19s')).toBeTruthy();
  act(() => vi.advanceTimersByTime(19000));
  expect(screen.getByRole('heading', { name: 'Time’s up' })).toBeTruthy();
  expect(screen.getByText('1')).toBeTruthy();
  expect(microphone.disable).toHaveBeenCalledOnce();
  await click('Play Again');
  expect(adapter.start).toHaveBeenCalledOnce();
  expect(screen.getByText('20s')).toBeTruthy();
  expect(screen.getByText('0')).toBeTruthy();
  expect(screen.getByRole('log').textContent).toBe('');
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
});

test('permission denial can be retried without reloading the model', async () => {
  const { adapter, microphone, click, finishStartup } = setup();
  await finishStartup();
  vi.mocked(microphone.enable).mockRejectedValueOnce(new DOMException('Denied', 'NotAllowedError'));
  await click('Play');
  expect(screen.getByRole('alert').textContent).toContain('site settings');
  await click('Try again');
  expect(screen.getByLabelText(/written in/)).toBeTruthy();
  expect(adapter.start).toHaveBeenCalledOnce();
});

test('cancelling model setup never opens the microphone', async () => {
  const { adapter, microphone, click } = setup();
  await click('Cancel');
  expect(microphone.enable).not.toHaveBeenCalled();
  expect(adapter.start.mock.calls[0]![0].aborted).toBe(true);
  expect(screen.getByRole('button', { name: 'Prepare speech' })).toBeTruthy();
});

test('reported recognition errors close the session and retain the provider message', async () => {
  const { adapter, click, finishStartup } = setup();
  await finishStartup();
  await click('Play');
  act(() => adapter.emitter.emit('error', { error: new Error('Recognition failed') }));
  expect(screen.getByRole('alert').textContent).toBe('Recognition failed');
  expect(adapter.start.mock.calls[0]![0].aborted).toBe(true);
});
