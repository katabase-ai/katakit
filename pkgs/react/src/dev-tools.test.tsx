import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { KatakitDevTools } from './dev-tools';

vi.mock('./dev-tools/capture', () => ({ useCapture: () => [] }));

afterEach(cleanup);

test('devtools open from a floating widget and collapse back into it', () => {
  const { container } = render(<KatakitDevTools />);
  const shadow = container.querySelector('[data-katakit-devtools]')!.shadowRoot!;
  expect(shadow.querySelector('aside')?.className).toContain('fixed');
  expect(shadow.querySelector('[aria-label="Collapse devtools"]')).toBeNull();
  fireEvent.click(shadow.querySelector('button[aria-label="Katakit devtools"]')!);
  expect(shadow.querySelector('[aria-label="Collapse devtools"]')).not.toBeNull();
  fireEvent.click(shadow.querySelector('[aria-label="Collapse devtools"]')!);
  expect(shadow.querySelector('button[aria-label="Katakit devtools"]')).not.toBeNull();
});
