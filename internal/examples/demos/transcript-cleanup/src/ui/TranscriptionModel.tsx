import type { TranscriberState } from '@katakit/transcription/react';

/** This single-model demo needs readiness feedback, not another adapter. */
export const ModelStatus = ({ state }: { state: TranscriberState }) => {
  if (state.status === 'active') return null;
  if (state.status === 'error')
    return <span role="alert">Could not load the speech model. Try reloading the page.</span>;
  return (
    <span role="status">
      {state.status === 'loading'
        ? `Loading speech model · ${Math.round(state.progress * 100)}%`
        : 'Preparing speech recognition…'}
    </span>
  );
};
