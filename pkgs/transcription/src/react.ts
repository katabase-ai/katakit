import { createContext, useCallback, useEffect, useRef, useState } from 'react';
import type { TranscriptionModelId } from './catalog';
import { createMicrophoneTranscriber, type MicrophoneOptions } from './microphone';
import type { TranscriptionSegment, TranscriptionState } from './types';
import mitt, { type Emitter } from 'mitt';
import { useStableFn } from './utils/useStableFn';

/** What one microphone session writes to, such as a transcript-ingestion runtime. */
export type MicrophoneSink = {
  ingestSegment: MicrophoneOptions['onFinal'];
  updateProvisional?: MicrophoneOptions['onProvisional'];
  /** Called once capture has drained and every final segment has been delivered. */
  flush?: () => void;
  close: () => void;
};

type MicrophoneEvents = {
  level: number;
  transcriptionSegment: TranscriptionSegment;
  provisionalTranscriptionSegment: string | TranscriptionSegment;
  flush: void;
  close: void;
};

/**
 * Own one microphone transcriber for a mounted component. A model change or unmount
 * releases the transcriber. Subscribe with `useMicrophoneTranscriberCallbacks`;
 * the owner of the receiving Katakit runtime controls its lifetime separately.
 */
export const useMicrophoneTranscriber = ({
  model,
}: {
  model?: TranscriptionModelId;
} = {}) => {
  const [state, setState] = useState<TranscriptionState>({ phase: 'idle' });
  const session = useRef<{
    transcriber: ReturnType<typeof createMicrophoneTranscriber>;
    phase: TranscriptionState['phase'];
  }>(undefined);

  const emitterRef = useRef<Emitter<MicrophoneEvents>>(mitt());

  useEffect(() => {
    let mounted = true;

    const current: NonNullable<typeof session.current> = {
      phase: 'idle',
      transcriber: createMicrophoneTranscriber({
        model,
        onState: next => {
          current.phase = next.phase;
          if (mounted) setState(next);
        },
        onLevel: next => {
          if (mounted) {
            emitterRef.current.emit('level', next);
          }
        },
        onFinal: segment => {
          emitterRef.current.emit('transcriptionSegment', segment);
        },
        onProvisional: (text, segment) => {
          emitterRef.current.emit(
            'provisionalTranscriptionSegment',
            segment ? { ...segment, text } : text
          );
        },
        onStop: () => {
          emitterRef.current.emit('flush');
        },
      }),
    };
    session.current = current;
    setState({ phase: 'idle' });
    return () => {
      mounted = false;
      session.current = undefined;
      void (async () => {
        try {
          try {
            if (current.phase === 'running') await current.transcriber.stop();
          } finally {
            await current.transcriber.dispose();
          }
        } catch (error) {
          reportError(error);
        } finally {
          emitterRef.current.emit('close');
        }
      })();
    };
  }, [model]);

  /** Start or stop listening. Call from a user action; failures arrive in `state.error`. */
  const toggle = useCallback(async () => {
    const current = session.current;
    if (!current) return;
    try {
      await (current.phase === 'running'
        ? current.transcriber.stop()
        : current.transcriber.start());
    } catch {
      // The transcriber already reported this failure through onState.
    }
  }, []);

  return {
    state,
    listening: state.phase === 'running',
    /** True while loading, starting, or stopping; disable the toggle meanwhile. */
    busy: ['loading', 'starting', 'stopping'].includes(state.phase),
    toggle,
    emitter: emitterRef.current,
  };
};

export const MicrophoneTranscriberContext = createContext<ReturnType<
  typeof useMicrophoneTranscriber
> | null>(null);

export const useMicrophoneTranscriberCallbacks = (
  microphoneTranscriber: ReturnType<typeof useMicrophoneTranscriber>,
  {
    onLevelChange,
    onTranscriptionSegment,
    onProvisionalTranscriptionSegment,
    onFlush,
    onClose,
  }: {
    onLevelChange?: (level: number) => void;
    onTranscriptionSegment?: (segment: TranscriptionSegment) => void;
    onProvisionalTranscriptionSegment?: MicrophoneOptions['onProvisional'];
    onFlush?: () => void;
    onClose?: () => void;
  }
) => {
  const stableOnLevelChange = useStableFn(onLevelChange ?? (() => {}));
  const stableOnTranscriptionSegment = useStableFn(onTranscriptionSegment ?? (() => {}));
  const stableOnProvisionalTranscriptionSegment = useStableFn(
    onProvisionalTranscriptionSegment ?? (() => {})
  );
  const stableOnFlush = useStableFn(onFlush ?? (() => {}));
  const stableOnClose = useStableFn(onClose ?? (() => {}));

  useEffect(() => {
    const provisional = (value: MicrophoneEvents['provisionalTranscriptionSegment']) => {
      if (typeof value === 'string') stableOnProvisionalTranscriptionSegment(value);
      else stableOnProvisionalTranscriptionSegment(value.text, value);
    };
    microphoneTranscriber.emitter.on('level', stableOnLevelChange);
    microphoneTranscriber.emitter.on('transcriptionSegment', stableOnTranscriptionSegment);
    microphoneTranscriber.emitter.on('provisionalTranscriptionSegment', provisional);
    microphoneTranscriber.emitter.on('flush', stableOnFlush);
    microphoneTranscriber.emitter.on('close', stableOnClose);
    return () => {
      microphoneTranscriber.emitter.off('level', stableOnLevelChange);
      microphoneTranscriber.emitter.off('transcriptionSegment', stableOnTranscriptionSegment);
      microphoneTranscriber.emitter.off('provisionalTranscriptionSegment', provisional);
      microphoneTranscriber.emitter.off('flush', stableOnFlush);
      microphoneTranscriber.emitter.off('close', stableOnClose);
    };
  }, [microphoneTranscriber]);
};

export const useMicrophoneLevel = (
  microphoneTranscriber: ReturnType<typeof useMicrophoneTranscriber>
) => {
  const [level, setLevel] = useState<number>(0);

  useMicrophoneTranscriberCallbacks(microphoneTranscriber, {
    onLevelChange: setLevel,
  });

  return level;
};
