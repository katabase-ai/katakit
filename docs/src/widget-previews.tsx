import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { Select } from '@base-ui/react/select';
import {
  AudioCaptureControls,
  MicrophoneIndicator,
  Timeline,
  TranscriptTurns,
  type TimelineItem,
} from '@katakit/react';
import './widget-previews.css';

const transcriptLines = [
  'Let’s plan the walking tour.',
  'Start at the river and finish at the market.',
  'The bakery opens early on weekdays.',
  'We can take the quieter path through the park.',
  'The museum is just around the corner.',
  'There is a shaded bench beside the fountain.',
  'Let’s leave time for a stop at the bookshop.',
  'The next street has a view of the harbor.',
  'We should meet at the entrance at noon.',
  'The café has outdoor seating.',
];
const transcriptScenarioOptions = [
  { value: 'empty', label: 'Empty' },
  { value: 'short', label: 'Short (3 lines)' },
  { value: 'medium', label: 'Medium (12 lines)' },
  { value: 'long', label: 'Long (50 lines)' },
] as const;
const transcriptScenarioRows = { empty: 0, short: 3, medium: 12, long: 50 } as const;

const PreviewControls = ({
  configuration,
  scenario,
}: {
  configuration?: ReactNode;
  scenario?: ReactNode;
}) => (
  <div className="widget-preview-toolbar">
    <div className="widget-preview-groups">
      {configuration && (
        <div className="widget-preview-group" role="group" aria-label="Configuration">
          <span className="widget-preview-group-title" aria-hidden="true">
            Configuration
          </span>
          <div className="widget-preview-options">{configuration}</div>
        </div>
      )}
      {scenario && (
        <div className="widget-preview-group" role="group" aria-label="Scenario">
          <span className="widget-preview-group-title" aria-hidden="true">
            Scenario
          </span>
          <div className="widget-preview-options">{scenario}</div>
        </div>
      )}
    </div>
    <span className="widget-preview-tag">Preview</span>
  </div>
);

const orderOptions = [
  { value: 'newest-first', label: 'Newest first' },
  { value: 'oldest-first', label: 'Oldest first' },
] as const;
const scenarioOptions = [
  { value: 'ready', label: 'Ready' },
  { value: 'loading', label: 'Loading (disabled)' },
  { value: 'error', label: 'Permission error' },
] as const;
const sizeOptions = [
  { value: 'large', label: 'Large' },
  { value: 'medium', label: 'Medium' },
  { value: 'small', label: 'Small' },
  { value: 'tiny', label: 'Tiny' },
] as const;

