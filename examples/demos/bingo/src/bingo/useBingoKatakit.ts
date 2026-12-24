import { makeKatakit } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import { BingoPlugin } from './plugin';
import { useKatakitInit } from '@katakit/react';
import { useEffect, useMemo, useState } from 'react';
import { TranscriptionSegment } from '@katakit/transcript-ingestion';

/**
 * TODO: this uses wrong patterns
 */
export const useBingoKatakit = (squares: string[]) => {
  const [TranscriptIngestionPlugin] = useState(makeTranscriptIngestionPlugin);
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
            completeTurn: katakit.getMethods(TranscriptIngestionPlugin).completeTurn,
            ingestTranscriptionSegment: (segment: Omit<TranscriptionSegment, 'speaker' | 'id'>) => {
              katakit.getMethods(TranscriptIngestionPlugin).ingestTranscriptionSegment({
                id: crypto.randomUUID(),
                text: segment.text,
                speaker: 'microphone',
                startMs: segment.startMs ?? 0,
                endMs: segment.endMs ?? segment.startMs ?? 0,
              });
            },
            updateProvisionalTranscriptionSegment: ({ text }: { text: string }) =>
              katakit
                .getMethods(TranscriptIngestionPlugin)
                .updateProvisionalTranscriptionSegment({ text, speaker: 'microphone' }),
            board: katakit.getObservables(BingoPlugin),
            transcript: katakit.getObservables(TranscriptIngestionPlugin),
          } as const)
        : null,
    [katakit]
  );
};
