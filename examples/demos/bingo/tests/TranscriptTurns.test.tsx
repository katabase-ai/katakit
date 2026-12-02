import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { TranscriptTurns } from '../src/ui/TranscriptTurns';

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
