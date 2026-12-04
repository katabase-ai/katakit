import { makeKatakit } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import type { TranscriptionSegment } from '@katakit/transcription';
import { BingoPlugin } from './plugin';
import { useKatakitInit } from '@katakit/react';
import { useEffect, useMemo, useState } from 'react';

const turnSilenceMs = 1400;

/**
 * TODO: this uses wrong patterns
 */
export const useBingoKatakit = (squares: string[]) => {
  const [TranscriptIngestionPlugin] = useState(() =>
    makeTranscriptIngestionPlugin({ turnSilenceMs })
  );
  const katakit = useKatakitInit(() => {
    return makeKatakit({
      plugins: [
        TranscriptIngestionPlugin.configure({}),
        BingoPlugin.configure({ TranscriptIngestionPlugin }),
      ],
    });
  });

  useEffect(() => {
    if (!katakit) return;
    katakit.getMethods(BingoPlugin).startGame(squares);
  }, [katakit]);

  return useMemo(
    () =>
      katakit
        ? ({
            katakit,
            ingestUtterance: (utterance: TranscriptionSegment) => {
              katakit.getMethods(TranscriptIngestionPlugin).ingestUtterance({
                id: utterance.id,
                text: utterance.text,
                speaker: 'microphone',
                startMs: utterance.startMs ?? 0,
                endMs: utterance.endMs ?? utterance.startMs ?? 0,
              });
            },
            ingestSegment: (utterance: TranscriptionSegment) => {
              katakit.getMethods(TranscriptIngestionPlugin).ingestUtterance({
                id: utterance.id,
                text: utterance.text,
                speaker: 'microphone',
                startMs: utterance.startMs ?? 0,
                endMs: utterance.endMs ?? utterance.startMs ?? 0,
              });
            },
            updateProvisionalUtterance: (text: string) =>
              katakit
                .getMethods(TranscriptIngestionPlugin)
                .updateProvisionalUtterance({ text, speaker: 'microphone' }),
            board: katakit.getObservables(BingoPlugin),
            transcript: katakit.getObservables(TranscriptIngestionPlugin),
          } as const)
        : null,
    [katakit]
  );
};
