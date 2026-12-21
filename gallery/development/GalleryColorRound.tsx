import { useContext, useState, type ReactNode } from 'react';
import { ColorClash } from '../../internal/examples/demos/color-clash/src/color-clash/ColorClash';
import { TranscriberContext } from '../../internal/examples/demos/bingo/src/bingo/TranscriberContext';
import { useGallerySpeech } from '../shared/GallerySpeechProvider';
import { GalleryDemoCapture } from '../shared/GalleryDemoHeader';
import { GalleryTranscriptionModel } from '../shared/GalleryTranscriptionModel';

export const GalleryColorRound = ({
  onPlayAgain,
  renderAction,
}: {
  onPlayAgain: () => void;
  renderAction: (action: { label: string; onClick: () => void; disabled?: boolean }) => ReactNode;
}) => {
  const session = useGallerySpeech();
  const transcriber = useContext(TranscriberContext);
  const [finished, setFinished] = useState(false);
  if (!session) return null;
  const {
    owner,
    snapshot: { input },
  } = session;
  const picker = (
    <GalleryDemoCapture>
      <GalleryTranscriptionModel stopBeforeChange={finished} />
    </GalleryDemoCapture>
  );
  // Keep the score visible across model changes. An unchanged model can reuse active capture.
  if (input.phase === 'running' || finished)
    return (
      <>
        {picker}
        <ColorClash
          transcriber={transcriber}
          onFinish={() => setFinished(true)}
          onPlayAgain={() => {
            onPlayAgain();
            if (input.phase !== 'running') void owner.start();
          }}
          renderAction={renderAction}
        />
      </>
    );
  return (
    <section className="color-clash-stage">
      {picker}
      <div className="color-clash-message">
        <h3>Color clash</h3>
        <p>Say the ink color, not the word. You have 20 seconds.</p>
        {input.phase === 'loading' ? (
          <p role="status">Loading speech model…</p>
        ) : input.phase === 'starting' ? (
          <p role="status">Allow microphone access to play.</p>
        ) : (
          <>
            {input.error && <p role="alert">{input.error.message}</p>}
            {renderAction({
              label: input.error ? 'Try again' : 'Play',
              onClick: () => void owner.start(),
            })}
          </>
        )}
      </div>
    </section>
  );
};
