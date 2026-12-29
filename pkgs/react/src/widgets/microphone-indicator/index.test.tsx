import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { MicrophoneIndicator } from './index';

afterEach(cleanup);

test('shows caller-owned microphone state, with bounded visual response', () => {
  const view = render(<MicrophoneIndicator active={false} level={1} />);
  const host = view.container.firstElementChild as HTMLElement;
  expect(host.getAttribute('aria-label')).toBe('Microphone off');
  expect(host.style.getPropertyValue('--microphone-response')).toBe('0');
  expect(host.shadowRoot?.querySelector('link[rel="stylesheet"]')?.getAttribute('href')).toBe(
    'data:text/css,'
  );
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

test('supports four sizes while preserving the default alias and existing small size', () => {
  const view = render(<MicrophoneIndicator active />);
  const host = view.container.firstElementChild as HTMLElement;
  for (const size of ['default', 'medium', 'large', 'small', 'tiny'] as const) {
    view.rerender(<MicrophoneIndicator active size={size} />);
    expect(host.getAttribute('data-size')).toBe(size);
    expect(host.shadowRoot?.querySelector('.indicator')?.getAttribute('data-size')).toBe(size);
    expect(host.getAttribute('aria-label')).toBe('Microphone listening');
  }
});
