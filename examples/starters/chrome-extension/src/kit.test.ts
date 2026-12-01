import { expect, test } from 'vitest';
import { createTranscriptSession } from './kit';

test('a saved segment and its queued delivery produce one turn; a new source can reuse its ID', () => {
  const session = createTranscriptSession();
  try {
    const captured = {
      source: { id: 'tab', startedAt: new Date(0).toISOString() },
      utterance: {
        id: 'tab/1',
        audio: { audioSourceId: 'tab' },
        content: { kind: 'text' as const, text: 'Hello from the tab.' },
      },
    };
    session.acceptUtterance(captured);
    session.acceptUtterance(captured);
    session.acceptUtterance({
      source: { id: 'next-tab', startedAt: new Date(100).toISOString() },
      utterance: {
        id: 'next-tab/1',
        audio: { audioSourceId: 'next-tab' },
        content: { kind: 'text', text: 'Another tab.' },
      },
    });
    session.onStop();
    expect(session.turns$.get().map(turn => turn.text)).toEqual([
      'Hello from the tab.',
      'Another tab.',
    ]);
  } finally {
    session.close();
  }
});
