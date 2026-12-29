import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTranscriptSession } from '../src/kit.ts';

test('capture stop leaves the final words pending; session close completes the turn', () => {
  const session = createTranscriptSession();
  try {
    session.onProvisional('Follow');
    session.onFinal({ id: '1', sourceId: 'mic', text: 'Follow up.' });
    session.onStop();
    assert.equal(session.pending$.get()?.text, 'Follow up.');
    assert.deepEqual(session.turns$.get(), []);
  } finally {
    session.close();
  }
  assert.deepEqual(
    session.turns$.get().map(turn => turn.text),
    ['Follow up.']
  );
});
