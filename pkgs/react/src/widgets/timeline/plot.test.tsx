import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { TimelinePlot } from './plot';
import { Timeline, type TimelineItem } from './index';

afterEach(cleanup);

const lanes = [{ id: 'turns', label: 'Turns' }];
const items: Extract<TimelineItem, { kind: 'interval' }>[] = [
  {
    kind: 'interval',
    laneId: 'turns',
    id: 'one',
    label: 'Turn 1',
    text: 'Hello',
    startMs: 1000,
    endMs: 2000,
    pending: true,
  },
];

test('selection follows an interval as it grows and completes, without advancing its audio endpoint', () => {
  const view = render(<TimelinePlot lanes={lanes} items={items} timeLabel="Audio time" />);
  expect(view.getByText('Pending')).toBeTruthy();
  expect(view.getByRole('button', { name: /^Turn 1/ }).textContent).toBe('Pending · Hello');
  fireEvent.click(view.getByRole('button', { name: /^Turn 1/ }));
  expect(view.getByRole('button', { name: 'Follow' }).getAttribute('aria-pressed')).toBe('false');
  expect(view.getByText('Turn 1 · Pending')).toBeTruthy();
  view.rerender(
    <TimelinePlot
      lanes={lanes}
      items={[{ ...items[0]!, text: 'Hello world', endMs: 3500, pending: false }]}
    />
  );
  expect(view.queryByText('Turn 1 · Pending')).toBeNull();
  expect(view.queryByText('Pending')).toBeNull();
  expect(view.getByText('1s–3.5s · 2.5s')).toBeTruthy();
  expect(view.getByRole('button', { name: /^Turn 1/ }).getAttribute('aria-pressed')).toBe('true');
  view.rerender(<TimelinePlot lanes={[]} items={[]} />);
  expect(view.queryByRole('button', { name: 'Close item details' })).toBeNull();
});

test('overlapping and zero-duration intervals have distinct selectable rows', () => {
  const view = render(
    <TimelinePlot
      lanes={[{ id: 'one', label: 'Utterances' }]}
      items={[
        {
          kind: 'interval',
          laneId: 'one',
          id: 'a',
          label: 'A',
          text: 'First',
          startMs: 0,
          endMs: 1000,
        },
        {
          kind: 'interval',
          laneId: 'one',
          id: 'b',
          label: 'B',
          text: 'Overlap',
          startMs: 500,
          endMs: 1000,
        },
        {
          kind: 'interval',
          laneId: 'one',
          id: 'c',
          label: 'C',
          text: 'No duration',
          startMs: 500,
          endMs: 500,
        },
        {
          kind: 'interval',
          laneId: 'one',
          id: 'd',
          label: 'D',
          text: 'Invalid',
          startMs: NaN,
          endMs: 1000,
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
  const view = render(<TimelinePlot lanes={lanes} items={items} />);
  const viewport = view.getByLabelText('Scrollable timeline');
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
  const view = render(<Timeline lanes={lanes} items={items} />);
  const root = view.container.querySelector('[data-katakit-timeline]')!.shadowRoot!;
  expect(root.querySelector('style')?.textContent).toContain('.timeline');
  expect(root.querySelectorAll('button.interval')).toHaveLength(1);
  expect(view.container.querySelector('style')).toBeNull();
  expect(Reflect.get(globalThis, hook)).toBe(before);
  view.unmount();
  expect(Reflect.get(globalThis, hook)).toBe(before);
});

test('points cluster and cycle through stable IDs without moving the independent playhead', () => {
  const onSelect = vi.fn();
  const onPreview = vi.fn();
  const points: TimelineItem[] = [
    { kind: 'point', laneId: 'turns', id: 'event:1', label: 'First', timeMs: 1100 },
    { kind: 'point', laneId: 'turns', id: 'event:2', label: 'Second', timeMs: 1101 },
  ];
  const view = render(
    <TimelinePlot
      lanes={lanes}
      items={points}
      originMs={1000}
      playheadMs={1500}
      selectedId={null}
      onSelect={onSelect}
      onPreview={onPreview}
    />
  );
  const cluster = view.getByRole('button', { name: /2 events; click to cycle/ });
  expect(cluster.textContent).toBe('2');
  expect((view.getByRole('group', { name: 'Turns' }) as HTMLElement).style.height).toBe('54px');
  const playhead = view.getByLabelText('Playhead');
  const position = (playhead as HTMLElement).style.left;
  fireEvent.pointerEnter(cluster);
  expect(onPreview).toHaveBeenCalledWith('event:1');
  fireEvent.click(cluster);
  expect(onSelect).toHaveBeenLastCalledWith('event:1');
  view.rerender(
    <TimelinePlot
      lanes={lanes}
      items={points}
      originMs={1000}
      playheadMs={1500}
      selectedId="event:1"
      onSelect={onSelect}
      onPreview={onPreview}
    />
  );
  fireEvent.click(view.getByRole('button', { name: /2 events; click to cycle/ }));
  expect(onSelect).toHaveBeenLastCalledWith('event:2');
  expect((view.getByLabelText('Playhead') as HTMLElement).style.left).toBe(position);
  fireEvent.pointerLeave(cluster);
  expect(onPreview).toHaveBeenLastCalledWith(null);
});

test('selection survives text becoming an interval, and lanes can be controlled', () => {
  const onVisibleLanesChange = vi.fn();
  const draft: TimelineItem = {
    kind: 'text',
    laneId: 'turns',
    id: 'draft:1',
    label: 'Utterance',
    text: 'Hel',
    timeMs: 400,
    endMs: 500,
  };
  const view = render(
    <TimelinePlot
      lanes={lanes}
      items={[draft]}
      selectedId="draft:1"
      visibleLaneIds={['turns']}
      onVisibleLanesChange={onVisibleLanesChange}
    />
  );
  expect(view.getByRole('button', { name: /^Utterance/ }).getAttribute('aria-pressed')).toBe(
    'true'
  );
  view.rerender(
    <TimelinePlot
      lanes={lanes}
      items={[
        {
          kind: 'interval',
          laneId: 'turns',
          id: 'draft:1',
          label: 'Utterance',
          text: 'Hello',
          startMs: 400,
          endMs: 1000,
        },
      ]}
      selectedId="draft:1"
      visibleLaneIds={['turns']}
      onVisibleLanesChange={onVisibleLanesChange}
    />
  );
  expect(view.getByRole('button', { name: /^Utterance/ }).getAttribute('aria-pressed')).toBe(
    'true'
  );
  fireEvent.click(view.getByRole('button', { name: /Lanes/ }));
  fireEvent.change(view.getByRole('textbox', { name: 'Search lanes' }), {
    target: { value: 'turns' },
  });
  fireEvent.click(view.getByRole('checkbox', { name: 'Turns' }));
  expect(onVisibleLanesChange).toHaveBeenCalledWith([]);
  expect(view.getByRole('group', { name: 'Turns' })).toBeTruthy();
});

test('hiding another lane does not change a lane’s default color', () => {
  const lanes = [
    { id: 'utterances', label: 'Utterances' },
    { id: 'turns', label: 'Turns' },
  ];
  const view = render(<TimelinePlot lanes={lanes} items={[]} />);
  fireEvent.click(view.getByRole('button', { name: /Lanes/ }));
  fireEvent.click(view.getByRole('checkbox', { name: 'Utterances' }));
  expect(view.getByRole('group', { name: 'Turns' }).parentElement?.getAttribute('data-color')).toBe(
    '1'
  );
});
