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
  const root = view.container.querySelector('[data-katakit-audio-capture-controls]')!.shadowRoot!;
  const button = root.querySelector('button')!;
  fireEvent.click(button);
  expect(toggles).toBe(1);
  expect(root.querySelector('[role=status]')?.textContent).toBe('Microphone off');

  view.rerender(
    <AudioCaptureControls
      input={{ phase: 'loading', progress: 0.5 }}
      active={false}
      busy
      onToggle={onToggle}
    />
  );
  expect(button.textContent).toBe('Preparing…');
  expect(button.hasAttribute('disabled')).toBe(true);
  expect(root.querySelector('[role=status]')?.textContent).toContain('50%');

  view.rerender(<AudioCaptureControls input={{ phase: 'running' }} active onToggle={onToggle} />);
  expect(button.getAttribute('aria-label')).toBe('Pause listening');
  expect(root.querySelector('[role=img]')?.getAttribute('aria-label')).toBe('Microphone listening');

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
  expect(button.textContent).toBe('Try again');
  expect(root.querySelector('[role=alert]')?.textContent).toBe('Permission denied');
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
