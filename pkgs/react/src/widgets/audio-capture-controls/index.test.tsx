import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { AudioCaptureControls } from './index';

afterEach(cleanup);

test('presents host wording, state and action without starting capture itself', () => {
  const onToggle = vi.fn();
  const view = render(
    <AudioCaptureControls
      active={false}
      buttonText="Start"
      buttonLabel="Start listening"
      onToggle={onToggle}
    />
  );
  const root = view.container.firstElementChild!.shadowRoot!;
  expect(root.querySelector('link[rel="stylesheet"]')?.getAttribute('href')).toBe('data:text/css,');
  const button = root.querySelector('button')!;
  expect(button.getAttribute('aria-label')).toBe('Start listening');
  expect(button.hasAttribute('aria-describedby')).toBe(false);
  expect(button.textContent).toBe('Start');
  fireEvent.click(button);
  expect(onToggle).toHaveBeenCalledOnce();
  view.rerender(
    <AudioCaptureControls
      active
      level={0.36}
      buttonText="Pause"
      status="Listening"
      disabled
      error="Permission denied"
      onToggle={onToggle}
    />
  );
  expect(button.textContent).toBe('Pause');
  expect(root.getElementById(button.getAttribute('aria-describedby')!)?.textContent).toBe(
    'Listening'
  );
  expect(button.disabled).toBe(true);
  fireEvent.click(button);
  expect(onToggle).toHaveBeenCalledOnce();
  expect(root.querySelector('[role=alert]')?.textContent).toBe('Permission denied');
  expect(
    root.querySelector('[data-katakit-microphone-indicator]')?.getAttribute('data-recording')
  ).toBe('true');
});
