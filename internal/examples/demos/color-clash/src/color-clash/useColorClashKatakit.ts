import { makeKatakit } from '@katakit/core';
import { useKatakitInit } from '@katakit/react';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import { ColorClashPlugin } from './plugin';

const TranscriptIngestionPlugin = makeTranscriptIngestionPlugin();

/** Mount one game runtime per round. Each runtime owns its history and deadline. */
export const useColorClashKatakit = () => {
  const kit = useKatakitInit(() =>
    makeKatakit({
      plugins: [
        TranscriptIngestionPlugin.configure({}),
        ColorClashPlugin.configure({ TranscriptIngestionPlugin }),
      ],
    })
  );
  if (!kit) return null;
  return {
    game$: kit.getObservables(ColorClashPlugin).game$,
    transcript: kit.getObservables(TranscriptIngestionPlugin),
    ingestion: kit.getMethods(TranscriptIngestionPlugin),
  };
};
