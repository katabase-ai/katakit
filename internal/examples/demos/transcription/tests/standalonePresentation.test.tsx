// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { AudioCaptureControls } from '../src/ui/AudioCaptureControls';
import { StandaloneCapture, DemoPageWrapper } from '../src/ui/DemoPageWrapper';

afterEach(cleanup);

test('capture feedback reflects setup, listening and failures without owning input', () => {
  let toggles = 0;
  const onToggle = () => toggles++;
  const view = render(
    <AudioCaptureControls input={{ phase: 'idle' }} active={false} onToggle={onToggle} />
  );
  fireEvent.click(view.getByRole('button', { name: 'Start listening' }));
  expect(toggles).toBe(1);
  expect(view.getByRole('status').textContent).toBe('Microphone off');

  view.rerender(
    <AudioCaptureControls
      input={{ phase: 'loading', progress: 0.5 }}
      active={false}
      busy
      onToggle={onToggle}
    />
  );
  expect(view.getByRole('button', { name: 'Preparing…' }).hasAttribute('disabled')).toBe(true);
  expect(view.getByRole('status').textContent).toContain('50%');

  view.rerender(<AudioCaptureControls input={{ phase: 'running' }} active onToggle={onToggle} />);
  expect(view.getByRole('button', { name: 'Pause listening' })).toBeTruthy();
  expect(view.getByRole('img', { name: 'Microphone listening' })).toBeTruthy();

  view.rerender(
    <AudioCaptureControls
      input={{
        phase: 'error',
        error: {
          name: 'TranscriptionError',
          code: 'microphone-permission-denied',
          message: 'Permission denied',
        },
      }}
      active={false}
      onToggle={onToggle}
    />
  );
  expect(view.getByRole('button', { name: 'Start listening' }).textContent).toBe('Try again');
  expect(view.getByRole('alert').textContent).toBe('Permission denied');
});

test('a game-owned action can render under the standalone title', () => {
  const view = render(
    <DemoPageWrapper title="Game" description="Speak to play.">
      <section>
        <StandaloneCapture>
          <button type="button">Play</button>
        </StandaloneCapture>
        <p>Game board</p>
      </section>
    </DemoPageWrapper>
  );
  expect(view.getByRole('banner').querySelector('button')?.textContent).toBe('Play');
  expect(view.getByText('Game board')).toBeTruthy();
  act(() => view.unmount());
});
