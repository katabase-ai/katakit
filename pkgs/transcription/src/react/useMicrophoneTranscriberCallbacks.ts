import { useEffect } from 'react';
import type { AudioSource } from '@katakit/transcript-ingestion/types';
import type { TranscriptCallbacks } from '../lifecycle/types';
import { deliverEvidence, type TranscriptEvidence } from '../lifecycle/evidence';
import type { useMicrophoneTranscriber } from './useMicrophoneTranscriber';
import { useStableFn } from './useStableFn';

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
