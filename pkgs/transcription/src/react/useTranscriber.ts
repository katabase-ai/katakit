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
  sampleRate,
}: {
  adapter: TranscriberAdapter<T>;
  input?: { getStream: (() => ReadableStream<Float32Array>) | undefined };
  sampleRate?: number;
}) => {
  const [emitter, setEmitter] = useState<Emitter<T> | null>(null);
  const startedAdapter = useRef<StartedTranscriberAdapter | null>(null);
  const reading = useRef<Promise<{ error: unknown } | undefined> | undefined>(undefined);

  const [state, setState] = useState<TranscriberState>({ status: 'idle' });

  const finish = useCallback(async () => {
    const current = startedAdapter.current;
    const result = await reading.current;
    if (!current || current !== startedAdapter.current) return;
    if (result) throw result.error;
    await current.finish?.();
  }, []);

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
      reading.current = undefined;
    };
  }, [adapter.key]);

  const getStream = input?.getStream;
  useEffect(() => {
    if (!getStream || state.status !== 'active' || !startedAdapter.current) return;

    const current = startedAdapter.current;
    const reader = getStream().getReader();
    let detached = false;
    reading.current = (async () => {
      try {
        if (sampleRate === undefined) throw new Error('sampleRate is required');
        while (true) {
          const { done, value } = await reader.read();
          if (done || detached || current !== startedAdapter.current) break;
          await current.addAudioChunk(value, sampleRate);
        }
        return undefined;
      } catch (error) {
        if (!detached && current === startedAdapter.current) setState({ status: 'error' });
        return { error };
      }
    })();

    return () => {
      detached = true;
      void reader.cancel();
    };
  }, [getStream, sampleRate, state, adapter.key]);

  return {
    emitter,
    state,
    /** Close the PCM producer first, then await this before detaching input.
     * Present when the active adapter supports graceful finalization. */
    finish: startedAdapter.current?.finish ? finish : undefined,
  };
};
