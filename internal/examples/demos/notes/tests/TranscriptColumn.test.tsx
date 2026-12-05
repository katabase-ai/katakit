// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react';
import { BehaviorSubject } from 'rxjs';
import { afterEach, expect, test } from 'vitest';
import { TranscriptColumn } from '../src/ui/TranscriptColumn';

afterEach(cleanup);

test('the local adapter subscribes while the shared frame receives plain transcript data', () => {
  const conversationTurns$ = new BehaviorSubject([
    { id: 'a', sourceId: 'mic', text: 'First', startMs: 1000 },
  ]);
  const currentTurn$ = new BehaviorSubject<{ text: string; startMs: number } | undefined>(
    undefined
  );
  const provisional$ = new BehaviorSubject<string | undefined>(undefined);
  const view = render(
    <TranscriptColumn transcript={{ conversationTurns$, currentTurn$, provisional$ }}>
      <p>Local note</p>
    </TranscriptColumn>
  );
  const frame = view.container.querySelector('aside.transcript-turns')!;
  const turns = () => frame.querySelector('[data-katakit-transcript-turns]')!.shadowRoot!;
  expect(frame.textContent).toContain('Local note');
  expect(turns().textContent).toContain('First');
  act(() => currentTurn$.next({ text: 'Pending', startMs: 2000 }));
  expect(turns().textContent).toContain('Pending');
  view.unmount();
  expect(conversationTurns$.observers.length).toBe(0);
  expect(currentTurn$.observers.length).toBe(0);
  expect(provisional$.observers.length).toBe(0);
});
