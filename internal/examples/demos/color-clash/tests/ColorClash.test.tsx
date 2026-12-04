// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { TranscriptionError, type TranscriptionState } from '@katakit/transcription';
import {
  MicrophoneTranscriberContext,
  useMicrophoneTranscriber,
} from '@katakit/transcription/react';
import { ColorClash } from '../src/color-clash/ColorClash';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const fixture = (initial: TranscriptionState) => {
  const toggle = vi.fn(async () => {});
  const onPlayAgain = vi.fn();
  const Host = ({ state }: { state: TranscriptionState }) => {
    const microphone = useMicrophoneTranscriber();
    return (
      <MicrophoneTranscriberContext value={{ ...microphone, state, toggle }}>
        <ColorClash onPlayAgain={onPlayAgain} />
      </MicrophoneTranscriberContext>
    );
  };
  const view = render(<Host state={initial} />);
  return {
    ...view,
    toggle,
    onPlayAgain,
    setInput: (state: TranscriptionState) => view.rerender(<Host state={state} />),
  };
};

test('setup waits for capture before starting the twenty-second game', () => {
  vi.useFakeTimers();
  const view = fixture({ phase: 'idle' });
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  expect(view.toggle).toHaveBeenCalledOnce();
  view.setInput({ phase: 'loading', progress: 0.42 });
  expect(screen.getByRole('status').textContent).toBe('Loading speech model · 42%');
  view.setInput({ phase: 'starting' });
  act(() => vi.advanceTimersByTime(30000));
  expect(screen.getByRole('status').textContent).toContain('Allow microphone access');
  expect(screen.queryByLabelText(/written in/)).toBeNull();
  view.setInput({ phase: 'running' });
  expect(screen.getByLabelText(/written in/)).toBeTruthy();
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByText('19s')).toBeTruthy();
  act(() => vi.advanceTimersByTime(19000));
  expect(screen.getByRole('heading', { name: 'Time’s up' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Play Again' }));
  expect(view.onPlayAgain).toHaveBeenCalledOnce();
  expect(view.toggle).toHaveBeenCalledOnce();
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
});

test('losing live capture releases both clocks and returns to Play', () => {
  vi.useFakeTimers();
  const view = fixture({ phase: 'running' });
  expect(screen.getByLabelText(/written in/)).toBeTruthy();
  view.setInput({ phase: 'ready' });
  expect(vi.getTimerCount()).toBe(0);
  expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
});

test('permission denial has recovery instructions; other failures keep their own message', () => {
  const view = fixture({
    phase: 'error',
    error: new TranscriptionError('microphone-permission-denied', 'Permission denied'),
  });
  expect(screen.getByRole('alert').textContent).toContain('allow Microphone in site settings');
  fireEvent.click(screen.getByRole('button', { name: 'Try microphone again' }));
  view.setInput({
    phase: 'error',
    error: new TranscriptionError('model-load-failed', 'Model unavailable'),
  });
  expect(screen.getByRole('alert').textContent).toBe('Model unavailable');
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(view.toggle).toHaveBeenCalledTimes(2);
});
