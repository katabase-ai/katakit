// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BehaviorSubject } from 'rxjs';
import { afterEach, expect, test, vi } from 'vitest';
import { AudioControls } from '../src/audio/AudioControls';
import type { AudioInput } from '../src/audio/createAudioInput';

afterEach(cleanup);

test('Upload file opens the local chooser only on its card action and starts the chosen clip', async () => {
  const state$ = new BehaviorSubject({
    source: 'clip' as const,
    input: { phase: 'idle' as const },
    level: 0,
    position: 0,
    duration: 0,
    finished: false,
  });
  const input = {
    state$,
    prepare: vi.fn(),
    start: vi.fn(async () => {}),
    stop: vi.fn(async () => {}),
    select: vi.fn(async () => {}),
    setFile: vi.fn(),
  } as unknown as AudioInput;
  const view = render(<AudioControls input={input} />);
  const picker = screen.getByRole('combobox', { name: 'Audio source' });
  expect(screen.queryByRole('button', { name: 'Upload file' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Choose file' })).toBeNull();
  fireEvent.click(picker);
  const chooser = view.container.querySelector<HTMLInputElement>('input[type="file"]')!;
  const click = vi.spyOn(chooser, 'click').mockImplementation(() => {});
  fireEvent.click(screen.getByRole('button', { name: 'Upload file' }));
  expect(click).toHaveBeenCalledOnce();
  expect(picker.getAttribute('aria-expanded')).toBe('false');
  expect(input.prepare).not.toHaveBeenCalled();
  expect(input.start).not.toHaveBeenCalled();
  const file = new File(['test'], 'speech.wav', { type: 'audio/wav' });
  await act(async () => fireEvent.change(chooser, { target: { files: [file] } }));
  expect(input.setFile).toHaveBeenCalledExactlyOnceWith(file);
  expect(input.prepare).toHaveBeenCalledOnce();
  expect(input.start).toHaveBeenCalledOnce();
});
