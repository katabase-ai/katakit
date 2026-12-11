import { useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Select } from '@base-ui/react/select';
import {
  AudioCaptureControls,
  MicrophoneIndicator,
  TranscriptTurns,
  type AudioCaptureInstance,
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
  const [mode, setMode] = useState<'microphone' | 'single-source' | 'multiple-sources'>(
    'multiple-sources'
  );
  const [source, setSource] = useState<(typeof audioSourceOptions)[number]['value'] | null>(null);
  const [startOnSelect, setStartOnSelect] = useState(true);
  const [startOnAdd, setStartOnAdd] = useState(true);
  const [cancelNextPicker, setCancelNextPicker] = useState(false);
  type Source = (typeof audioSourceOptions)[number]['value'];
  type PreviewInstance = {
    id: string;
    source: Source;
    label: string;
    active: boolean;
    ignored?: boolean;
    shared?: boolean;
  };
  const nextId = useRef(1);
  const [instances, setInstances] = useState<PreviewInstance[]>([]);
  const [disabled, setDisabled] = useState(false);
  const busy = scenario === 'loading';
  const failed = scenario === 'error';
  const presentedSources = [
    {
      ...audioSourceOptions[0],
      description:
        'Speak live through your microphone. Starting capture requests browser permission and begins transcription. Pause stops listening; Start resumes.',
    },
    {
      ...audioSourceOptions[2],
      description:
        'Share a browser tab playing speech, such as a video or livestream. Choose the tab and enable Share tab audio in the browser picker. Cancelling the picker keeps your current source.',
    },
    {
      ...audioSourceOptions[1],
      description:
        'Choose an audio or video file from your device. It plays aloud while transcribing at playback speed; Pause and Play continue from your position. The file stays on your device.',
    },
  ] as const;
  const updateInstance = (id: string, change: Partial<PreviewInstance>) =>
    setInstances(current =>
      current.map(instance => (instance.id === id ? { ...instance, ...change } : instance))
    );
  const removeInstance = (id: string) =>
    setInstances(current => current.filter(instance => instance.id !== id));
  const addSources = [
    {
      ...audioSourceOptions[0],
      description:
        'Add another live microphone. Starting requests browser permission; Pause stops listening without removing other sources.',
    },
    {
      ...audioSourceOptions[2],
      description:
        'Share a tab playing speech. Enable Share tab audio in the browser picker. Ignore stops transcription but keeps this tab shared; Remove ends sharing.',
    },
    {
      ...audioSourceOptions[1],
      description:
        'Choose an audio or video file from your device. Each clip plays and transcribes independently at playback speed; the file stays on your device.',
    },
  ] as const;
  const consumePickerCancellation = () => {
    if (!cancelNextPicker) return false;
    setCancelNextPicker(false);
    return true;
  };
  const addSource = (value: Source, { start }: { start: boolean }) => {
    // Simulated browser chooser: cancellation does not disturb existing sources.
    if ((value === 'clip' || (value === 'tab' && start)) && consumePickerCancellation()) return;
    const id = nextId.current++;
    setInstances(current => [
      ...current,
      {
        id: `${value}-${id}`,
        source: value,
        label:
          value === 'clip' ? `Clip ${id}.wav` : value === 'tab' ? `Tab ${id}` : `Microphone ${id}`,
        active: start,
        shared: value === 'tab' && start,
      },
    ]);
  };
  const presentedInstances: AudioCaptureInstance<Source>[] = instances.map(
    (instance): AudioCaptureInstance<Source> => ({
      ...instance,
      transcribing: instance.active && !instance.ignored,
      status: instance.ignored
        ? 'Ignored — tab still shared'
        : instance.active
          ? 'Transcribing'
          : instance.source === 'tab' && !instance.shared
            ? 'Not shared yet'
            : instance.source === 'microphone'
              ? 'Ready'
              : 'Paused',
      level: instance.active && !instance.ignored ? 0.36 : 0,
      actions: [
        {
          label:
            instance.source === 'tab' && !instance.shared
              ? 'Start'
              : instance.source === 'tab'
                ? instance.ignored
                  ? 'Resume'
                  : 'Ignore'
                : instance.active
                  ? 'Pause'
                  : instance.source === 'clip'
                    ? 'Play'
                    : 'Start',
          icon:
            instance.source === 'tab' && !instance.shared
              ? 'play'
              : instance.source === 'tab'
                ? instance.ignored
                  ? 'volume-2'
                  : 'volume-x'
                : instance.active
                  ? 'pause'
                  : instance.source === 'clip'
                    ? 'play'
                    : 'mic',
          onClick: () => {
            if (instance.source === 'tab' && !instance.shared) {
              if (!consumePickerCancellation())
                updateInstance(instance.id, { shared: true, active: true });
            } else if (instance.source === 'tab') {
              updateInstance(instance.id, { ignored: !instance.ignored });
            } else {
              updateInstance(instance.id, { active: !instance.active });
            }
          },
        },
        {
          label: 'Remove',
          icon: 'trash',
          destructive: true,
          onClick: () => removeInstance(instance.id),
        },
      ],
    })
  );
  const common = {
    active,
    level: 0.36,
    buttonText: busy ? 'Loading…' : failed ? 'Retry' : active ? 'Pause' : 'Start',
    status: busy
      ? 'Loading model (simulated)'
      : failed
        ? 'Audio unavailable'
        : active
          ? 'Listening (simulated)'
          : mode === 'microphone'
            ? 'Microphone off'
            : 'Audio off',
    disabled: busy || disabled,
    error: failed ? 'Audio access was denied (simulated).' : undefined,
    onToggle: () => {
      setScenario('ready');
      setActive(!active);
    },
  };
  return (
    <section
      className={`widget-preview${mode === 'microphone' ? '' : ' widget-preview--audio-capture-sources'}`}
      aria-label="AudioCaptureControls preview"
    >
      <PreviewControls
        configuration={
          <PreviewSelect
            label="Mode"
            value={mode}
            items={captureModes}
            onValueChange={next => {
              setMode(next);
              setActive(false);
            }}
          />
        }
        scenario={
          <>
            <PreviewSelect
              label="State"
              value={scenario}
              items={scenarioOptions}
              onValueChange={next => {
                setScenario(next);
                setActive(false);
              }}
            />
            <label>
              <input
                type="checkbox"
                checked={disabled}
                onChange={event => setDisabled(event.target.checked)}
              />{' '}
              Disabled
            </label>
            {mode === 'single-source' && (
              <label>
                <input
                  type="checkbox"
                  checked={startOnSelect}
                  onChange={event => setStartOnSelect(event.target.checked)}
                />{' '}
                Start on selection
              </label>
            )}
            {mode === 'multiple-sources' && (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={startOnAdd}
                    onChange={event => setStartOnAdd(event.target.checked)}
                  />{' '}
                  Start on add
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={cancelNextPicker}
                    onChange={event => setCancelNextPicker(event.target.checked)}
                  />{' '}
                  Cancel next file/tab picker
                </label>
              </>
            )}
          </>
        }
      />
      <div className="widget-preview-stage widget-preview-capture-stage">
        <div
          className="widget-preview-capture-frame"
          data-widget-screenshot="audio-capture-controls"
        >
          {mode === 'microphone' ? (
            <AudioCaptureControls {...common} mode="microphone" />
          ) : mode === 'single-source' ? (
            <AudioCaptureControls
              {...common}
              mode="single-source"
              sources={presentedSources}
              sourceLabel="Choose audio source"
              value={source}
              startOnSelect={startOnSelect}
              onSourceChange={(next, { start }) => {
                setActive(start);
                setSource(next);
              }}
            />
          ) : (
            <AudioCaptureControls
              mode="multiple-sources"
              sources={addSources}
              sourceLabel="Add audio source"
              instances={presentedInstances}
              startOnAdd={startOnAdd}
              onAddSource={addSource}
              disabled={busy || disabled}
              error={failed ? 'Audio access was denied (simulated).' : undefined}
            />
          )}
        </div>
      </div>
    </section>
  );
};

const captureModes = [
  { value: 'microphone', label: 'Microphone' },
  { value: 'single-source', label: 'One source' },
  { value: 'multiple-sources', label: 'Multiple sources' },
] as const;
const audioSourceOptions = [
  { value: 'microphone', label: 'Microphone', description: 'Speak into your microphone.' },
  { value: 'clip', label: 'Uploaded clip', description: 'Choose a recording from this device.' },
  { value: 'tab', label: 'Tab audio', description: 'Share a browser tab playing speech.' },
] as const;

// Ordinary Markdown images remain the portable fallback for website consumers.
// Only these documentation assets gain interactive previews in this viewer.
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
