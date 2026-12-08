import { EventLogPlugin, makeKatakit, type KatakitEvent } from '@katakit/core';
import { WordRushInputPlugin } from './input';
import { WordRushPlugin } from './plugin';

/** Construct inert, typed in-memory history; live work requires an explicit begin/connect. */
export const makeWordRushRound = (existingEvents: KatakitEvent[] = []) =>
  makeKatakit({
    existingEvents,
    plugins: [WordRushInputPlugin.configure({}), WordRushPlugin.configure({})],
  });

export const createWordRushRound = (existingEvents: KatakitEvent[] = []) => {
  const running = makeWordRushRound(existingEvents).start();
  return {
    game: running.getMethods(WordRushPlugin),
    input: running.getMethods(WordRushInputPlugin),
    ...running.getObservables(WordRushPlugin),
    ...running.getObservables(WordRushInputPlugin),
    events$: running.getObservables(EventLogPlugin).events$,
    stop: running.stop,
  };
};
export type WordRushRound = ReturnType<typeof createWordRushRound>;
