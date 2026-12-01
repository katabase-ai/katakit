import assert from 'node:assert/strict';
import test from 'node:test';
import { createTranscriptSession } from '../src/katakit.ts';

test('final recognized speech becomes a Katakit turn; stopping flushes the remainder', () => {
  const session = createTranscriptSession();
  try {
    session.callbacks.onUtteranceAdded({ id: '1', content: { kind: 'text', text: 'hello' } });
    assert.equal(session.provisional$.get()?.text, 'hello');
    session.callbacks.onUtteranceFinalized({
      id: '1',
      content: { kind: 'text', text: 'Hello Katakit.' },
    });
    session.callbacks.onStop();
    assert.deepEqual(
      session.turns$.get().map(turn => turn.text),
      ['Hello Katakit.']
    );
  } finally {
    session.close();
  }
});