const PreviewSelect = <Value extends string>({
  label,
  value,
  items,
  onValueChange,
}: {
  label: string;
  value: Value;
  items: readonly { value: Value; label: string }[];
  onValueChange: (value: Value) => void;
}) => {
  const id = useId();
  return (
    <div className="widget-preview-select-field">
      <label htmlFor={id}>{label}</label>
      <Select.Root<Value>
        items={items}
        value={value}
        onValueChange={next => {
          if (next !== null) onValueChange(next);
        }}
      >
        <Select.Trigger id={id} className="site-select widget-preview-select-trigger">
          <span className="widget-preview-select-text">
            <Select.Value />
            {/* Reserve the widest option so changing selection never shifts the controls. */}
            <span className="widget-preview-select-sizer" aria-hidden="true">
              {items.map(item => (
                <span key={item.value}>{item.label}</span>
              ))}
            </span>
          </span>
          <Select.Icon className="widget-preview-select-icon">
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true"
            >
              <path d="m4 6 4 4 4-4" />
            </svg>
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner
            className="widget-preview-select-positioner"
            align="start"
            sideOffset={4}
            alignItemWithTrigger={false}
          >
            <Select.Popup className="widget-preview-select-popup">
              <Select.List>
                {items.map(item => (
                  <Select.Item
                    key={item.value}
                    value={item.value}
                    className="widget-preview-select-item"
                  >
                    <Select.ItemText>{item.label}</Select.ItemText>
                    <Select.ItemIndicator className="widget-preview-select-icon">
                      <svg
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        aria-hidden="true"
                      >
                        <path d="m3 8 3 3 7-7" />
                      </svg>
                    </Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </div>
  );
};

const TranscriptPreview = () => {
  const [scenario, setScenario] =
    useState<(typeof transcriptScenarioOptions)[number]['value']>('short');
  const [order, setOrder] = useState<'newest-first' | 'oldest-first'>('newest-first');
  const [showTimestamps, setShowTimestamps] = useState(true);
  const [showDuration, setShowDuration] = useState(false);
  const [showIndices, setShowIndices] = useState(true);
  const [showParticipants, setShowParticipants] = useState(false);
  const [maxRows, setMaxRows] = useState<number | undefined>(undefined);
  const rowCount = transcriptScenarioRows[scenario];
  // The last two rows are current and provisional speech in each nonempty fixture.
  const turns = Array.from({ length: Math.max(0, rowCount - 2) }, (_, index) => {
    const startMs = 1000 + index * 3000;
    return {
      id: `turn-${index + 1}`,
      text: transcriptLines[index % transcriptLines.length]!,
      participantName: index % 2 === 0 ? 'Alex' : 'Morgan',
      startMs,
      endMs: startMs + 1200 + (index % 3) * 400,
    };
  });
  return (
    <section className="widget-preview" aria-label="TranscriptTurns preview">
      <PreviewControls
        configuration={
          <>
            <div className="widget-preview-option-line">
              <PreviewSelect
                label="Order"
                value={order}
                items={orderOptions}
                onValueChange={setOrder}
              />
              <label>
                Max rows
                <input
                  className="site-select widget-preview-limit"
                  type="number"
                  min="0"
                  step="1"
                  placeholder="All"
                  value={maxRows ?? ''}
                  onChange={event => {
                    const value = event.target.valueAsNumber;
                    setMaxRows(Number.isFinite(value) ? Math.max(0, Math.floor(value)) : undefined);
                  }}
                />
              </label>
            </div>
            <div className="widget-preview-option-line">
              <label>
                <input
                  type="checkbox"
                  checked={showIndices}
                  onChange={event => setShowIndices(event.target.checked)}
                />{' '}
                Show indices
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={showTimestamps}
                  onChange={event => setShowTimestamps(event.target.checked)}
                />{' '}
                Show start times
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
                  checked={showParticipants}
                  onChange={event => setShowParticipants(event.target.checked)}
                />{' '}
                Show participants
              </label>
            </div>
          </>
        }
        scenario={
          <PreviewSelect
            label="Length"
            value={scenario}
            items={transcriptScenarioOptions}
            onValueChange={setScenario}
          />
        }
      />
      <div className="widget-preview-stage" data-widget-screenshot="transcript-turns">
        <TranscriptTurns
          completedTurns={turns}
          currentTurn={
            rowCount
              ? {
                  text: 'We can stop for coffee',
                  startMs: rowCount * 3000 - 1000,
                  participantName: 'Morgan',
                }
              : undefined
          }
          provisionalText={rowCount ? 'near the bridge' : undefined}
          provisionalParticipantName={rowCount ? 'Morgan' : undefined}
          order={order}
          showDuration={showDuration}
          showIndices={showIndices}
          showTimestamps={showTimestamps}
          showParticipants={showParticipants}
          maxRows={maxRows}
        />
      </div>
    </section>
  );
};

const MicrophonePreview = () => {
  const [active, setActive] = useState(true);
  const [level, setLevel] = useState(0.36);
  const [size, setSize] = useState<(typeof sizeOptions)[number]['value']>('medium');
  return (
    <section className="widget-preview" aria-label="MicrophoneIndicator preview">
      <PreviewControls
        configuration={
          <PreviewSelect label="Size" value={size} items={sizeOptions} onValueChange={setSize} />
        }
        scenario={
          <>
            <label>
              <input
                type="checkbox"
                checked={active}
                onChange={event => setActive(event.target.checked)}
              />{' '}
              Active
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
          </>
        }
      />
      <div className="widget-preview-stage" data-widget-screenshot="microphone-indicator">
        <MicrophoneIndicator active={active} level={level} size={size} />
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
      <PreviewControls
        scenario={
          <PreviewSelect
            label="State"
            value={scenario}
            items={scenarioOptions}
            onValueChange={next => {
              setScenario(next);
              setActive(false);
            }}
          />
        }
      />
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

const timelineScenarios = [
  { value: 'mixed', label: 'Mixed items' },
  { value: 'draft', label: 'Draft' },
  { value: 'final', label: 'Finalized' },
  { value: 'empty', label: 'Empty' },
] as const;
const timelineOrigins = [
  { value: 'auto', label: 'First retained' },
  { value: 'zero', label: '0s (fixed)' },
  { value: 'clip', label: '1s (clip)' },
] as const;
const timelineEnds = [
  { value: 'auto', label: 'Last retained' },
  { value: 'clip', label: '2s (clip)' },
  { value: 'extend', label: '5s (extend)' },
] as const;
const timelineTimeLabels = [
  { value: 'relative', label: 'Relative' },
  { value: 'absolute', label: 'Absolute' },
  { value: 'hidden', label: 'Hidden' },
] as const;

const TimelinePreview = () => {
  const [scenario, setScenario] = useState<(typeof timelineScenarios)[number]['value']>('mixed');
  const [playhead, setPlayhead] = useState(false);
  const [showDetails, setShowDetails] = useState(true);
  const [timeLabelMode, setTimeLabelMode] =
    useState<(typeof timelineTimeLabels)[number]['value']>('relative');
  const [origin, setOrigin] = useState<(typeof timelineOrigins)[number]['value']>('auto');
  const [end, setEnd] = useState<(typeof timelineEnds)[number]['value']>('auto');
  const [earlyPoints, setEarlyPoints] = useState(true);
  const utterance: TimelineItem =
    scenario !== 'draft'
      ? {
          kind: 'interval',
          id: 'utterance:2',
          laneId: 'utterances',
          label: 'Utterance 2',
          text: 'We can begin.',
          startMs: 1600,
          endMs: 2600,
        }
      : {
          kind: 'text',
          id: 'utterance:2',
          laneId: 'utterances',
          label: 'Utterance 2',
          text: 'We can begin…',
          timeMs: 1600,
          endMs: 2600,
        };
  const items: TimelineItem[] =
    scenario === 'empty'
      ? []
      : [
          ...(earlyPoints
            ? [
                {
                  kind: 'point' as const,
                  id: 'capture:1',
                  laneId: 'utterances',
                  label: 'Capture started',
                  timeMs: 0,
                },
                {
                  kind: 'point' as const,
                  id: 'capture:2',
                  laneId: 'utterances',
                  label: 'Model ready',
                  timeMs: 30,
                },
              ]
            : []),
          {
            kind: 'interval',
            id: 'utterance:1',
            laneId: 'utterances',
            label: 'Utterance 1',
            text: 'Good morning.',
            startMs: 400,
            endMs: 1400,
          },
          utterance,
          ...(scenario === 'mixed'
            ? [
                {
                  kind: 'text' as const,
                  id: 'utterance:3',
                  laneId: 'utterances',
                  label: 'Utterance 3',
                  text: 'After this…',
                  timeMs: 3000,
                  endMs: 4200,
                },
              ]
            : []),
          {
            kind: 'interval',
            id: 'turn:1',
            laneId: 'turns',
            label: 'Turn 1',
            text: 'Good morning.',
            startMs: 400,
            endMs: 1400,
          },
          ...(scenario === 'draft'
            ? []
            : [
                {
                  kind: 'interval' as const,
                  id: 'turn:2',
                  laneId: 'turns',
                  label: 'Turn 2',
                  text: 'We can begin.',
                  startMs: 1600,
                  endMs: 2600,
                  pending: true,
                },
              ]),
        ];
  return (
    <section className="widget-preview" aria-label="Timeline preview">
      <PreviewControls
        configuration={
          <>
            <PreviewSelect
              label="Origin"
              value={origin}
              items={timelineOrigins}
              onValueChange={setOrigin}
            />
            <PreviewSelect label="End" value={end} items={timelineEnds} onValueChange={setEnd} />
            <PreviewSelect
              label="Time labels"
              value={timeLabelMode}
              items={timelineTimeLabels}
              onValueChange={setTimeLabelMode}
            />
            <label>
              <input
                type="checkbox"
                checked={playhead}
                onChange={event => setPlayhead(event.target.checked)}
              />{' '}
              Show playhead
            </label>
            <label>
              <input
                type="checkbox"
                checked={showDetails}
                onChange={event => setShowDetails(event.target.checked)}
              />{' '}
              Show details
            </label>
          </>
        }
        scenario={
          <>
            <PreviewSelect
              label="Items"
              value={scenario}
              items={timelineScenarios}
              onValueChange={setScenario}
            />
            <label>
              <input
                type="checkbox"
                checked={earlyPoints}
                disabled={scenario === 'empty'}
                onChange={event => setEarlyPoints(event.target.checked)}
              />{' '}
              Retain start points
            </label>
          </>
        }
      />
      <div className="widget-preview-stage" data-widget-screenshot="timeline">
        <Timeline
          lanes={[
            { id: 'utterances', label: 'Utterances' },
            { id: 'turns', label: 'Turns' },
          ]}
          items={items}
          originMs={origin === 'auto' ? undefined : origin === 'zero' ? 0 : 1000}
          endMs={end === 'auto' ? undefined : end === 'clip' ? 2000 : 5000}
          label="Sample utterances and turns"
          timeLabel="Audio time · sample recording"
          timeLabelMode={timeLabelMode}
          playheadMs={playhead ? 2000 : undefined}
          showDetails={showDetails}
        />
      </div>
    </section>
  );
};

// Ordinary Markdown images remain the portable fallback for website consumers.
// Only these documentation assets gain interactive previews in this viewer.
export const WidgetPreviewImage = (props: ComponentProps<'img'>) => {
  switch (props.src) {
    case '/widgets/timeline.png':
      return <TimelinePreview />;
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
