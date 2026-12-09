// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { EventLogPlugin, makeKatakit } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import { afterEach, expect, test, vi } from 'vitest';
import { TranscriptColumn } from '../src/ui/TranscriptColumn';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const rows = (container: HTMLElement) => [
  ...container
    .querySelector('[data-katakit-transcript-turns]')!
    .shadowRoot!.querySelectorAll('article'),
];

test('the column displays completed, pending and provisional text with stable numbering', () => {
  const view = render(
    <TranscriptColumn
      completed={[{ id: 'a', text: 'First', startMs: 1000 }]}
      current={{ text: 'Second', startMs: 2000 }}
      provisional="Draft"
    />
  );
  expect(rows(view.container).map(row => row.textContent)).toEqual([
    '··Draft',
    '0200:02Second',
    '0100:01First',
  ]);
  view.rerender(
    <TranscriptColumn
      completed={[
        { id: 'a', text: 'First' },
        { id: 'b', text: 'Second' },
      ]}
    />
  );
  expect(rows(view.container).map(row => row.getAttribute('data-state'))).toEqual([
    'completed',
    'completed',
  ]);
  expect(rows(view.container).map(row => row.textContent)).toEqual(['02Second', '01First']);
});

test('replay preserves pending and completed transcript content without starting timers', () => {
  vi.useFakeTimers();
  const ingestion = makeTranscriptIngestionPlugin();
  const live = makeKatakit({ plugins: [ingestion.configure({})] }).start();
  const input = live.getMethods(ingestion);
  input.ingestTranscriptionSegment({
    id: 'one',
    speaker: 'mic',
    text: 'Hello',
    startMs: 2000,
    endMs: 2100,
  });
  const pending = live.getObservables(EventLogPlugin).events$.getAll();
  vi.advanceTimersByTime(1400);
  const completed = live.getObservables(EventLogPlugin).events$.getAll();
  live.stop();
  for (const [events, state] of [
    [pending, 'current'],
    [completed, 'completed'],
  ] as const) {
    const restoredIngestion = makeTranscriptIngestionPlugin();
    const restored = makeKatakit({
      existingEvents: events,
      plugins: [restoredIngestion.configure({})],
    }).start();
    const views = restored.getObservables(restoredIngestion);
    const view = render(
      <TranscriptColumn
        completed={views.collectedConversationTurns$.get()}
        current={views.pendingConversationTurn$.get() ?? undefined}
      />
    );
    expect(rows(view.container)[0]?.getAttribute('data-state')).toBe(state);
    expect(rows(view.container)[0]?.textContent).toContain('Hello');
    expect(vi.getTimerCount()).toBe(0);
    view.unmount();
    restored.stop();
  }
});
