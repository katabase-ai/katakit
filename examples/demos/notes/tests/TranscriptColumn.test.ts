import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BehaviorSubject } from 'rxjs';
import { expect, test } from 'vitest';
import { TranscriptColumn } from '../src/ui/TranscriptColumn';

test('the local transcript adapter can render without leaking view subscriptions on the server', () => {
  const conversationTurns$ = new BehaviorSubject([
    { id: 'a', sourceId: 'mic', text: 'First', startMs: 1000 },
  ]);
  const currentTurn$ = new BehaviorSubject<{ text: string; startMs: number } | undefined>(
    undefined
  );
  const provisional$ = new BehaviorSubject<string | undefined>(undefined);
  const html = renderToStaticMarkup(
    createElement(
      TranscriptColumn,
      { transcript: { conversationTurns$, currentTurn$, provisional$ } },
      createElement('p', null, 'Local note')
    )
  );
  expect(html).toContain('aria-label="Transcript"');
  expect(html).toContain('Local note');
  expect(conversationTurns$.observers.length).toBe(0);
  expect(currentTurn$.observers.length).toBe(0);
  expect(provisional$.observers.length).toBe(0);
});
