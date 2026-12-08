import {
  EventLogPlugin,
  makeKatakitPlugin,
  property,
  START,
  type KatakitEvent,
} from '@katakit/core';
import { BehaviorSubject, filter, map, scan, startWith } from 'rxjs';

/** Accepted text, independent of a microphone or recognition provider. */
export type Utterance = {
  id: string;
  text: string;
  speaker: string;
  startMs?: number;
  endMs?: number;
};
export type UtteranceAcceptedEvent = KatakitEvent<Utterance & { type: 'utteranceAccepted' }>;

/** Round-local input. The game opens admission; sealing keeps the recorded transcript readable. */
export const WordRushInputPlugin = makeKatakitPlugin({
  type: 'WordRushInput',
  configure: (_options: {}) => ({ provisional: new BehaviorSubject('') }),
  observables: ({ getObservables, options }) => {
    const utterances$ = getObservables(EventLogPlugin).events$.pipe(
      filter((event): event is UtteranceAcceptedEvent => event.type === 'utteranceAccepted'),
      map(({ meta: _meta, type: _type, ...utterance }) => utterance)
    );
    return {
      utterances$,
      transcript$: property(
        utterances$.pipe(
          scan((all, utterance) => [...all, utterance], [] as readonly Utterance[]),
          startWith([] as readonly Utterance[])
        )
      ),
      provisional$: property(options.provisional.asObservable()),
    };
  },
  methods: ({ getMethods, observables, options }) => {
    let accepting = false;
    let closed = false;
    const seen = new Set(observables.transcript$.get().map(utterance => utterance.id));
    return {
      open: () => {
        if (!closed) accepting = true;
      },
      seal: () => {
        accepting = false;
        options.provisional.next('');
      },
      ingest: (utterance: Utterance) => {
        if (!accepting || closed || !utterance.text.trim() || seen.has(utterance.id)) return;
        seen.add(utterance.id);
        options.provisional.next('');
        getMethods(EventLogPlugin).emitEvent({
          type: 'utteranceAccepted',
          ...utterance,
        } satisfies Omit<UtteranceAcceptedEvent, 'meta'>);
      },
      updateProvisional: (text: string) => {
        if (accepting && !closed) options.provisional.next(text);
      },
      [START]: () => () => {
        closed = true;
        accepting = false;
        options.provisional.complete();
      },
    };
  },
});
