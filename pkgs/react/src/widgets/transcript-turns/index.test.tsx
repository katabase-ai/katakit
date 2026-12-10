import { act, cleanup, render } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, expect, test } from 'vitest';
import { TranscriptTurns } from './index';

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
    'draft',
    '0300:03third',
    '02second',
    '0100:011.5sfirst',
  ]);
  expect(entries(view.container).map(row => row.getAttribute('data-state'))).toEqual([
    'provisional',
    'current',
    'completed',
    'completed',
  ]);
  // Untimed and provisional rows retain the same cells as timed rows.
  expect(
    entries(view.container).map(row => [...row.children].map(cell => cell.classList[0]))
  ).toEqual(Array.from({ length: 4 }, () => ['index', 'time', 'duration', 'body']));
  expect(entries(view.container)[0]?.querySelector('.index')?.textContent).toBe('');
  expect(entries(view.container)[2]?.querySelector('.time')?.getAttribute('aria-hidden')).toBe(
    'true'
  );
  expect(entries(view.container)[1]?.querySelector('.duration')?.getAttribute('aria-hidden')).toBe(
    'true'
  );
  view.rerender(<TranscriptTurns {...props} provisionalText="changed" order="oldest-first" />);
  expect(entries(view.container).map(row => row.textContent)).toEqual([
    '0100:011.5sfirst',
    '02second',
    '0300:03third',
    'changed',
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

test('hides and restores chronological indices independently of the timing columns', () => {
  const props = {
    completedTurns: [
      { id: 'first', text: 'first', startMs: 0, endMs: 1200 },
      { id: 'second', text: 'second' },
    ],
    currentTurn: { text: 'current' },
    provisionalText: 'draft',
    showDuration: true,
  };
  const view = render(<TranscriptTurns {...props} showIndices={false} showTimestamps={false} />);
  expect(shadow(view.container).querySelectorAll('.index, .time')).toHaveLength(0);
  expect(entries(view.container).map(row => row.textContent)).toEqual([
    'draft',
    'current',
    'second',
    '1.2sfirst',
  ]);
  expect(entries(view.container).map(row => row.querySelector('.duration')?.textContent)).toEqual([
    '',
    '',
    '',
    '1.2s',
  ]);

  view.rerender(<TranscriptTurns {...props} order="oldest-first" />);
  expect(entries(view.container).map(row => row.querySelector('.index')?.textContent)).toEqual([
    '01',
    '02',
    '03',
    '',
  ]);
  expect(shadow(view.container).querySelector('[aria-live]')?.textContent).toBe('');
});

test('shows caller-supplied participant names with blank aligned cells only when enabled', () => {
  const props = {
    completedTurns: [
      { id: 'a', text: 'first', participantName: 'Alex' },
      { id: 'b', text: 'second' },
    ],
    currentTurn: { text: 'third', participantName: 'Morgan' },
    provisionalText: 'draft',
    provisionalParticipantName: 'Morgan',
  };
  const view = render(<TranscriptTurns {...props} />);
  expect(shadow(view.container).querySelectorAll('.participant')).toHaveLength(0);
  view.rerender(<TranscriptTurns {...props} showParticipants showDuration />);
  expect(
    entries(view.container).map(row => [...row.children].map(cell => cell.classList[0]))
  ).toEqual(Array.from({ length: 4 }, () => ['index', 'time', 'duration', 'participant', 'body']));
  expect(
    entries(view.container).map(row => row.querySelector('.participant')?.textContent)
  ).toEqual(['Morgan', 'Morgan', '', 'Alex']);
  expect(
    entries(view.container)[2]?.querySelector('.participant')?.getAttribute('aria-hidden')
  ).toBe('true');
  view.rerender(<TranscriptTurns {...props} showParticipants order="oldest-first" />);
  expect(
    entries(view.container).map(row => row.querySelector('.participant')?.textContent)
  ).toEqual(['Alex', '', 'Morgan', 'Morgan']);
  view.rerender(
    <TranscriptTurns
      {...props}
      showParticipants
      completedTurns={[
        ...props.completedTurns,
        { id: 'c', text: 'fourth', participantName: 'Alex' },
      ]}
    />
  );
  expect(shadow(view.container).querySelector('[aria-live]')?.textContent).toBe(
    'Turn 3: Alex: fourth'
  );
});

test('caps the newest rows across all states without renumbering or discarding announcements', () => {
  const completedTurns = [
    { id: 'a', text: 'first' },
    { id: 'b', text: 'second' },
    { id: 'c', text: 'third' },
  ];
  const props = {
    completedTurns,
    currentTurn: { text: 'current' },
    provisionalText: 'draft',
  };
  const view = render(<TranscriptTurns {...props} maxRows={3} />);
  expect(entries(view.container).map(row => row.textContent)).toEqual([
    'draft',
    '04current',
    '03third',
  ]);
  view.rerender(<TranscriptTurns {...props} maxRows={3} order="oldest-first" />);
  expect(entries(view.container).map(row => row.textContent)).toEqual([
    '03third',
    '04current',
    'draft',
  ]);
  view.rerender(<TranscriptTurns {...props} maxRows={2} />);
  expect(entries(view.container).map(row => row.textContent)).toEqual(['draft', '04current']);
  view.rerender(<TranscriptTurns {...props} maxRows={1} />);
  expect(entries(view.container).map(row => row.textContent)).toEqual(['draft']);
  view.rerender(<TranscriptTurns {...props} maxRows={0} />);
  expect(entries(view.container)).toHaveLength(0);
  view.rerender(<TranscriptTurns {...props} provisionalText={undefined} maxRows={2} />);
  expect(entries(view.container).map(row => row.textContent)).toEqual(['04current', '03third']);
  view.rerender(
    <TranscriptTurns
      {...props}
      maxRows={2}
      completedTurns={[...completedTurns, { id: 'd', text: 'fourth' }]}
    />
  );
  expect(entries(view.container).map(row => row.textContent)).toEqual(['draft', '05current']);
  expect(shadow(view.container).querySelector('[aria-live]')?.textContent).toBe('Turn 4: fourth');
  view.rerender(<TranscriptTurns {...props} maxRows={-1} />);
  expect(entries(view.container)).toHaveLength(5);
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

test('Strict Mode announces only new completed turns across recreated props and draft revisions', () => {
  const first = { id: 'a', text: 'first' };
  const view = render(
    <StrictMode>
      <TranscriptTurns completedTurns={[first]} />
    </StrictMode>
  );
  const liveText = () => shadow(view.container).querySelector('[aria-live]')?.textContent;
  expect(liveText()).toBe('');
  view.rerender(
    <StrictMode>
      <TranscriptTurns completedTurns={[{ ...first, text: 'edited' }]} provisionalText="draft" />
    </StrictMode>
  );
  expect(liveText()).toBe('');
  view.rerender(
    <StrictMode>
      <TranscriptTurns
        completedTurns={[first, { id: 'b', text: 'second', participantName: 'Alex' }]}
        showParticipants
        maxRows={0}
      />
    </StrictMode>
  );
  expect(liveText()).toBe('Turn 2: Alex: second');
  view.rerender(
    <StrictMode>
      <TranscriptTurns completedTurns={[first, { id: 'b', text: 'revised' }]} />
    </StrictMode>
  );
  expect(liveText()).toBe('Turn 2: Alex: second');
  view.rerender(
    <StrictMode>
      <TranscriptTurns completedTurns={[{ id: 'different', text: 'restored' }]} />
    </StrictMode>
  );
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
    '0200:000.0stimed',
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
  const styles = shadow(view.container).querySelector('style')?.textContent;
  expect(styles).toContain('.transcript');
  expect(styles).toContain('var(--color-paper-2, light-dark(');
  expect(styles).not.toContain('color-scheme: dark');
  expect(shadow(view.container).querySelector('link[rel="stylesheet"]')?.getAttribute('href')).toBe(
    'data:text/css,'
  );
  expect(view.container.querySelector('style')).toBeNull();
  expect(view.container.querySelector('section')).toBeNull();
  act(() => view.unmount());
  expect(view.container.querySelector('[data-katakit-transcript-turns]')).toBeNull();
});
