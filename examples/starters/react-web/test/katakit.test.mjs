import assert from 'node:assert/strict';
import test from 'node:test';
import { createTranscriptSession } from '../src/katakit.ts';

test('capture stop leaves the final words pending; session close completes the turn', () => {
  const session = createTranscriptSession();
  try {
    session.onProvisional('hello');
    assert.equal(session.provisional$.get()?.text, 'hello');
    session.onFinal({ id: '1', sourceId: 'mic', text: 'Hello Katakit.' });
    session.onStop();
    assert.equal(session.pending$.get()?.text, 'Hello Katakit.');
    assert.deepEqual(session.turns$.get(), []);
  } finally {
    session.close();
  }
  assert.deepEqual(
    session.turns$.get().map(turn => turn.text),
    ['Hello Katakit.']
  );
});
