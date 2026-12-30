import { useEffect, useState } from 'react';
import { processAudio, type AudioSource, type AudioProcessor } from '../audio';

type Result = {
  status: 'idle' | 'loading' | 'active' | 'ended' | 'error';
  error?: unknown;
  getStream: AudioSource['getStream'] | undefined;
  sampleRate: number | undefined;
};

/** Own one pipeline while the input is enabled. Equivalent processor keys preserve session state. */
export const useProcessedAudio = (
  input: Partial<AudioSource>,
  processors: readonly AudioProcessor[]
): Result => {
  const { getStream, sampleRate } = input;
  const key = JSON.stringify(processors.map(p => p.key));
  const [current, setCurrent] = useState<{
    key: string;
    source: AudioSource['getStream'];
    rate: number;
    result: Result;
  }>();
  useEffect(() => {
    if (!getStream || sampleRate === undefined) {
      setCurrent(undefined);
      return;
    }
    const controller = new AbortController();
    const update = (result: Pick<Result, 'status'> & Partial<Result>) => {
      if (!controller.signal.aborted)
        setCurrent({
          key,
          source: getStream,
          rate: sampleRate,
          result: { getStream: undefined, sampleRate: undefined, ...result },
        });
    };
    const run = async () => {
      update({ status: 'loading' });
      try {
        const audio = await processAudio(
          { sampleRate, getStream: getStream.bind(input) },
          processors,
          {
            signal: controller.signal,
          }
        );
        update({ status: 'active', sampleRate, getStream: audio.getStream });
        await audio.done;
        // Preserve the subscription identity until consumers drain the final frames.
        update({ status: 'ended', sampleRate, getStream: audio.getStream });
      } catch (error) {
        update({ status: 'error', error });
      }
    };
    void run();
    return () => controller.abort();
  }, [getStream, sampleRate, key]);

  if (!getStream || sampleRate === undefined)
    return { status: 'idle', getStream: undefined, sampleRate: undefined };
  if (current?.source !== getStream || current.rate !== sampleRate || current.key !== key)
    return { status: 'loading', getStream: undefined, sampleRate: undefined };
  return current.result;
};
