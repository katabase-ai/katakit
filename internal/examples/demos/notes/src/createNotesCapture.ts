import {
  createMicrophoneTranscriber,
  type MicrophoneOptions,
} from '@katakit/transcription/browser';
import type { TranscriptionState } from '@katakit/transcription';
import { createNotesDemo } from './createNotesDemo';

/** One standalone mount owns capture callbacks until disposal has drained its final input. */
export const createNotesCapture = (callbacks: Pick<MicrophoneOptions, 'onState' | 'onLevel'>) => {
  const runtime = createNotesDemo();
  let phase: TranscriptionState['phase'] = 'idle';
  let closing: Promise<void> | undefined;
  const microphone = createMicrophoneTranscriber({
    ...callbacks,
    onState: next => {
      phase = next.phase;
      callbacks.onState?.(next);
    },
    onFinal: runtime.ingestSegment,
    onProvisional: runtime.updateProvisional,
    onStop: runtime.flush,
  });
  const finishCapture = async () => {
    try {
      // stop delivers the final recognition result; dispose suppresses further callbacks.
      if (phase === 'running' || phase === 'stopping') await microphone.stop();
    } finally {
      // For loading/permission-pending starts, dispose cancels immediately.
      await microphone.dispose();
    }
  };
  const closeVisit = async () => {
    try {
      await finishCapture();
    } finally {
      runtime.close();
    }
  };
  return {
    runtime,
    toggle: async () => {
      if (closing) return;
      try {
        await (phase === 'running' ? microphone.stop() : microphone.start());
      } catch {
        // Capture reports start/stop failures through onState.
      }
    },
    close: () => {
      if (closing) return closing;
      runtime.notes.pause();
      closing = closeVisit();
      return closing;
    },
  };
};
