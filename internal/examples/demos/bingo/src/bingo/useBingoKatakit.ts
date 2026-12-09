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
            ingestTranscriptionSegment: (segment: TranscriptionSegment) => {
              katakit.getMethods(TranscriptIngestionPlugin).ingestTranscriptionSegment({
                id: segment.id,
                text: segment.text,
                speaker: 'microphone',
                startMs: segment.startMs ?? 0,
                endMs: segment.endMs ?? segment.startMs ?? 0,
              });
            },
            ingestSegment: (segment: TranscriptionSegment) => {
              katakit.getMethods(TranscriptIngestionPlugin).ingestTranscriptionSegment({
                id: segment.id,
                text: segment.text,
                speaker: 'microphone',
                startMs: segment.startMs ?? 0,
                endMs: segment.endMs ?? segment.startMs ?? 0,
              });
            },
            updateProvisionalTranscriptionSegment: (text: string) =>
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
