import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { DurationTimelinePlot } from './duration-timeline';
import { KatakitDurationTimeline, type DurationTimelineLane } from '../duration-timeline';

afterEach(cleanup);

const lanes: DurationTimelineLane[] = [
  {
    id: 'turns',
    label: 'Turns',
    intervals: [
      { id: 'one', label: 'Turn 1', text: 'Hello', startMs: 1000, endMs: 2000, pending: true },
    ],
  },
];

test('selection follows an interval as it grows and completes, without advancing its audio endpoint', () => {
  const view = render(<DurationTimelinePlot lanes={lanes} timeLabel="Audio time" />);
  expect(view.getByText('Pending')).toBeTruthy();
  expect(view.getByRole('button', { name: /^Turn 1/ }).textContent).toBe('Pending · Hello');
  fireEvent.click(view.getByRole('button', { name: /^Turn 1/ }));
  expect(view.getByRole('button', { name: 'Follow' }).getAttribute('aria-pressed')).toBe('false');
  expect(view.getByText('Turn 1 · Pending')).toBeTruthy();
  view.rerender(
    <DurationTimelinePlot
      lanes={[
        {
          ...lanes[0]!,
          intervals: [
            { ...lanes[0]!.intervals[0]!, text: 'Hello world', endMs: 3500, pending: false },
          ],
        },
      ]}
    />
  );
  expect(view.queryByText('Turn 1 · Pending')).toBeNull();
  expect(view.queryByText('Pending')).toBeNull();
  expect(view.getByText('1s–3.5s · 2.5s')).toBeTruthy();
  expect(view.getByRole('button', { name: /^Turn 1/ }).getAttribute('aria-pressed')).toBe('true');
  view.rerender(<DurationTimelinePlot lanes={[]} />);
  expect(view.queryByRole('button', { name: 'Close interval details' })).toBeNull();
});

test('overlapping and zero-duration intervals have distinct selectable rows', () => {
  const view = render(
    <DurationTimelinePlot
      lanes={[
        {
          id: 'one',
          label: 'Utterances',
          intervals: [
            { id: 'a', label: 'A', text: 'First', startMs: 0, endMs: 1000 },
            { id: 'b', label: 'B', text: 'Overlap', startMs: 500, endMs: 1000 },
            { id: 'c', label: 'C', text: 'No duration', startMs: 500, endMs: 500 },
            { id: 'd', label: 'D', text: 'Invalid', startMs: NaN, endMs: 1000 },
          ],
        },
      ]}
    />
  );
  const buttons = within(view.getByRole('group', { name: 'Utterances' })).getAllByRole('button');
  expect(buttons).toHaveLength(3);
  expect(new Set(buttons.map(button => button.style.top)).size).toBe(3);
  expect(buttons[2]!.getAttribute('data-point')).toBe('true');
  fireEvent.click(buttons[2]!);
  expect(view.getByText('0.5s–0.5s · 0s')).toBeTruthy();
});

test('native interval buttons do not begin a pan gesture, and Fit restores Follow', () => {
  const view = render(<DurationTimelinePlot lanes={lanes} />);
  const viewport = view.getByLabelText('Scrollable duration timeline');
  viewport.setPointerCapture = vi.fn();
  fireEvent.pointerDown(view.getByRole('button', { name: /^Turn 1/ }), { button: 0, pointerId: 1 });
  expect(viewport.setPointerCapture).not.toHaveBeenCalled();
  fireEvent.click(view.getByRole('button', { name: 'Zoom in' }));
  expect(view.getByRole('button', { name: 'Follow' }).getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(view.getByRole('button', { name: 'Fit' }));
  expect(view.getByRole('button', { name: 'Follow' }).getAttribute('aria-pressed')).toBe('true');
});

test('embedded timeline isolates styles and never installs the observable recorder', () => {
  const hook = Symbol.for('katakit.devtools.observables.v1');
  const before = Reflect.get(globalThis, hook);
  const view = render(<KatakitDurationTimeline lanes={lanes} />);
  const root = view.container.querySelector('[data-katakit-duration-timeline]')!.shadowRoot!;
  expect(root.querySelector('style')?.textContent).toContain('.duration-timeline');
  expect(root.querySelectorAll('button.interval')).toHaveLength(1);
  expect(view.container.querySelector('style')).toBeNull();
  expect(Reflect.get(globalThis, hook)).toBe(before);
  view.unmount();
  expect(Reflect.get(globalThis, hook)).toBe(before);
});
