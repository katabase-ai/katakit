import {
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import { GalleryDemoCapture } from './GalleryDemoHeader';
import { useGalleryEvents } from './galleryEvents';
import { useGallerySpeech } from './GallerySpeechProvider';
import { GalleryMicrophoneIndicator } from './GalleryMicrophoneIndicator';
import { GalleryTermsContext } from './GalleryTermsContext';
import { galleryTermsNotice, useGalleryConsent } from './GalleryConsentProvider';
import { prepareGalleryMedia } from './galleryMedia';
import './galleryCaptureControls.css';

type SpeechCaptureProps = {
  mode?: 'microphone' | 'single-source';
  /** Start every source on selection, or only the named source. */
  startOnSelect?: boolean | Source;
  label?: string;
  /** Replaces default errors; Welcome presents this guidance beside its action. */
  errorHelp?: ReactNode;
  children?: ReactNode;
  /** Welcome uses a passive mic glyph and keeps capture status accessible without a meter. */
  presentation?: 'default' | 'welcome';
};

const sources = {
  microphone: 'Microphone',
  tab: 'Tab audio',
  clip: 'Uploaded clip',
} as const;
type Source = keyof typeof sources;
const descriptions: Record<Source, string> = {
  microphone: 'Transcribe your voice or a conversation in the room using your microphone.',
  tab: "Transcribe speech from another browser tab. You'll need to choose the tab and confirm “Share with audio”.",
  clip: 'Choose an audio or video file from your device. It plays aloud as it’s transcribed. The file stays on your device.',
};
export type MultipleProps = {
  mode: 'multiple-sources';
  /** Defaults to true. Pass false to wait for each source's Start or Play action. */
  startOnAdd?: boolean;
  feedback?: ReactNode;
  disabled?: boolean;
  onAdd: (source: Source, start: boolean) => void;
  instances: readonly {
    id: string;
    label: string;
    status?: string;
    error?: string;
    level?: number;
    active?: boolean;
    actions: readonly {
      label: string;
      kind: 'start' | 'pause' | 'cancel' | 'remove';
      disabled?: boolean;
      onClick: () => void;
    }[];
  }[];
};

const useCaptureConsent = (primary: boolean) => {
  const termsUrl = useContext(GalleryTermsContext);
  const consent = useGalleryConsent();
  const id = useId();
  const show = primary && termsUrl && !consent?.accepted;
  return {
    description: show ? id : undefined,
    accept: (buttonLabel: string) => {
      if (show)
        consent?.accept({
          buttonLabel,
          termsUrl,
          noticeText: `${galleryTermsNotice.beforeLink}${galleryTermsNotice.linkText}${galleryTermsNotice.afterLink}`,
        });
    },
    notice: show && (
      <span id={id} className="gallery-capture-consent">
        <span>{galleryTermsNotice.beforeLink}</span>
        <span>
          <a href={termsUrl} target="_blank" rel="noopener noreferrer">
            {galleryTermsNotice.linkText}
          </a>
          {galleryTermsNotice.afterLink}
        </span>
      </span>
    ),
  };
};

/** Only explicit activation can start capture. Arrow keys, focus and opening the
 * menu never accept Terms or request a browser grant. */
const SourcePicker = <K extends string = Source>({
  value,
  labels = sources as Record<string, string>,
  help = descriptions as Record<string, string>,
  automatic,
  disabled,
  onChoose,
}: {
  value?: K;
  labels?: Record<K, string>;
  help?: Record<K, string>;
  automatic: boolean | K;
  disabled: boolean;
  onChoose: (source: K, start: boolean) => void;
}) => {
  const consent = useCaptureConsent(!!automatic);
  const starts = (source: K) => automatic === true || automatic === source;
  const menu = useRef<HTMLDetailsElement>(null);
  const id = useId();
  const initial = value ?? (Object.keys(labels)[0] as K);
  const [preview, setPreview] = useState<K>(initial);
  const { report } = useGalleryEvents();
  useEffect(() => {
    const dismiss = (event: Event) => {
      if (menu.current && !menu.current.contains(event.target as Node)) menu.current.open = false;
    };
    const position = () => {
      const picker = menu.current;
      if (!picker?.open) return;
      const panel = picker.querySelector<HTMLElement>('.gallery-source-panel')!;
      const left = picker.getBoundingClientRect().left;
      panel.style.left = `${Math.min(0, window.innerWidth - left - panel.offsetWidth - 12)}px`;
    };
    const picker = menu.current!;
    picker.addEventListener('toggle', position);
    window.addEventListener('resize', position);
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      picker.removeEventListener('toggle', position);
      window.removeEventListener('resize', position);
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, []);
  const close = () => {
    if (!menu.current) return;
    menu.current.open = false;
    menu.current.querySelector('summary')?.focus();
  };
  return (
    <details
      className="gallery-source-picker"
      ref={menu}
      onToggle={event => {
        if (!event.currentTarget.open) setPreview(initial);
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') close();
        if (!event.currentTarget.open || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
        const options = Array.from(event.currentTarget.querySelectorAll('button'));
        if (disabled || !options.length) return;
        event.preventDefault();
        const index = options.findIndex(option => option === event.target);
        const next =
          event.key === 'ArrowDown' ? index + 1 : index <= 0 ? options.length - 1 : index - 1;
        options[next % options.length]?.focus();
      }}
    >
      <summary
        aria-label={value ? `Choose audio source: ${labels[value]}` : 'Add audio source'}
        aria-describedby={consent.description}
      >
        {value ? labels[value] : 'Add audio source'}
      </summary>
      <div className="gallery-source-panel">
        <div className="gallery-source-options">
          {(Object.keys(labels) as K[]).map(source => (
            <button
              key={source}
              type="button"
              disabled={disabled}
              aria-describedby={[`${id}-${source}`, starts(source) && consent.description]
                .filter(Boolean)
                .join(' ')}
              data-preview={preview === source}
              onPointerEnter={() => setPreview(source)}
              onFocus={() => setPreview(source)}
              onClick={() => {
                const start = starts(source);
                if (start) {
                  consent.accept(labels[source]);
                  report({ type: 'captureStartClicked' });
                }
                close();
                onChoose(source, start);
              }}
            >
              {labels[source]}
              <span hidden id={`${id}-${source}`}>
                {help[source]}
              </span>
            </button>
          ))}
        </div>
        <div className="gallery-source-preview" aria-hidden="true">
          <strong>{labels[preview]}</strong>
          <p>{help[preview]}</p>
        </div>
        {consent.notice}
      </div>
    </details>
  );
};

const audioSources = { sample: 'Sample clip', ...sources };
type AudioSource = keyof typeof audioSources;
export const GalleryAudioPicker = ({
  value,
  onChoose,
}: {
  value: AudioSource;
  onChoose: (source: AudioSource) => void;
}) => (
  <GalleryDemoCapture>
    <div className="gallery-capture-controls gallery-capture-action">
      <SourcePicker<AudioSource>
        labels={audioSources}
        help={{
          sample: 'Try a noisy speech recording without granting microphone access.',
          microphone: 'Record up to 30 seconds. Use headphones for live monitoring.',
          tab: 'Choose a different tab and enable Share tab audio.',
          clip: 'Compare the first 30 seconds of a local audio or video file.',
        }}
        automatic
        disabled={false}
        value={value}
        onChoose={onChoose}
      />
    </div>
  </GalleryDemoCapture>
);

/** One button presentation for shared speech capture and host-owned actions such as timed games. */
const CaptureButton = ({
  secondary,
  icon,
  className = '',
  ...button
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  secondary?: boolean;
  children: string;
  icon?: ReactNode;
}) => {
  const consent = useCaptureConsent(!secondary);
  return (
    <>
      <button
        {...button}
        type="button"
        onClick={event => {
          // The primary click accepts the notice even if model/microphone setup later fails.
          if (button['aria-disabled'] !== true && button['aria-disabled'] !== 'true')
            consent.accept(button.children);
          button.onClick?.(event);
        }}
        aria-describedby={
          [button['aria-describedby'], consent.description].filter(Boolean).join(' ') || undefined
        }
        className={`site-button ${secondary ? 'site-button--slate' : 'site-button--blue'} ${className}`.trim()}
      >
        {icon}
        {button.children}
      </button>
      {consent.notice}
    </>
  );
};

/**
 * Capture actions belong to the active demo, never the shared setup footer. Listening demos use
 * the shared speech owner and header placement. A controlled action stays where its host renders
 * it and leaves setup, cancellation, and game timing with that host; it needs no speech provider.
 */
export const GalleryCaptureControls = (
  props:
    | SpeechCaptureProps
    | MultipleProps
    | {
        action: {
          label: string;
          icon?: ReactNode;
          onClick: () => void;
          disabled?: boolean;
          'aria-disabled'?: boolean;
          secondary?: boolean;
          className?: string;
        };
      }
) => {
  const { report } = useGalleryEvents();
  if ('action' in props) {
    const { label, onClick, ...button } = props.action;
    return (
      <CaptureButton
        {...button}
        onClick={() => {
          // A game's primary action starts a round; secondary actions cancel setup or end it.
          if (!button.secondary && !button['aria-disabled'])
            report({ type: 'captureStartClicked' });
          onClick();
        }}
      >
        {label}
      </CaptureButton>
    );
  }
  if (props.mode === 'multiple-sources') {
    const { startOnAdd = true } = props;
    return (
      <GalleryDemoCapture>
        <div className="gallery-capture-action gallery-multiple">
          <SourcePicker automatic={startOnAdd} disabled={!!props.disabled} onChoose={props.onAdd} />
          {props.feedback}
          {props.instances.map(instance => (
            <div
              className="gallery-source-row"
              role="group"
              aria-label={instance.label}
              key={instance.id}
            >
              <GalleryMicrophoneIndicator
                size="small"
                recording={!!instance.active}
                source={instance.label}
                level={instance.level ?? 0}
              />
              <div className="gallery-source-label">
                <strong>{instance.label}</strong>
                <small>{instance.status}</small>
              </div>
              {instance.actions.map(action => (
                <CaptureButton
                  key={action.kind}
                  disabled={props.disabled || action.disabled}
                  secondary={action.kind !== 'start'}
                  onClick={() => {
                    if (action.kind === 'start') report({ type: 'captureStartClicked' });
                    if (action.kind === 'pause') report({ type: 'capturePauseClicked' });
                    action.onClick();
                  }}
                >
                  {action.label}
                </CaptureButton>
              ))}
              {instance.error && <span role="alert">{instance.error}</span>}
            </div>
          ))}
        </div>
      </GalleryDemoCapture>
    );
  }
  return <SpeechCaptureControls {...props} />;
};

const SpeechCaptureControls = ({
  mode = 'microphone',
  startOnSelect = false,
  label = 'Start listening',
  errorHelp,
  children,
  presentation = 'default',
}: SpeechCaptureProps) => {
  const session = useGallerySpeech();
  const [source, setSource] = useState<Source>('microphone');
  const [clip, setClip] = useState<{ file: File; position: number }>();
  const chooser = useRef<HTMLInputElement>(null);
  const startClip = useRef(false);
  const [mediaError, setMediaError] = useState('');
  const { report } = useGalleryEvents();
  const statusId = useId();
  // Raw levels jump between silence and full ten times a second. Rise at once but fall gradually,
  // so the glyph's fill reads as speech rather than flickering between empty and full.
  const [shownLevel, setShownLevel] = useState(0);
  const snapshotForLevel = session?.snapshot;
  useEffect(() => {
    const level =
      snapshotForLevel?.input.phase === 'running' && Number.isFinite(snapshotForLevel.level)
        ? Math.max(0, Math.min(1, snapshotForLevel.level))
        : 0;
    setShownLevel(shown => (level >= shown ? level : shown * 0.7 + level * 0.3));
  }, [snapshotForLevel]);
  if (!session) return <p role="status">Preparing microphone…</p>;
  const { owner, snapshot } = session;
  const recording = snapshot.input.phase === 'running';
  const preparing = ['loading', 'starting'].includes(snapshot.input.phase);
  const failure = mediaError || snapshot.error || snapshot.input.error?.message;
  const disabled =
    snapshot.blocked || (!preparing && (snapshot.transitioning || !snapshot.attached));
  const start = (next: Source, file = clip) => {
    setMediaError('');
    try {
      if (next === 'microphone') void owner.start();
      else if (next === 'clip' && !file) setMediaError('Choose a clip first.');
      else void owner.start(prepareGalleryMedia(next === 'clip' ? file : undefined));
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : String(error));
    }
  };
  const toggle = () => {
    if (preparing) return void owner.cancel();
    report({ type: recording ? 'capturePauseClicked' : 'captureStartClicked' });
    if (recording) void owner.stop();
    else start(source);
  };

  if (presentation === 'welcome')
    return (
      <div className="gallery-capture-controls gallery-welcome-capture-actions">
        <GalleryMicrophoneIndicator recording={recording} level={snapshot.level} />
        <CaptureButton
          secondary={preparing || recording}
          disabled={disabled}
          aria-describedby={statusId}
          onClick={toggle}
        >
          {preparing
            ? snapshot.input.phase === 'loading'
              ? 'Cancel download'
              : 'Cancel'
            : recording
              ? 'Stop listening'
              : label}
        </CaptureButton>
        <div className="gallery-welcome-capture-feedback">
          {children}
          {errorHelp}
        </div>
        <p id={statusId} role="status" className="gallery-visually-hidden">
          {recording ? 'Microphone listening' : 'Microphone off'}
        </p>
      </div>
    );

  const progress = snapshot.input.progress;
  const comparing = !!snapshot.comparisonModel;
  // Only a first-time setup is worth words: the model download, and the first permission prompt.
  // Once the microphone has worked this session, starting again passes through the same phases
  // in a moment, and naming them would flash text beside the button on every Start.
  const settingUp =
    snapshot.input.phase === 'loading' ||
    (snapshot.input.phase === 'starting' &&
      (source !== 'microphone' || !snapshot.microphoneVerified));
  const status =
    snapshot.input.phase === 'loading'
      ? comparing
        ? 'Preparing both speech models…'
        : `Downloading speech model…${progress === undefined ? '' : ` ${Math.round(progress * 100)}%`}`
      : settingUp
        ? source === 'tab'
          ? 'Choose a tab and share its audio.'
          : source === 'clip'
            ? 'Preparing clip…'
            : 'Allow microphone access in your browser.'
        : undefined;
  return (
    <>
      <GalleryDemoCapture>
        <div className="gallery-capture-controls gallery-capture-action">
          <p id={statusId} role="status" className={status ? undefined : 'gallery-visually-hidden'}>
            {status ?? (recording ? 'Listening locally' : `${sources[source]} off`)}
          </p>
          <GalleryMicrophoneIndicator
            recording={recording}
            level={shownLevel}
            source={sources[source]}
          />
          {mode === 'single-source' && (
            <>
              <SourcePicker
                value={source}
                automatic={startOnSelect}
                disabled={disabled || preparing || recording}
                onChoose={(next, automatic) => {
                  setMediaError('');
                  if (next === 'clip') {
                    startClip.current = automatic;
                    chooser.current?.click();
                    return;
                  }
                  setClip(undefined);
                  setSource(next);
                  if (automatic) start(next);
                }}
              />
              <input
                hidden
                type="file"
                accept="audio/*,video/*"
                aria-label="Choose audio or video clip"
                ref={chooser}
                onChange={event => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (!file || disabled || preparing || recording) return;
                  const selected = { file, position: 0 };
                  setClip(selected);
                  setSource('clip');
                  if (startClip.current) start('clip', selected);
                }}
              />
            </>
          )}
          <CaptureButton
            className="gallery-capture-toggle"
            secondary={preparing || recording}
            disabled={disabled}
            aria-describedby={statusId}
            // The button shows the short verb; its accessible name says what starts and pauses.
            aria-label={
              preparing
                ? undefined
                : recording
                  ? 'Pause listening'
                  : source === 'clip'
                    ? 'Play clip'
                    : label
            }
            onClick={toggle}
          >
            {preparing
              ? 'Cancel'
              : recording
                ? 'Pause'
                : source === 'clip'
                  ? 'Play'
                  : label !== 'Start listening'
                    ? label
                    : failure
                      ? 'Try again'
                      : 'Start'}
          </CaptureButton>
          {clip && <span className="gallery-clip-name">{clip.file.name}</span>}
        </div>
      </GalleryDemoCapture>
      {children}
      {errorHelp ??
        (failure && (
          <p role="alert">
            {failure}{' '}
            {snapshot.blocked
              ? 'Reload this page before trying again.'
              : 'Try downloading or starting again.'}
          </p>
        ))}
    </>
  );
};
