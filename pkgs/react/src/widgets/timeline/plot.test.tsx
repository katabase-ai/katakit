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
  expect(view.getByText('0s–2.5s · 2.5s')).toBeTruthy();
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
      endMs={2000}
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
      endMs={2000}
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

test('derives bounds from item times, not array order or visible lanes, and rebases after retention', () => {
  const tracks = [
    { id: 'early', label: 'Early' },
    { id: 'late', label: 'Late' },
  ];
  const early: TimelineItem = {
    kind: 'point',
    id: 'early',
    laneId: 'early',
    label: 'Early event',
    timeMs: 1000,
  };
  const late: TimelineItem = {
    kind: 'interval',
    id: 'late',
    laneId: 'late',
    label: 'Late interval',
    startMs: 2000,
    endMs: 5000,
  };
  const view = render(<TimelinePlot lanes={tracks} items={[late, early]} />);
  expect(view.getByRole('button', { name: /^Late interval/ }).getAttribute('aria-label')).toContain(
    '1s–4s'
  );
  fireEvent.click(view.getByRole('button', { name: /Lanes/ }));
  fireEvent.click(view.getByRole('checkbox', { name: 'Early' }));
  expect(view.getByRole('button', { name: /^Late interval/ }).getAttribute('aria-label')).toContain(
    '1s–4s'
  );
  view.rerender(<TimelinePlot lanes={tracks} items={[late]} />);
  expect(view.getByRole('button', { name: /^Late interval/ }).getAttribute('aria-label')).toContain(
    '0s–3s'
  );
  view.rerender(<TimelinePlot lanes={tracks} items={[late, early]} originMs={0} />);
  expect(view.getByRole('button', { name: /^Late interval/ }).getAttribute('aria-label')).toContain(
    '2s–5s'
  );
});

test('explicit bounds reserve space and clip crossing intervals without rewriting their times', () => {
  const interval: TimelineItem = {
    kind: 'interval',
    id: 'long',
    laneId: 'turns',
    label: 'Long',
    startMs: 1000,
    endMs: 6000,
  };
  const point: TimelineItem = {
    kind: 'point',
    id: 'outside',
    laneId: 'turns',
    label: 'Outside',
    timeMs: 5000,
  };
  const view = render(
    <TimelinePlot lanes={lanes} items={[interval, point]} originMs={2000} endMs={4000} />
  );
  const bar = view.getByRole('button', { name: /^Long/ });
  expect(bar.style.left).toBe('14px');
  expect(view.queryByRole('button', { name: /Outside/ })).toBeNull();
  expect(bar.getAttribute('aria-label')).toContain('-1s–4s');
  fireEvent.click(bar);
  expect(view.getByText('-1s–4s · 5s')).toBeTruthy();
  const clippedWidth = Number.parseFloat(bar.style.width);
  view.rerender(<TimelinePlot lanes={lanes} items={[interval]} originMs={2000} endMs={7000} />);
  expect(Number.parseFloat(view.getByRole('button', { name: /^Long/ }).style.width)).toBeLessThan(
    clippedWidth
  );
  expect(view.getByText('-1s–4s · 5s')).toBeTruthy();
});

test('the latest endpoint sets the right bound until an explicit end reserves the range', () => {
  const early: TimelineItem = {
    kind: 'interval',
    id: 'early',
    laneId: 'turns',
    label: 'Early',
    startMs: 1000,
    endMs: 2000,
  };
  const late: TimelineItem = {
    kind: 'text',
    id: 'late',
    laneId: 'turns',
    label: 'Late',
    timeMs: 3000,
    endMs: 5000,
  };
  const view = render(<TimelinePlot lanes={lanes} items={[late, early]} />);
  const earlyWidth = () =>
    Number.parseFloat(view.getByRole('button', { name: /^Early/ }).style.width);
  const withLate = earlyWidth();
  view.rerender(<TimelinePlot lanes={lanes} items={[early]} />);
  expect(earlyWidth()).toBeGreaterThan(withLate);
  view.rerender(<TimelinePlot lanes={lanes} items={[early]} endMs={5000} />);
  expect(earlyWidth()).toBe(withLate);
});

test('time labels switch between origin-relative and caller-clock seconds without moving items', () => {
  const view = render(<TimelinePlot lanes={lanes} items={items} originMs={1500} endMs={3000} />);
  const bar = () => view.getByRole('button', { name: /^Turn 1/ });
  const position = bar().style.left;
  expect(bar().getAttribute('aria-label')).toContain('-0.5s–0.5s');
  fireEvent.click(bar());
  expect(view.getByText('-0.5s–0.5s · 1s')).toBeTruthy();
  expect(view.container.querySelector('.ticks span')?.textContent).toBe('0s');

  view.rerender(
    <TimelinePlot
      lanes={lanes}
      items={items}
      originMs={1500}
      endMs={3000}
      timeLabelMode="absolute"
    />
  );
  expect(bar().style.left).toBe(position);
  expect(bar().getAttribute('aria-label')).toContain('1s–2s');
  expect(view.getByText('1s–2s · 1s')).toBeTruthy();
  expect(view.container.querySelector('.ticks span')?.textContent).toBe('1.5s');
});

test('hidden time labels keep geometry, selection, and grid without exposing times', () => {
  const points: TimelineItem[] = [
    { kind: 'point', laneId: 'turns', id: 'first', label: 'First', timeMs: 1000 },
    { kind: 'point', laneId: 'turns', id: 'second', label: 'Second', timeMs: 1001 },
  ];
  const view = render(
    <TimelinePlot lanes={lanes} items={points} playheadMs={1000} timeLabel="Audio time" />
  );
  const cluster = view.getByRole('button', { name: /2 events; click to cycle/ });
  const position = cluster.style.left;
  const gridCount = view.container.querySelectorAll('.grid-line').length;
  fireEvent.click(cluster);
  expect(view.container.querySelector('.timing')?.textContent).toBe('0s');

  view.rerender(
    <TimelinePlot
      lanes={lanes}
      items={points}
      playheadMs={1000}
      timeLabel="Audio time"
      timeLabelMode="hidden"
    />
  );
  expect(view.getByRole('button', { name: 'Turns, 2 events; click to cycle' }).style.left).toBe(
    position
  );
  expect(view.queryByText('Audio time')).toBeNull();
  expect(view.queryByText('0s')).toBeNull();
  expect(view.container.querySelectorAll('.ticks span')).toHaveLength(0);
  expect(view.container.querySelectorAll('.grid-line')).toHaveLength(gridCount);
  expect(view.container.querySelector('.ruler')?.classList.contains('ruler-compact')).toBe(true);
  expect(view.getByLabelText('Playhead')).toBeTruthy();
  expect(view.getByText('First')).toBeTruthy();
  expect(view.container.querySelector('.timing')).toBeNull();
});

test('bounds work with empty data and invalid items do not affect derived bounds', () => {
  const view = render(
    <TimelinePlot
      lanes={lanes}
      items={[
        { kind: 'point', id: 'bad', laneId: 'turns', label: 'Bad', timeMs: NaN },
        { kind: 'point', id: 'unknown', laneId: 'missing', label: 'Unknown', timeMs: -1000 },
      ]}
      originMs={1000}
      endMs={3000}
    />
  );
  expect(view.getByText('No items yet.')).toBeTruthy();
  expect(view.queryByRole('button', { name: /^Bad/ })).toBeNull();
  view.rerender(<TimelinePlot lanes={lanes} items={items} originMs={3000} endMs={1000} />);
  expect(view.getByText('No items yet.')).toBeTruthy();
});
