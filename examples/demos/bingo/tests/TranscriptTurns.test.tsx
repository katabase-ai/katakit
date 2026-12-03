import { existsSync, readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { EventLogPlugin, makeKatakit } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import { afterEach, expect, test, vi } from 'vitest';
import { TranscriptTurns } from '../src/ui/TranscriptTurns';

afterEach(() => vi.useRealTimers());

test('renders completed turns newest first, with pending and provisional text', () => {
  const html = renderToStaticMarkup(
    <TranscriptTurns
      completed={[{ id: 'first', text: 'First', startMs: 1000 }]}
      current={{ text: 'Still speaking', startMs: 2000 }}
      provisional="Next words"
    />
  );
  expect(html.indexOf('Next words')).toBeLessThan(html.indexOf('Still speaking'));
  expect(html.indexOf('Still speaking')).toBeLessThan(html.indexOf('First'));
  expect(html).toContain('02</span>');
  expect(html).toContain('01</span>');
  expect(html).toContain('00:02');
  expect(html).toContain('00:01');
  expect(html).toMatch(
    /data-live="true"[^>]*><span[^>]*>02<\/span><time class="transcript-entry-time">00:02<\/time><div class="transcript-entry-body"><p>Still speaking<\/p>/
  );
  expect(html).toMatch(
    /data-live="false"[^>]*><span[^>]*>01<\/span><time class="transcript-entry-time">00:01<\/time><div class="transcript-entry-body"><p>First<\/p>/
  );
  expect(html).not.toContain('Turn in progress');
  expect(html).toMatch(
    /data-interim="true"[^>]*><span[^>]*>··<\/span><span class="transcript-entry-time" aria-hidden="true"><\/span><div class="transcript-entry-body"><p>Next words<\/p>/
  );
});

test('the same turn becomes completed without changing its row structure or newest-first order', () => {
  const html = renderToStaticMarkup(
    <TranscriptTurns
      completed={[
        { id: 'first', text: 'First', startMs: 1000 },
        { id: 'second', text: 'Still speaking', startMs: 2000 },
      ]}
    />
  );
  expect(html).toMatch(
    /data-live="false"[^>]*><span[^>]*>02<\/span><time class="transcript-entry-time">00:02<\/time><div class="transcript-entry-body"><p>Still speaking<\/p>/
  );
  expect(html.indexOf('Still speaking')).toBeLessThan(html.indexOf('First'));
});

test('replaying the recorded transcript preserves pending and completed row presentation', () => {
  vi.useFakeTimers();
  const ingestion = makeTranscriptIngestionPlugin();
  const live = makeKatakit({ plugins: [ingestion.configure({})] }).start();
  const input = live.getMethods(ingestion);
  const views = live.getObservables(ingestion);
  const history = live.getObservables(EventLogPlugin).events$;
  const render = (state: typeof views) =>
    renderToStaticMarkup(
      <TranscriptTurns
        completed={state.collectedConversationTurns$.get()}
        current={state.pendingConversationTurn$.get() ?? undefined}
      />
    );
  input.ingestUtterance({ id: 'one', speaker: 'mic', text: 'Hello', startMs: 2000, endMs: 2100 });
  const pendingHistory = history.getAll();
  const pendingMarkup = render(views);
  expect(pendingMarkup).toContain('data-live="true"');
  vi.advanceTimersByTime(1400);
  const completedHistory = history.getAll();
  const completedMarkup = render(views);
  expect(completedMarkup).toContain('data-live="false"');
  expect(completedMarkup).toContain('00:02');
  live.stop();

  for (const [events, expected] of [
    [pendingHistory, pendingMarkup],
    [completedHistory, completedMarkup],
  ] as const) {
    const restoredIngestion = makeTranscriptIngestionPlugin();
    const restored = makeKatakit({
      existingEvents: events,
      plugins: [restoredIngestion.configure({})],
    }).start();
    const state = restored.getObservables(restoredIngestion);
    expect(render(state)).toBe(expected);
    expect(restored.getObservables(EventLogPlugin).events$.getAll()).toEqual(events);
    expect(vi.getTimerCount()).toBe(0);
    restored.stop();
  }
});

test('Bingo row styles keep time beside text, dim live text and omit dividers', () => {
  const path = 'src/ui/transcript-turns.css';
  const css = readFileSync(existsSync(path) ? path : `examples/demos/bingo/${path}`, 'utf8');
  const row = css.match(/\.transcript-entry \{([^}]+)\}/)?.[1];
  expect(row).toMatch(/grid-template-columns: 1\.75rem 3\.25rem minmax\(0, 1fr\)/);
  expect(row).toContain('padding: 0.5rem 0');
  expect(row).not.toContain('border-bottom');
  expect(css).toMatch(
    /\.transcript-entry\[data-live='true'\] p,\s*\.transcript-entry\[data-interim='true'\] p \{\s*color: var\(--color-muted/
  );
});

test('the full view reads oldest first and labels pending and provisional speech without numbering the draft', () => {
  const completed = [{ id: 'first', text: 'First', startMs: 1000 }];
  const html = renderToStaticMarkup(
    <TranscriptTurns
      completed={completed}
      current={{ text: 'Still speaking', startMs: 2000 }}
      provisional="Next words"
      order="oldest-first"
      layout="full"
      currentLabel="Turn in progress"
      provisionalLabel="Listening"
    />
  );
  expect(html.indexOf('First')).toBeLessThan(html.indexOf('Still speaking'));
  expect(html.indexOf('Still speaking')).toBeLessThan(html.indexOf('Next words'));
  expect(html).toContain('Turn in progress');
  expect(html).toContain('Listening');
  expect(html).toMatch(
    /<div class="transcript-entry-body"><p>Next words<\/p><span class="transcript-entry-status">Listening<\/span><\/div>/
  );
  expect(html).toContain('02</span>');
  expect(completed).toEqual([{ id: 'first', text: 'First', startMs: 1000 }]);
});

test('empty content and demo-specific missing timestamps are supplied by the caller', () => {
  expect(
    renderToStaticMarkup(
      <TranscriptTurns completed={[]} emptyState={<p>Your words will appear here…</p>} />
    )
  ).toContain('Your words will appear here…');
  expect(
    renderToStaticMarkup(
      <TranscriptTurns
        completed={[{ id: 'first', text: 'First' }]}
        formatTime={ms => (ms === undefined ? 'Time unavailable' : String(ms))}
      />
    )
  ).toContain('Time unavailable');
});
