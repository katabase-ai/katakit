import { makeKatakit } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import { ColorClashPlugin } from './plugin';
import { useKatakitInit } from '@katakit/react';
import { use, useEffect, useMemo, useState } from 'react';
import {
  MicrophoneTranscriberContext,
  useMicrophoneTranscriberCallbacks,
} from '@katakit/transcription/react';

/** One visit owns game history and transient instruction, recognition and display state. */
export const useColorClashKatakit = () => {
  const [TranscriptIngestionPlugin] = useState(() => makeTranscriptIngestionPlugin());
  const katakit = useKatakitInit(() => {
    return makeKatakit({
      plugins: [
        TranscriptIngestionPlugin.configure({}),
        ColorClashPlugin.configure({ TranscriptIngestionPlugin }),
      ],
    });
  });

  const microphone = use(MicrophoneTranscriberContext);
  if (!microphone) throw new Error('MicrophoneTranscriberContext not found');

  useMicrophoneTranscriberCallbacks(microphone, {
    onUtterance: utterance =>
      katakit?.getMethods(TranscriptIngestionPlugin).ingestUtterance({
        id: utterance.id,
        text: utterance.text,
        speaker: 'microphone',
        startMs: utterance.startMs ?? 0,
        endMs: utterance.endMs ?? utterance.startMs ?? 0,
      }),
    onProvisionalUtterance: provisionalUtterance =>
      katakit
        ?.getMethods(TranscriptIngestionPlugin)
        .updateProvisionalUtterance({ text: provisionalUtterance, speaker: 'microphone' }),
  });

  const [remainingTime, setRemainingTime] = useState<number | null>(null);

  useEffect(() => {
    if (katakit) {
      const interval = setInterval(() => {
        const game = katakit.getObservables(ColorClashPlugin).game$.get();
        if (game?.phase === 'playing') {
          setRemainingTime(Math.max(0, game.deadline - Date.now()));
        } else {
          setRemainingTime(null);
        }
      }, 100);
      return () => clearInterval(interval);
    }
  }, [katakit]);

  return useMemo(
    () =>
      katakit
        ? {
            katakit,
            utterances$: katakit.getObservables(TranscriptIngestionPlugin).utterances$,
            provisionalUtterance$:
              katakit.getObservables(TranscriptIngestionPlugin).provisionalUtterance$,
            game$: katakit.getObservables(ColorClashPlugin).game$,
            remainingTime,
          }
        : null,
    [katakit, remainingTime]
  );
};
