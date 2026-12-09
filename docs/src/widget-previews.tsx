import { useState, type ComponentProps, type ReactNode } from 'react';
import { AudioCaptureControls, MicrophoneIndicator, TranscriptTurns } from '@katakit/react';
import './widget-previews.css';

const turns = [
  { id: 'first', text: 'Let’s plan the walking tour.', startMs: 1000, endMs: 2800 },
  {
    id: 'second',
    text: 'Start at the river and finish at the market.',
    startMs: 4000,
    endMs: 6800,
  },
];

const PreviewControls = ({ children }: { children: ReactNode }) => (
  <div className="widget-preview-toolbar">
    <div className="widget-preview-options">{children}</div>
    <span className="widget-preview-tag">Preview</span>
  </div>
);

const TranscriptPreview = () => {
  const [empty, setEmpty] = useState(false);
  const [order, setOrder] = useState<'newest-first' | 'oldest-first'>('newest-first');
  const [showDuration, setShowDuration] = useState(false);
  return (
    <section className="widget-preview" aria-label="TranscriptTurns preview">
      <PreviewControls>
        <label>
          Order
          <select
            className="site-select"
            value={order}
            onChange={event => setOrder(event.target.value as typeof order)}
          >
            <option value="newest-first">Newest first</option>
            <option value="oldest-first">Oldest first</option>
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={showDuration}
            onChange={event => setShowDuration(event.target.checked)}
          />{' '}
          Show duration
        </label>
        <label>
          <input
            type="checkbox"
            checked={empty}
            onChange={event => setEmpty(event.target.checked)}
          />{' '}
          Empty transcript
        </label>
      </PreviewControls>
      <div className="widget-preview-stage" data-widget-screenshot="transcript-turns">
        <TranscriptTurns
          completedTurns={empty ? [] : turns}
          currentTurn={empty ? undefined : { text: 'We can stop for coffee', startMs: 8000 }}
          provisionalText={empty ? undefined : 'near the bridge'}
          currentLabel="Current turn"
          provisionalLabel="Provisional text"
          order={order}
          showDuration={showDuration}
        />
      </div>
    </section>
  );
};

const MicrophonePreview = () => {
  const [active, setActive] = useState(true);
  const [level, setLevel] = useState(0.36);
  const [small, setSmall] = useState(false);
  return (
    <section className="widget-preview" aria-label="MicrophoneIndicator preview">
      <PreviewControls>
        <label>
          <input
            type="checkbox"
            checked={active}
            onChange={event => setActive(event.target.checked)}
          />{' '}
          Active
        </label>
        <label>
          <input
            type="checkbox"
            checked={small}
            onChange={event => setSmall(event.target.checked)}
          />{' '}
          Small
        </label>
        <label>
          <span>
            Level: <span className="widget-preview-level-value">{level.toFixed(2)}</span>
          </span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={level}
            onChange={event => setLevel(Number(event.target.value))}
          />
        </label>
      </PreviewControls>
      <div className="widget-preview-stage" data-widget-screenshot="microphone-indicator">
        <MicrophoneIndicator active={active} level={level} size={small ? 'small' : 'default'} />
      </div>
    </section>
  );
};

const CapturePreview = () => {
  const [active, setActive] = useState(false);
  const [scenario, setScenario] = useState('ready');
  const busy = scenario === 'loading';
  const failed = scenario === 'error';
  return (
    <section className="widget-preview" aria-label="AudioCaptureControls preview">
      <PreviewControls>
        <label>
          Scenario
          <select
            className="site-select"
            value={scenario}
            onChange={event => {
              setScenario(event.target.value);
              setActive(false);
            }}
          >
            <option value="ready">Ready</option>
            <option value="loading">Loading (disabled)</option>
            <option value="error">Permission error</option>
          </select>
        </label>
      </PreviewControls>
      <div className="widget-preview-stage" data-widget-screenshot="audio-capture-controls">
        <AudioCaptureControls
          active={active}
          level={0.36}
          buttonText={busy ? 'Loading…' : failed ? 'Retry' : active ? 'Pause' : 'Start'}
          status={
            busy
              ? 'Loading model (simulated)'
              : failed
                ? 'Microphone unavailable'
                : active
                  ? 'Listening (simulated)'
                  : 'Microphone off'
          }
          disabled={busy}
          error={failed ? 'Microphone access was denied (simulated).' : undefined}
          onToggle={() => {
            setScenario('ready');
            setActive(!active);
          }}
        />
      </div>
    </section>
  );
};

// Ordinary Markdown images remain the portable fallback for website consumers.
// Only these three documentation assets gain interactive previews in this viewer.
export const WidgetPreviewImage = (props: ComponentProps<'img'>) => {
  switch (props.src) {
    case '/widgets/transcript-turns.png':
      return <TranscriptPreview />;
    case '/widgets/microphone-indicator.png':
      return <MicrophonePreview />;
    case '/widgets/audio-capture-controls.png':
      return <CapturePreview />;
    default:
      return <img {...props} />;
  }
};
