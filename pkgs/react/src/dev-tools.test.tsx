import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { KatakitDevTools } from './dev-tools';

vi.mock('./dev-tools/capture', () => ({ useCapture: () => [] }));

afterEach(cleanup);

test('inline mode opens within its host and can collapse and reopen', () => {
  const { container } = render(<KatakitDevTools placement="inline" defaultOpen />);
  const shadow = container.querySelector('[data-katakit-devtools]')!.shadowRoot!;
  const aside = shadow.querySelector('aside')!;
  expect(aside.className).not.toContain('fixed');
  expect(shadow.querySelector('section')).not.toBeNull();
  fireEvent.click(shadow.querySelector('[aria-label="Collapse devtools"]')!);
  expect(shadow.querySelector('section')).toBeNull();
  fireEvent.click(shadow.querySelector('button[aria-label="Katakit devtools"]')!);
  expect(shadow.querySelector('section')).not.toBeNull();
});

test('default mode remains a collapsed floating launcher', () => {
  const { container } = render(<KatakitDevTools />);
  const shadow = container.querySelector('[data-katakit-devtools]')!.shadowRoot!;
  expect(shadow.querySelector('aside')?.className).toContain('fixed');
  expect(shadow.querySelector('section')).toBeNull();
});
