import { EventLogPlugin, makeEffect, makeKatakitPlugin, property, START } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import { asapScheduler, buffer, debounceTime, filter, map, merge, scan, startWith } from 'rxjs';
import {
  colorClashColors,
  type Color,
  type ColorClashEvent,
  type GameEndedEvent,
  type GameStartedEvent,
  type Target,
  type TargetMatchedEvent,
  type TargetMissedEvent,
} from './events';

export type GameContent =
  | {
      phase: 'playing';
      deadline: number;
      target: Target;
      previousTarget?: Target;
      score: number;
      currentWordMistakeCount: number;
    }
  | {
      phase: 'finished';
      score: number;
    };

const project = (state: GameContent | null, event: ColorClashEvent): GameContent => {
  if (event.type === 'gameStarted')
    return {
      phase: 'playing',
      deadline: event.deadline,
      target: event.target,
      score: 0,
      currentWordMistakeCount: 0,
    };
  if (!state) throw new Error('Missing opening Color Clash round.');
  if (state.phase === 'finished') throw new Error('Round already finished.');

  switch (event.type) {
    case 'targetMatched':
      return {
        ...state,
        score: state.score + 1,
        currentWordMistakeCount: 0,
        previousTarget: state.target,
        target: event.nextTarget,
      };
    case 'targetMissed':
      return { ...state, currentWordMistakeCount: state.currentWordMistakeCount + 1 };
    case 'gameEnded':
      return { phase: 'finished', score: state.score };
  }
};

const makeTarget = (sequence: number, previous?: Color): Target => {
  const choose = <T>(choices: readonly T[]) => choices[Math.floor(Math.random() * choices.length)]!;

  const ink = choose(colorClashColors.filter(color => color !== previous));
  return {
    ink,
    word: choose(colorClashColors.filter(color => color !== ink)),
    sequence,
    left: 37 + Math.random() * 26,
    top: 38 + Math.random() * 24,
  };
};

/** Game content is projected solely from logged facts; no recognition or timers run on replay. */
export const ColorClashPlugin = makeKatakitPlugin({
  type: 'ColorClash',
  configure: (options: {
    TranscriptIngestionPlugin: ReturnType<typeof makeTranscriptIngestionPlugin>;
  }) => options,
  observables: ({ getObservables }) => ({
    game$: property(
      getObservables(EventLogPlugin).events$.pipe(
        filter((event): event is ColorClashEvent =>
          ['gameStarted', 'targetMatched', 'targetMissed', 'gameEnded'].includes(event.type)
        ),
        scan(project, null as GameContent | null),
        startWith(null as GameContent | null)
      )
    ),
  }),
  methods: ({ getMethods, observables: { game$ } }) => {
    const { emitEvent } = getMethods(EventLogPlugin);

    const endRound = (reason: 'deadlineReached' | 'captureStopped') => {
      if (game$.get()?.phase === 'playing')
        emitEvent({ type: 'gameEnded', reason } satisfies Omit<GameEndedEvent, 'meta'>);
    };

    return {
      acceptAnswer: (spokenColor: Color) => {
        const game = game$.get();
        if (!game || game.phase !== 'playing') return;
        if (spokenColor === game.target.ink) {
          const nextTarget = makeTarget(game.target.sequence + 1, game.target.ink);

          emitEvent({
            type: 'targetMatched',
            targetSequence: game.target.sequence,
            spokenColor,
            nextTarget,
          } satisfies Omit<TargetMatchedEvent, 'meta'>);
        } else {
          emitEvent({
            type: 'targetMissed',
            targetSequence: game.target.sequence,
            spokenColor,
          } satisfies Omit<TargetMissedEvent, 'meta'>);
        }
      },
      endRound,
      [START]: () => {
        if (game$.get()?.phase === 'playing') throw new Error('Round already playing.');
        const target = makeTarget(0);
        const deadline = Date.now() + 20000;

        emitEvent({ type: 'gameStarted', target, deadline } satisfies Omit<
          GameStartedEvent,
          'meta'
        >);

        const timer = setTimeout(() => {
          endRound('deadlineReached');
        }, 20000);

        return () => {
          clearTimeout(timer);
        };
      },
    };
  },
  effects: ({ getObservables, observables, methods, options }) => {
    const speech = getObservables(options.TranscriptIngestionPlugin);
    // Vosk delivers the words of one final result synchronously. Match their positions
    // against the whole draft, keeping the original timed words in transcript ingestion.
    const finalLines = speech.transcriptionSegments$.pipe(
      buffer(speech.transcriptionSegments$.pipe(debounceTime(0, asapScheduler))),
      map(segments => ({ text: segments.map(segment => segment.text).join(' '), final: true }))
    );
    // A provisional line may grow or be revised several times before its final delivery.
    const answersInLine = new Set<string>();
    return [
      makeEffect({
        on: merge(
          finalLines,
          speech.provisionalTranscriptionSegments$.pipe(map(({ text }) => ({ text, final: false })))
        ),
        handler: ({ text, final }) => {
          if (observables.game$.get()?.phase !== 'playing') return;
          const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
          for (const [position, word] of words.entries()) {
            const color = colorClashColors.find(color => color === word);
            const answer = `${position}:${word}`;
            if (color && !answersInLine.has(answer)) {
              answersInLine.add(answer);
              methods.acceptAnswer(color);
            }
          }
          if (final) answersInLine.clear();
        },
        backpressure: 'queue',
      }),
    ];
  },
});
