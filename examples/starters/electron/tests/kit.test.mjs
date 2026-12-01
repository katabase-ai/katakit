import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTranscriptSession } from '../src/kit.ts';

test('final recognized speech becomes a Katakit turn on stop', () => {
  const session = createTranscriptSession();
  try {
    session.callbacks.onUtteranceAdded({ id: '1', content: { kind: 'text', text: 'Follow' } });
    session.callbacks.onUtteranceFinalized({
      id: '1',
      content: { kind: 'text', text: 'Follow up.' },
    });
    session.callbacks.onStop();
    assert.deepEqual(
      session.turns$.get().map(turn => turn.text),
      ['Follow up.']
    );
  } finally {
    session.close();
  }
});
