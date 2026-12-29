import { Emitter } from 'mitt';
import {
  StartedTranscriberAdapter,
  TranscriberAdapter,
  TranscriberEvents,
} from '../adapters/adapter';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isAbortError } from '../adapters/AbortSignal';

export type TranscriberState =
  | { status: 'idle' }
  | {
      status: 'loading';
      progress: number;
    }
  | {
      status: 'active';
    }
  | {
      status: 'error';
    };

export const useTranscriber = <T extends TranscriberEvents>({
  adapter,
  input,
  sampleRate = input?.sampleRate,
}: {
  adapter: TranscriberAdapter<T>;
  input?: {
    getStream: (() => ReadableStream<Float32Array>) | undefined;
    sampleRate?: number | undefined;
  };
  sampleRate?: number;
}) => {
  const [emitter, setEmitter] = useState<Emitter<T> | null>(null);
  const startedAdapter = useRef<StartedTranscriberAdapter | null>(null);
  const reading = useRef<Promise<void> | undefined>(undefined);
  const drain = useCallback(async () => {
    await reading.current;
  }, []);

  const [state, setState] = useState<TranscriberState>({ status: 'idle' });

  const startAdapter = async (abortSignal: AbortSignal) => {
    const createdAdapter = adapter.create();

    setEmitter(createdAdapter.emitter);

    const onLoading = (data: T['loading']) => {
      const progress = data.loaded / data.total;
      setState({ status: 'loading', progress });
    };

    createdAdapter.emitter.on('loading', onLoading);

    abortSignal.addEventListener('abort', () => {
      createdAdapter.emitter.off('loading', onLoading);
    });

    try {
      const started = await createdAdapter.start(abortSignal);

      abortSignal.throwIfAborted();

      startedAdapter.current = started;
      setState({ status: 'active' });
    } catch (error) {
      createdAdapter.emitter.off('loading', onLoading);

      // An obsolete SDK import or download can fail after a replacement is already ready.
      if (abortSignal.aborted || isAbortError(error)) {
        return;
      }
      setState({ status: 'error' });
    }
  };

  useEffect(() => {
    const abortController = new AbortController();

    setState({ status: 'idle' });
    startAdapter(abortController.signal);

    return () => {
      abortController.abort();
      setEmitter(null);
      startedAdapter.current = null;
    };
  }, [adapter.key]);

  const getStream = input?.getStream;
  useEffect(() => {
    const started = startedAdapter.current;
    if (!getStream || state.status !== 'active' || !started) return;

    const reader = getStream().getReader();
    let cancelled = false;
    reading.current = (async () => {
      try {
        if (sampleRate === undefined) throw new Error('sampleRate is required');
        while (true) {
          const { done, value } = await reader.read();
          if (done || cancelled || startedAdapter.current !== started) break;
          await started.addAudioChunk(value, sampleRate);
        }
      } catch {
        if (!cancelled && startedAdapter.current === started) setState({ status: 'error' });
      }
    })();

    return () => {
      cancelled = true;
      void reader.cancel();
    };
  }, [getStream, sampleRate, state, adapter.key]);

  return {
    emitter,
    state,
    /** After stopping capture, wait for EOF and all submitted PCM before detaching the input. */
    drain,
  };
};
