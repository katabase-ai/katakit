// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BehaviorSubject } from 'rxjs';
import { afterEach, expect, test, vi } from 'vitest';
import { AudioControls } from '../src/audio/AudioControls';
import type { AudioInput } from '../src/audio/createAudioInput';
import { deferred } from './helpers';

afterEach(cleanup);

const fixture = () => {
  const state$ = new BehaviorSubject({
    source: 'microphone' as 'microphone' | 'clip' | 'tab',
    input: { phase: 'idle' as const },
    level: 0,
    position: 0,
    duration: 0,
    finished: false,
    filename: undefined as string | undefined,
  });
  const input = {
    state$,
    prepare: vi.fn(),
    requestTab: vi.fn(),
    start: vi.fn(async () => {}),
    stop: vi.fn(async () => {}),
    select: vi.fn(async (source: 'microphone' | 'clip' | 'tab') => {
      state$.next({ ...state$.value, source });
    }),
    setFile: vi.fn((file: File) => state$.next({ ...state$.value, filename: file.name })),
  } as unknown as AudioInput;
  return { input, state$ };
};
const choose = (source: string) => {
  fireEvent.click(screen.getByRole('combobox', { name: 'Choose audio source' }));
  fireEvent.click(screen.getByRole('option', { name: source }));
};

test('microphone option starts capture by default; manual mode waits for Start', async () => {
  const { input } = fixture();
  const view = render(<AudioControls input={input} startOnSelect={false} />);
  expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
  choose('Microphone');
  await act(async () => {});
  expect(input.start).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  await vi.waitFor(() => expect(input.start).toHaveBeenCalledOnce());
  view.unmount();

  const auto = fixture();
  render(<AudioControls input={auto.input} />);
  choose('Microphone');
  await act(async () => {});
  expect(auto.input.start).toHaveBeenCalledOnce();
});

test.each(['loading', 'starting'] as const)(
  'automatic selection allows Cancel during %s while blocking another selection',
  async phase => {
    const { input } = fixture();
    const pending = deferred<void>();
    vi.mocked(input.start).mockImplementation(async () => {
      input.state$.next({ ...input.state$.value, input: { phase } });
      await pending.promise;
    });
    vi.mocked(input.stop).mockImplementation(async () => {
      input.state$.next({ ...input.state$.value, input: { phase: 'ready' } });
      pending.resolve();
    });
    render(<AudioControls input={input} />);
    choose('Microphone');
    const cancel = await screen.findByRole<HTMLButtonElement>('button', { name: 'Cancel' });
    const picker = screen.getByRole<HTMLButtonElement>('combobox');
    expect(picker.disabled).toBe(true);
    expect(cancel.disabled).toBe(false);
    await act(async () => fireEvent.click(cancel));
    expect(input.stop).toHaveBeenCalledOnce();
    expect(picker.disabled).toBe(false);
    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy();
  }
);

test('standalone local picker retains passive preview and manual Start', async () => {
  const { input } = fixture();
  render(<AudioControls input={input} startOnSelect={false} />);
  const trigger = screen.getByRole('combobox', { name: 'Choose audio source' });
  expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
  fireEvent.click(trigger);
  const option = screen.getByRole('option', { name: 'Microphone' });
  fireEvent.pointerEnter(option);
  expect(input.select).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
  fireEvent.click(option);
  await act(async () => {});
  expect(input.select).toHaveBeenCalledOnce();
  expect(input.start).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  await vi.waitFor(() => expect(input.start).toHaveBeenCalledOnce());
});

test('source cards explain microphone use, sharing tab audio and local clip playback', () => {
  const { input } = fixture();
  render(<AudioControls input={input} />);
  fireEvent.click(screen.getByRole('combobox', { name: 'Choose audio source' }));
  expect(
    screen.getByText(/Transcribe your voice or a conversation/, { selector: 'p' })
  ).toBeTruthy();
  fireEvent.pointerEnter(screen.getByRole('option', { name: 'Tab audio' }));
  expect(screen.getByText(/confirm “Share with audio”/, { selector: 'p' })).toBeTruthy();
  fireEvent.pointerEnter(screen.getByRole('option', { name: 'Uploaded clip' }));
  expect(screen.getByText(/The file stays on your device/, { selector: 'p' })).toBeTruthy();
});

