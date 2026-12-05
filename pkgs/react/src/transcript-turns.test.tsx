import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { TranscriptTurns } from './transcript-turns';

afterEach(cleanup);

const shadow = (container: HTMLElement) => container.firstElementChild!.shadowRoot!;
const entries = (container: HTMLElement) => [...shadow(container).querySelectorAll('article')];

test('orders numbered turns chronologically without counting revisable text', () => {
  const props = {
    completedTurns: [
      { id: 'a', text: 'first', startMs: 1000, endMs: 2500 },
      { id: 'b', text: 'second' },
    ],
    currentTurn: { text: 'third', startMs: 3000 },
    provisionalText: 'draft',
    showDuration: true,
  };
  const view = render(<TranscriptTurns {...props} />);
  expect(entries(view.container).map(row => row.textContent)).toEqual([
    '··draft',
    '0300:03third',
    '02second',
    '0100:01first1.5s',
  ]);
  expect(entries(view.container).map(row => row.getAttribute('data-state'))).toEqual([
    'provisional',
    'current',
    'completed',
    'completed',
  ]);
  view.rerender(<TranscriptTurns {...props} provisionalText="changed" order="oldest-first" />);
  expect(entries(view.container).map(row => row.textContent)).toEqual([
    '0100:01first1.5s',
    '02second',
    '0300:03third',
    '··changed',
  ]);
  expect(shadow(view.container).querySelector('[aria-live]')?.textContent).toBe('');
  view.rerender(
    <TranscriptTurns
      completedTurns={[...props.completedTurns, { id: 'c', text: 'third', startMs: 3000 }]}
    />
  );
  expect(entries(view.container).map(row => row.getAttribute('data-state'))).toEqual([
    'completed',
    'completed',
    'completed',
  ]);
  expect(shadow(view.container).querySelector('[aria-live]')?.textContent).toBe('Turn 3: third');
});

test('supports missing time, labels, formatting and empty content without making up durations', () => {
  const view = render(
    <TranscriptTurns completedTurns={[]} label="Audio transcript" emptyMessage="Speak now" />
  );
  expect(shadow(view.container).querySelector('section')?.getAttribute('aria-label')).toBe(
    'Audio transcript'
  );
  expect(shadow(view.container).textContent).toContain('Speak now');
  view.rerender(
    <TranscriptTurns
      completedTurns={[{ id: 'missing', text: 'untimed' }]}
      currentTurn={{ text: 'now' }}
      provisionalText="maybe"
      currentLabel="In progress"
      provisionalLabel="Listening"
      showDuration
      formatTime={ms => (ms === undefined ? 'Time unavailable' : String(ms))}
    />
  );
  expect(entries(view.container)[1]?.textContent).toContain('Time unavailable');
  expect(shadow(view.container).textContent).not.toContain('0.0s');
  expect(shadow(view.container).textContent).toContain('Listening');
  expect(shadow(view.container).textContent).toContain('In progress');
  view.rerender(
    <TranscriptTurns completedTurns={[{ id: 'x', text: 'untimed' }]} showTimestamps={false} />
  );
  expect(shadow(view.container).querySelector('.time')).toBeNull();
});

test('announces each newly appended turn, but not restored history or replacements', () => {
  const first = { id: 'a', text: 'first' };
  const second = { id: 'b', text: 'second' };
  const third = { id: 'c', text: 'third' };
  const view = render(<TranscriptTurns completedTurns={[first]} />);
  const liveText = () => shadow(view.container).querySelector('[aria-live]')?.textContent;
  expect(liveText()).toBe('');
  view.rerender(<TranscriptTurns completedTurns={[first, second, third]} />);
  expect(liveText()).toBe('Turn 2: second Turn 3: third');
  view.rerender(<TranscriptTurns completedTurns={[first, { ...second, text: 'edited' }, third]} />);
  expect(liveText()).toBe('Turn 2: second Turn 3: third');
  view.rerender(<TranscriptTurns completedTurns={[]} />);
  expect(liveText()).toBe('');
  view.rerender(<TranscriptTurns completedTurns={[first]} />);
  expect(liveText()).toBe('Turn 1: first');
  view.rerender(<TranscriptTurns completedTurns={[third]} />);
  expect(liveText()).toBe('');
});

test('does not turn invalid audio offsets into zero timestamps or durations', () => {
  const view = render(
    <TranscriptTurns
      completedTurns={[
        { id: 'missing', text: 'untimed', startMs: -1, endMs: -1 },
        { id: 'valid', text: 'timed', startMs: 0, endMs: 0 },
      ]}
      showDuration
    />
  );
  expect(entries(view.container).map(row => row.textContent)).toEqual([
    '0200:00timed0.0s',
    '01untimed',
  ]);
  view.rerender(
    <TranscriptTurns
      completedTurns={[{ id: 'missing', text: 'untimed', startMs: -1, endMs: -1 }]}
      showDuration
      formatTime={ms => (ms === undefined ? 'Time unavailable' : String(ms))}
    />
  );
  expect(entries(view.container)[0]?.textContent).toBe('01Time unavailableuntimed');
});

test('styles are mounted in the shadow root, not in the host document', () => {
  const view = render(<TranscriptTurns completedTurns={[]} />);
  expect(shadow(view.container).querySelector('style')?.textContent).toContain('.transcript');
  expect(view.container.querySelector('style')).toBeNull();
  expect(view.container.querySelector('section')).toBeNull();
  act(() => view.unmount());
  expect(view.container.querySelector('[data-katakit-transcript-turns]')).toBeNull();
});
