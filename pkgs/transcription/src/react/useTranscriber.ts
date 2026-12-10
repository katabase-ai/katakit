import { Emitter } from 'mitt';
import { TranscriptionAdapter, TranscriptionEvents } from '../adapters/adapter';
import { useEffect, useRef, useState } from 'react';

export type TranscriberState =
  | { status: 'idle' }
  | {
      status: 'loading';
      progress: number;
    }
  | {
      status: 'active';
    };

export const useTranscriber = <T extends TranscriptionEvents>({
  adapter,
  input,
  sampleRate,
}: {
  adapter: TranscriptionAdapter<T>;
  input: ReadableStream;
  sampleRate: number;
}) => {
  const [state, setState] = useState<TranscriberState>({ status: 'idle' });

  const attachStream = async (reader: ReadableStreamDefaultReader<any>) => {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        adapter.addAudioChunk(value, sampleRate);
      }
    }
  };

  const startAdapter = async (reader: ReadableStreamDefaultReader<any>) => {
    (adapter.emitter as Emitter<TranscriptionEvents>).on('loading', data => {
      setState({ status: 'loading', progress: data.loaded / data.total });
    });

    await adapter.start();

    attachStream(reader);

    setState({ status: 'active' });
  };

  // prevent react strict mode
  // TODO: cleaner way to handle strict mode
  const mounted = useRef(false);

  useEffect(() => {
    if (mounted.current) return;
    mounted.current = true;

    const reader = input.getReader();

    startAdapter(reader);

    return () => {
      reader.cancel();
      adapter.stop();
      // reset this for the case of changing the adapter
      mounted.current = false;
    };
  }, [adapter.key]);

  return {
    emitter: adapter.emitter,
    state,
  };
};