test('file chooser opens from the option click; cancellation leaves the old source intact', async () => {
  const { input } = fixture();
  render(<AudioControls input={input} />);
  const picker = screen.getByRole('combobox', { name: 'Choose audio source' });
  choose('Microphone');
  await act(async () => {});
  const chooser = screen.getByLabelText('Choose audio or video clip') as HTMLInputElement;
  const click = vi.spyOn(chooser, 'click');
  fireEvent.click(picker);
  fireEvent.pointerEnter(screen.getByRole('option', { name: 'Uploaded clip' }));
  expect(click).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('option', { name: 'Uploaded clip' }));
  expect(click).toHaveBeenCalledOnce();
  expect(input.select).toHaveBeenCalledTimes(1);
  expect(picker.textContent).toContain('Microphone');
  fireEvent.change(chooser, { target: { files: [] } });
  expect(picker.textContent).toContain('Microphone');
  fireEvent.click(picker);
  fireEvent.click(screen.getByRole('option', { name: 'Uploaded clip' }));
  fireEvent.change(chooser, { target: { files: [new File(['audio'], 'test.wav')] } });
  await act(async () => {});
  expect(input.select).toHaveBeenLastCalledWith('clip');
  expect(input.setFile).toHaveBeenCalledOnce();
  expect(input.start).toHaveBeenCalledTimes(2);
  expect(picker.textContent).toContain('Uploaded clip');
});

test('manual file selection opens the chooser but waits for Play', async () => {
  const { input } = fixture();
  render(<AudioControls input={input} startOnSelect={false} />);
  const chooser = screen.getByLabelText('Choose audio or video clip') as HTMLInputElement;
  const click = vi.spyOn(chooser, 'click');
  choose('Uploaded clip');
  expect(click).toHaveBeenCalledOnce();
  fireEvent.change(chooser, { target: { files: [new File(['audio'], 'manual.wav')] } });
  await act(async () => {});
  expect(input.prepare).not.toHaveBeenCalled();
  expect(input.start).not.toHaveBeenCalled();
  choose('Uploaded clip');
  expect(click).toHaveBeenCalledTimes(2);
  fireEvent.change(chooser, { target: { files: [new File(['audio'], 'replacement.wav')] } });
  await act(async () => {});
  expect(input.state$.value.filename).toBe('replacement.wav');
  expect(input.start).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  await vi.waitFor(() => expect(input.start).toHaveBeenCalledOnce());
});

test('manual tab selection defers permission until the Start click', async () => {
  const { input } = fixture();
  render(<AudioControls input={input} startOnSelect={false} />);
  choose('Tab audio');
  await act(async () => {});
  expect(input.requestTab).not.toHaveBeenCalled();
  expect(input.start).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  await vi.waitFor(() => expect(input.prepare).toHaveBeenCalledOnce());
  expect(input.start).toHaveBeenCalledOnce();
});

test('tab grant is requested synchronously before drain, then used before start', async () => {
  const { input } = fixture();
  const grant = deferred<void>();
  const drain = deferred<void>();
  const order: string[] = [];
  vi.mocked(input.requestTab).mockImplementation(() => {
    order.push('grant');
    return { ready: grant.promise, use: () => order.push('use'), release: vi.fn(async () => {}) };
  });
  vi.mocked(input.select).mockImplementation(async () => {
    order.push('select');
    await drain.promise;
  });
  vi.mocked(input.start).mockImplementation(async () => {
    order.push('start');
  });
  render(<AudioControls input={input} />);
  fireEvent.click(screen.getByRole('combobox', { name: 'Choose audio source' }));
  fireEvent.click(screen.getByRole('option', { name: 'Tab audio' }));
  expect(order).toEqual(['grant']);
  await act(async () => grant.resolve());
  expect(order).toEqual(['grant', 'select']);
  await act(async () => drain.resolve());
  expect(order).toEqual(['grant', 'select', 'use', 'start']);
  expect(screen.getByRole('combobox', { name: 'Choose audio source' }).textContent).toContain(
    'Tab audio'
  );
});

test('cancelled tab chooser never switches or starts and releases the grant', async () => {
  const { input } = fixture();
  const release = vi.fn(async () => {});
  let rejectGrant!: (error: Error) => void;
  const ready = new Promise<void>((_resolve, reject) => {
    rejectGrant = reject;
  });
  vi.mocked(input.requestTab).mockReturnValue({
    ready,
    use: vi.fn(),
    release,
  });
  render(<AudioControls input={input} />);
  choose('Tab audio');
  await act(async () => rejectGrant(new DOMException('Cancelled', 'NotAllowedError')));
  expect(input.select).not.toHaveBeenCalled();
  expect(input.start).not.toHaveBeenCalled();
  expect(release).toHaveBeenCalledOnce();
  expect(screen.getByRole('combobox', { name: 'Choose audio source' }).textContent).toContain(
    'Choose audio source'
  );
});
