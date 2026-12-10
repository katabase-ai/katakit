import type { ReactNode } from 'react';
import { AudioCaptureControls as CaptureWidget } from '@katakit/react';

export { MicrophoneIndicator } from '@katakit/react';

/** Presentation only: the standalone host remains responsible for capture and cleanup. */
export const AudioCaptureControls = ({
  active,
  level,
  startLabel = 'Start',
  stopLabel = 'Pause',
  children,
  onEnable,
}: {
  active: boolean;
  level?: number;
  startLabel?: string;
  stopLabel?: string;
  children?: ReactNode;
  onEnable: () => void;
}) => {
  // const settingUp = input.phase === 'loading' || input.phase === 'starting';
  // const status =
  //   input.phase === 'loading'
  //     ? `Downloading speech model…${input.progress === undefined ? '' : ` ${Math.round(input.progress * 100)}%`}`
  //     : input.phase === 'starting'
  //       ? 'Allow microphone access in your browser.'
  //       : active
  //         ? 'Listening locally'
  //         : 'Microphone off';
  return (
    <>
      <CaptureWidget
        active={active}
        level={level}
        // todo: make this onEnable as well
        onToggle={onEnable}
        status={'test'}
        buttonText={
          'test'
          // active ? stopLabel : settingUp ? 'Preparing…' : input.error ? 'Try again' : startLabel
        }
        buttonLabel={
          'test'
          // active
          //   ? 'Pause listening'
          //   : settingUp
          //     ? undefined
          //     : startLabel === 'Start'
          //       ? 'Start listening'
          //       : startLabel
        }
        // error={input.error?.message}
      />
      {children}
    </>
  );
};
