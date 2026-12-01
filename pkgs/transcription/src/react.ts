import { createContext, useCallback, useEffect, useRef, useState } from 'react';
import type { TranscriptionModelId } from './catalog';
import { createMicrophoneTranscriber } from './microphone';
import type { TranscriptionState } from './types';
import type { TranscriptCallbacks } from './types';
import type { AudioSource } from '@katakit/transcript-ingestion/types';
import { deliverEvidence, evidenceCallbacks, type TranscriptEvidence } from './evidence';
import mitt, { type Emitter } from 'mitt';
import { useStableFn } from './utils/useStableFn';

/** What one microphone session writes to, such as a transcript-ingestion runtime. */
export type MicrophoneSink = {
  callbacks: TranscriptCallbacks;
  /** Called once capture has drained and every final segment has been delivered. */
  flush?: () => void;
  close: () => void;
};

type MicrophoneEvents = {
  audioSource: AudioSource;
  evidence: TranscriptEvidence;
  level: number;
  flush: void;
  close: void;
};

/**
 * Own microphone capture and optionally a sink returned by a stable createSink factory.
 * An owned sink receives evidence through stop/drain and closes after model release, even
 * after React subscriptions unmount. A new model or factory creates a new owner and sink.
 * Callback-hook subscriptions alone last only while their components are mounted.
 */
export const useMicrophoneTranscriber = <Sink extends MicrophoneSink = MicrophoneSink>({
  model,
  createSink,
}: {
  model?: TranscriptionModelId;
  createSink?: () => Sink;
} = {}) => {
  const [sink, setSink] = useState<Sink>();
  const [state, setState] = useState<TranscriptionState>({ phase: 'idle' });
  const session = useRef<{
    transcriber: ReturnType<typeof createMicrophoneTranscriber>;
    phase: TranscriptionState['phase'];
  }>(undefined);

  const emitterRef = useRef<Emitter<MicrophoneEvents>>(mitt());
  const audioSource = useRef<AudioSource | undefined>(undefined);

  useEffect(() => {
    let mounted = true;
    const ownedSink = createSink?.();
    setSink(ownedSink);
    audioSource.current = undefined;

    const current: NonNullable<typeof session.current> = {
      phase: 'idle',
      transcriber: createMicrophoneTranscriber({
        model,
        onAudioSource: source => {
          ownedSink?.callbacks.onAudioSource?.(source);
          if (session.current === current) {
            audioSource.current = source;
            emitterRef.current.emit('audioSource', source);
          }
        },
        ...evidenceCallbacks(event => {
          if (ownedSink) deliverEvidence(ownedSink.callbacks, event);
          if (!session.current || session.current === current)
            emitterRef.current.emit('evidence', event);
        }),
        onState: next => {
          current.phase = next.phase;
          if (mounted) setState(next);
        },
        onLevel: next => {
          if (mounted) {
            emitterRef.current.emit('level', next);
          }
        },
        onStop: () => {
          ownedSink?.flush?.();
          if (!session.current || session.current === current) emitterRef.current.emit('flush');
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
          ownedSink?.close();
          if (!session.current || session.current === current) emitterRef.current.emit('close');
        }
      })();
    };
  }, [model, createSink]);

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
    sink,
    state,
    listening: state.phase === 'running',
    /** True while loading, starting, or stopping; disable the toggle meanwhile. */
    busy: ['loading', 'starting', 'stopping'].includes(state.phase),
    toggle,
    emitter: emitterRef.current,
    /** Replay the active timeline to a sink attached during an ongoing recording. */
    getAudioSource: () => audioSource.current,
  };
};

export const MicrophoneTranscriberContext = createContext<ReturnType<
  typeof useMicrophoneTranscriber
> | null>(null);

export const useMicrophoneTranscriberCallbacks = (
  microphoneTranscriber: ReturnType<typeof useMicrophoneTranscriber>,
  {
    onLevelChange,
    onFlush,
    onClose,
    ...callbacks
  }: TranscriptCallbacks & {
    onLevelChange?: (level: number) => void;
    onFlush?: () => void;
    onClose?: () => void;
  }
) => {
  const stableOnLevelChange = useStableFn(onLevelChange ?? (() => {}));
  const stableOnFlush = useStableFn(onFlush ?? (() => {}));
  const stableOnClose = useStableFn(onClose ?? (() => {}));
  const stableOnSource = useStableFn((source: AudioSource) => callbacks.onAudioSource?.(source));
  const stableOnEvidence = useStableFn((event: TranscriptEvidence) =>
    deliverEvidence(callbacks, event)
  );

  useEffect(() => {
    microphoneTranscriber.emitter.on('audioSource', stableOnSource);
    microphoneTranscriber.emitter.on('evidence', stableOnEvidence);
    const source = microphoneTranscriber.getAudioSource();
    if (source) stableOnSource(source);
    microphoneTranscriber.emitter.on('level', stableOnLevelChange);
    microphoneTranscriber.emitter.on('flush', stableOnFlush);
    microphoneTranscriber.emitter.on('close', stableOnClose);
    return () => {
      microphoneTranscriber.emitter.off('audioSource', stableOnSource);
      microphoneTranscriber.emitter.off('evidence', stableOnEvidence);
      microphoneTranscriber.emitter.off('level', stableOnLevelChange);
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
