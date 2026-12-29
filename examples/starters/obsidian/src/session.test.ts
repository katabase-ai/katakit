import { expect, it, vi } from 'vitest';
import { createTextSession } from './session';

it('completes recognized clips on silence or when the view closes', () => {
  vi.useFakeTimers();
  const session = createTextSession();
  try {
    expect(() => session.acceptRecognized('  ', 100)).toThrow('No speech');
    session.acceptRecognized('  sample line  ', 1250);
    vi.advanceTimersByTime(1400);
    expect(session.turns$.get()).toMatchObject([{ text: 'sample line', startMs: 0, endMs: 1250 }]);
    session.acceptRecognized('second line', 920);
  } finally {
    session.close();
    vi.useRealTimers();
  }
  expect(session.turns$.get().map(turn => turn.text)).toEqual(['sample line', 'second line']);
});
