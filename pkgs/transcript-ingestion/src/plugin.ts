import { EventLogPlugin, makeKatakitPlugin, property, type KatakitEvent } from '@katakit/core';
import { filter, map, scan, shareReplay, startWith } from 'rxjs';
import type {
  AudioSource,
  TranscriptIngestionEvent,
  TranscriptIngestionInput,
  Turn,
  Utterance,
  Word,
} from './events';
import { checkTransition, prepareInput, type TranscriptWarning } from './admission';
import { emptyTranscript, projectTranscript, turnText, utteranceText } from './projection';

const eventTypes = new Set([
  'audioSourceAdded',
  'wordAdded',
  'wordUpdated',
  'wordFinalized',
  'utteranceAdded',
  'utteranceUpdated',
  'utteranceFinalized',
  'turnAdded',
  'turnUpdated',
  'turnFinalized',
]);

/**
 * Record source metadata and word/utterance/turn lifecycle evidence. All views derive from
 * core's log. No capture, inference, timer, or turn policy is started by this plugin.
 */
export const makeTranscriptIngestionPlugin = ({
  onWarning = warning =>
    console.warn(`[TranscriptIngestion] ${warning.code}: ${warning.unit} ${warning.id}`),
}: {
  /** Called after accepting a changed finalized snapshot. Replay never calls this hook. */
  onWarning?: (warning: TranscriptWarning) => void;
} = {}) =>
  makeKatakitPlugin({
    type: 'TranscriptIngestion',
    configure: (_options: {}) => ({}),
    observables: ({ getObservables }) => {
      const events$ = getObservables(EventLogPlugin).events$.pipe(
        filter((event: KatakitEvent): event is TranscriptIngestionEvent =>
          eventTypes.has(event.type)
        )
      );
      // One scan must feed every reader: live policies may synchronously append child/parent
      // events, so independent scans subscribed after a policy could observe them out of order.
      const state$ = property(
        events$.pipe(
          scan(projectTranscript, emptyTranscript()),
          startWith(emptyTranscript()),
          shareReplay({ bufferSize: 1, refCount: true })
        )
      );
      const audioSources$ = property(state$.pipe(map(state => [...state.audioSources.values()])));
      const words$ = property(
        state$.pipe(
          map(state => [...state.words.values()].map(({ value, status }) => ({ ...value, status })))
        )
      );
      const utterances$ = property(
        state$.pipe(
          map(state =>
            [...state.utterances.values()].map(({ value, status }) => ({
              ...value,
              status,
              text: utteranceText(state, value),
            }))
          )
        )
      );
      const turns$ = property(
        state$.pipe(
          map(state =>
            [...state.turns.values()].map(({ value, status }) => ({
              ...value,
              status,
              text: turnText(state, value),
            }))
          )
        )
      );
      return { events$, state$, audioSources$, words$, utterances$, turns$ };
    },
    methods: ({ observables: { state$ }, getMethods }) => {
      const { emitEvent } = getMethods(EventLogPlugin);
      /** Accept one full snapshot. Returns false for an identical retransmission. */
      const ingest = (input: TranscriptIngestionInput) => {
        const state = state$.get();
        const event = prepareInput(input, state);
        const { changed, warning } = checkTransition(event, state);
        if (!changed) return false;
        emitEvent(event);
        if (warning) onWarning(warning);
        return true;
      };
      return {
        ingest,
        addAudioSource: (audioSource: AudioSource) =>
          ingest({ type: 'audioSourceAdded', audioSource }),
        addWord: (word: Word) => ingest({ type: 'wordAdded', word }),
        updateWord: (word: Word) => ingest({ type: 'wordUpdated', word }),
        finalizeWord: (word: Word) => ingest({ type: 'wordFinalized', word }),
        addUtterance: (utterance: Utterance) => ingest({ type: 'utteranceAdded', utterance }),
        updateUtterance: (utterance: Utterance) => ingest({ type: 'utteranceUpdated', utterance }),
        finalizeUtterance: (utterance: Utterance) =>
          ingest({ type: 'utteranceFinalized', utterance }),
        addTurn: (turn: Turn) => ingest({ type: 'turnAdded', turn }),
        updateTurn: (turn: Turn) => ingest({ type: 'turnUpdated', turn }),
        finalizeTurn: (turn: Turn) => ingest({ type: 'turnFinalized', turn }),
      };
    },
  });
