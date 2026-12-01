import { makeKatakit } from '@katakit/core';
import {
  attachTranscriptAssembly,
  makeTranscriptIngestionPlugin,
} from '@katakit/transcript-ingestion';
import type { TranscriptCallbacks } from '@katakit/transcription';
import { BingoPlugin } from './plugin';
import { useEffect, useState } from 'react';
import { bind } from '@react-rxjs/core';
import { map } from 'rxjs';

/** One mounted round owns its runtime, live assembly policy, and observable bindings. */
export const useBingoKatakit = (squares: string[]) => {
  const [runtime, setRuntime] = useState<ReturnType<typeof createRound> | null>(null);
  useEffect(() => {
    const round = createRound(squares);
    setRuntime(round);
    return round.close;
  }, [squares]);
  return runtime;
};

const createRound = (squares: string[]) => {
  const Transcript = makeTranscriptIngestionPlugin();
  const katakit = makeKatakit({
    plugins: [
      Transcript.configure({}),
      BingoPlugin.configure({ TranscriptIngestionPlugin: Transcript }),
    ],
  }).start();
  katakit.getMethods(BingoPlugin).startGame(squares);
  const input = katakit.getMethods(Transcript);
  const views = katakit.getObservables(Transcript);
  const policy = attachTranscriptAssembly(
    { ...views, ingest: input.ingest },
    { wordGapMs: 500, turnDeliveryGapMs: 1400 }
  );
  const game = katakit.getObservables(BingoPlugin);
  let closed = false;
  const accept =
    <T>(callback: (value: T) => unknown) =>
    (value: T) => {
      if (!closed) callback(value);
    };
  const display = (turn: ReturnType<typeof views.turns$.get>[number]) => ({
    ...turn,
    startMs: turn.audio?.startMs,
  });
  return {
    katakit,
    callbacks: {
      onAudioSource: accept(input.addAudioSource),
      onWordAdded: accept(input.addWord),
      onWordUpdated: accept(word =>
        views.state$.get().words.has(word.id) ? input.updateWord(word) : input.addWord(word)
      ),
      onWordFinalized: accept(input.finalizeWord),
      onUtteranceAdded: accept(input.addUtterance),
      onUtteranceUpdated: accept(unit =>
        views.state$.get().utterances.has(unit.id)
          ? input.updateUtterance(unit)
          : input.addUtterance(unit)
      ),
      onUtteranceFinalized: accept(input.finalizeUtterance),
      onTurnAdded: accept(input.addTurn),
      onTurnUpdated: accept(input.updateTurn),
      onTurnFinalized: accept(input.finalizeTurn),
    } satisfies TranscriptCallbacks,
    flush: policy.flush,
    close: () => {
      if (closed) return;
      policy.flush();
      closed = true;
      policy.close();
    },
    useSquares: bind(game.squares$, game.squares$.get())[0],
    useWinningLanes: bind(game.winningLanes$, game.winningLanes$.get())[0],
    useMarked: bind(game.marked$, game.marked$.get())[0],
    useCollectedConversationTurns: bind(
      views.turns$.pipe(map(turns => turns.filter(turn => turn.status === 'final').map(display))),
      []
    )[0],
    usePendingConversationTurn: bind(
      views.turns$.pipe(
        map(turns => {
          const turn = turns.find(turn => turn.status === 'provisional');
          return turn ? display(turn) : undefined;
        })
      ),
      undefined
    )[0],
    useProvisionalUtterance: bind(
      views.utterances$.pipe(
        map(units => ({
          text: units
            .filter(unit => unit.status === 'provisional')
            .map(unit => unit.text)
            .join(' '),
        }))
      ),
      { text: '' }
    )[0],
  };
};
