import { Emitter } from 'mitt';
import {
  StartedTranscriberAdapter,
  TranscriberAdapter,
  TranscriberEvents,
} from '../adapters/adapter';
import { useEffect, useRef, useState } from 'react';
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

  const [state, setState] = useState<TranscriberState>({ status: 'idle' });

  const attachStream = async (reader: ReadableStreamDefaultReader<Float32Array>) => {
    if (!startedAdapter.current) {
      throw new Error('adapter has not been started');
    }
    if (sampleRate === undefined) {
      throw new Error('sampleRate is required');
    }

    while (true) {
      const { done, value } = await reader.read();
      if (done || !startedAdapter.current) break;
      if (value) {
        await startedAdapter.current.addAudioChunk(value, sampleRate);
      }
    }
  };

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
  const [failedInput, setFailedInput] = useState<typeof getStream>();
  useEffect(() => {
    setFailedInput(undefined);
    if (!getStream || state.status !== 'active' || !startedAdapter.current) return;

    const reader = getStream().getReader();
    let detached = false;
    const cancelReader = async () => {
      try {
        await reader.cancel();
      } catch {
        // A failed stream rejects cancellation with its original error.
      }
    };
    const consume = async () => {
      try {
        await attachStream(reader);
      } catch {
        if (!detached) {
          setFailedInput(() => getStream);
          await cancelReader();
        }
      }
    };
    void consume();

    return () => {
      detached = true;
      void cancelReader();
    };
  }, [getStream, sampleRate, state, adapter.key]);

  return {
    emitter,
    state: failedInput && failedInput === getStream ? { status: 'error' as const } : state,
  };
};
