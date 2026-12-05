import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { MicrophoneIndicator } from './microphone-indicator';

afterEach(cleanup);

test('shows caller-owned microphone state, with bounded visual response', () => {
  const view = render(<MicrophoneIndicator active={false} level={1} />);
  const host = view.container.firstElementChild as HTMLElement;
  expect(host.getAttribute('aria-label')).toBe('Microphone off');
  expect(host.style.getPropertyValue('--microphone-response')).toBe('0');
  expect(host.shadowRoot?.querySelectorAll('svg')).toHaveLength(1);
  view.rerender(<MicrophoneIndicator active level={0.25} size="small" />);
  expect(host.getAttribute('aria-label')).toBe('Microphone listening');
  expect(host.style.getPropertyValue('--microphone-response')).toBe('0.5');
  expect(host.shadowRoot?.querySelectorAll('svg')).toHaveLength(2);
  expect(host.shadowRoot?.querySelector('[data-size]')?.getAttribute('data-size')).toBe('small');
  view.rerender(<MicrophoneIndicator active level={Infinity} />);
  expect(host.style.getPropertyValue('--microphone-level')).toBe('0');
  view.rerender(<MicrophoneIndicator active level={2} />);
  expect(host.style.getPropertyValue('--microphone-level')).toBe('1');
});
