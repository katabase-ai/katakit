import type { ReactNode } from 'react';
import { AudioCaptureControls as CaptureWidget } from '@katakit/react';

export { MicrophoneIndicator } from '@katakit/react';

/** Presentation only: the standalone host remains responsible for capture and cleanup. */
export const AudioCaptureControls = ({
  state,
  level,
  children,
  onEnable,
  onDisable,
}: {
  state: 'inactive' | 'loading' | 'active';
  active: boolean;
  level?: number;
  children?: ReactNode;
  onEnable: () => void;
  onDisable: () => void;
}) => {
  const buttonText = {
    inactive: 'Start',
    loading: 'Preparing…',
    active: 'Pause',
  }[state];
  return (
    <>
      <CaptureWidget
        active={state === 'active'}
        level={level}
        onToggle={() => {
          if (state === 'inactive') {
            onEnable();
          } else {
            onDisable();
          }
        }}
        buttonText={buttonText}
      />
      {children}
    </>
  );
};
