import { expect, it } from 'vitest';
import { createTextSession } from './session';

it('ingests recognized speech through Katakit and flushes a conversation turn', () => {
  const session = createTextSession();
  const source = { id: 'clip-one', startedAt: new Date(0), meta: { durationMs: 1250 } };
  expect(() => session.acceptRecognized('  ', source)).toThrow('No speech');
  session.acceptRecognized('  sample line  ', source);
  expect(session.turns$.get()).toMatchObject([
    { text: 'sample line', audio: { audioSourceId: source.id } },
  ]);
  expect(session.turns$.get()[0]?.audio?.startMs).toBeUndefined();
  expect(session.turns$.get()[0]?.audio?.endMs).toBeUndefined();
  session.acceptRecognized('second line', { id: 'clip-two', startedAt: new Date(2000) });
  expect(session.turns$.get().map(turn => turn.text)).toEqual(['sample line', 'second line']);
  session.close();
});
