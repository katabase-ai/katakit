import { Emitter } from 'mitt';
import { TranscriberAdapter, TranscriberEvents } from '../adapters/adapter';
import { useEffect, useMemo, useRef, useState } from 'react';
import { captureTraceEnabled, traceCapture } from '../captureTrace';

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
      traceCapture('transcriber.stream.missing-sample-rate');
      throw new Error('sampleRate is required');
    }

    traceCapture('transcriber.stream.attached', { sampleRate });
    const traceAudio = captureTraceEnabled();
    let chunks = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        traceCapture('transcriber.stream.ended', { chunks });
        break;
      }
      if (value) {
        chunks++;
        if (traceAudio && (chunks === 1 || chunks % 200 === 0))
          traceCapture('transcriber.stream.chunk', { chunks, samples: value.length });
        adapterMemo.addAudioChunk(value, sampleRate);
      }
    }
  };

  const startAdapter = async () => {
    traceCapture('transcriber.adapter.start');
    (adapterMemo.emitter as Emitter<TranscriberEvents>).on('loading', data => {
      const progress = data.loaded / data.total;
      // TODO: this isn't entirely correct, but it's hard to fix
      // without an RPC bus
      if (progress === 1) {
        setState({ status: 'active' });
      } else {
        setState({ status: 'loading', progress });
      }
    });

    await adapterMemo.start();
    traceCapture('transcriber.adapter.started');
  };

  // prevent react strict mode
  // TODO: cleaner way to handle strict mode
  const adapterStarted = useRef(false);

  useEffect(() => {
    if (adapterStarted.current) {
      traceCapture('transcriber.adapter.start.skipped');
      return;
    }
    adapterStarted.current = true;

    startAdapter();

    return () => {
      traceCapture('transcriber.adapter.cleanup');
      adapterMemo.stop();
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
    traceCapture('transcriber.stream.effect', { status: state.status, hasInput: !!input });
    streamAttached.current = true;

    const reader = input.getReader();
    attachStream(reader);

    return () => {
      traceCapture('transcriber.stream.cleanup');
      reader.cancel();
      streamAttached.current = false;
    };
  }, [input, state]);

  return {
    emitter: adapterMemo.emitter,
    state,
  };
};
