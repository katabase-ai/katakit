import { expect, it } from 'vitest';
import { moonshine } from './moonshine/moonshine';
import { vosk } from './vosk/vosk';

it.each([
  (turnSilenceMs?: number) => moonshine({ arch: 'tiny', turnSilenceMs }),
  (turnSilenceMs?: number) => vosk({ turnSilenceMs }),
])('validates turn silence and includes the effective delay in the session key', adapter => {
  expect(adapter().key).toBe(adapter(1400).key);
  expect(adapter().key).not.toBe(adapter(0).key);
  for (const invalid of [-1, NaN, Infinity]) {
    expect(() => adapter(invalid)).toThrow('turnSilenceMs');
  }
});
