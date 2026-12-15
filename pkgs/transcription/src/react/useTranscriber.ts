import { TranscriberAdapter, TranscriberEvents } from '../adapters/adapter';
import { useEffect, useMemo, useRef, useState } from 'react';

export type TranscriberState =
  | { status: 'idle' }
  | {
      status: 'loading';
      progress: number;
    }
  | {
      status: 'active';
    };

export const useTranscriber = <T extends TranscriberEvents>({
  adapter,
  input,
  sampleRate,
}: {
  adapter: TranscriberAdapter<T>;
  input?: ReadableStream;
  sampleRate?: number;
}) => {
  const adapterMemo = useMemo(() => adapter, [adapter.key]);

  const [state, setState] = useState<TranscriberState>({ status: 'idle' });

  const attachStream = async (reader: ReadableStreamDefaultReader<any>) => {
    if (sampleRate === undefined) {
      throw new Error('sampleRate is required');
    }

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        adapterMemo.addAudioChunk(value, sampleRate);
      }
    }
  };

  const startAdapter = async () => {
    adapterMemo.emitter.on('loading', data => {
      const progress = data.loaded / data.total;
      setState({ status: 'loading', progress });
    });

    await adapterMemo.start();

    setState({ status: 'active' });
  };

  // prevent react strict mode
  // TODO: cleaner way to handle strict mode
  const adapterStarted = useRef(false);

  useEffect(() => {
    if (adapterStarted.current) return;
    adapterStarted.current = true;

    startAdapter();

    return () => {
      (async () => {
        await adapterMemo.stop();
      })();
      // reset this for the case of changing the adapter
      adapterStarted.current = false;
    };
  }, [adapter.key]);

  // prevent react strict mode
  // TODO: cleaner way to handle strict mode
  const streamAttached = useRef(false);

  // there's probably a cleaner way
  useEffect(() => {
    if (!input || state.status !== 'active' || streamAttached.current) return;
    streamAttached.current = true;

    const reader = input.getReader();
    attachStream(reader);

    return () => {
      reader.cancel();
      streamAttached.current = false;
    };
  }, [input, state]);

  return {
    emitter: adapterMemo.emitter,
    state,
  };
};
