import { useState, type ComponentProps } from 'react';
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

const TranscriptPreview = () => {
  const [empty, setEmpty] = useState(false);
  const [order, setOrder] = useState<'newest-first' | 'oldest-first'>('newest-first');
  const [showDuration, setShowDuration] = useState(false);
  return (
    <section className="widget-preview" aria-label="TranscriptTurns preview">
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
      <div className="widget-preview-options">
        <label>
          Order
          <select value={order} onChange={event => setOrder(event.target.value as typeof order)}>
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
      </div>
      <p className="widget-preview-note">
        Sample transcript data. Change the order, show durations, or clear the view.
      </p>
    </section>
  );
};

const MicrophonePreview = () => {
  const [active, setActive] = useState(true);
  const [level, setLevel] = useState(0.36);
  const [small, setSmall] = useState(false);
  return (
    <section className="widget-preview" aria-label="MicrophoneIndicator preview">
      <div className="widget-preview-stage" data-widget-screenshot="microphone-indicator">
        <MicrophoneIndicator active={active} level={level} size={small ? 'small' : 'default'} />
      </div>
      <div className="widget-preview-options">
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
          Level: {level.toFixed(2)}
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={level}
            onChange={event => setLevel(Number(event.target.value))}
          />
        </label>
      </div>
      <p className="widget-preview-note">
        Simulated level and capture state. This preview never opens your microphone.
      </p>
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
      <div className="widget-preview-options">
        <label>
          Scenario
          <select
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
      </div>
      <p className="widget-preview-note">
        Click the widget’s button to toggle simulated capture, or choose a loading or error state.
        No microphone is opened.
      </p>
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
