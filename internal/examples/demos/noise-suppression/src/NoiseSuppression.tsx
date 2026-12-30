import { useEffect, useRef, useState, memo, type ReactNode } from 'react';
import { createInputs, mixer } from './audio';
import { compare, rate, seconds, tracks, type Signals, type Track } from './comparison';
import sample from './speech.mp3';
import cafe from './cafe.mp3';
import music from './music.mp3';
import voices from './voices.mp3';
import styles from './comparison.module.css';

const sources = ['sample', 'clip', 'microphone', 'tab'] as const;
const labelsBySource = {
  sample: 'Sample clip',
  clip: 'Local file',
  microphone: 'Microphone',
  tab: 'Tab audio',
};
const samples = [
  { name: 'Speech with fan noise and clicks', url: sample },
  { name: 'Café chatter and clinking cups', url: cafe },
  { name: 'Speech with background music', url: music },
  { name: 'Competing voices', url: voices },
];
type Source = (typeof sources)[number];
const labels = ['Captured audio', 'RNNoise output', 'Difference'];
const clock = (s: number) => `0:${s.toFixed(1).padStart(4, '0')}`;
const Wave = memo(({ samples }: { samples?: Float32Array }) => {
  let path = '';
  if (samples) {
    for (let i = 0; i < 300; i++) {
      let peak = 0;
      for (
        let j = Math.floor((i * samples.length) / 300);
        j < ((i + 1) * samples.length) / 300;
        j++
      )
        peak = Math.max(peak, Math.abs(samples[j]!));
      const height = Math.min(45, Math.max(0.65, Math.sqrt(peak) * 60));
      path += `M${i * 3 + 1} ${48 - height}v${height * 2}`;
    }
  }
  return (
    <svg viewBox="0 0 900 96" preserveAspectRatio="none" aria-hidden="true">
      <path stroke="currentColor" strokeWidth="2" d={path || 'M0 48H900'} />
    </svg>
  );
});

type Phase = 'idle' | 'loading' | 'recording' | 'ready' | 'playing' | 'error';
const createOutput = () => {
  const context = new AudioContext({ sampleRate: rate });
  return { context, ...mixer(context) };
};

export const NoiseSuppression = ({
  inputs,
  picker,
  renderPlayback,
  embedded,
}: {
  inputs?: ReturnType<typeof createInputs>;
  picker?: (source: Source, choose: (source: Source) => void) => ReactNode;
  renderPlayback?: (action: {
    label: 'Play' | 'Pause';
    disabled: boolean;
    onClick: () => void;
    className: string;
    icon: ReactNode;
  }) => ReactNode;
  embedded?: boolean;
}) => {
  const [owner] = useState(() => inputs ?? createInputs());
  const { capture } = owner;
  const [example, setExample] = useState(0);
  const [source, setSource] = useState<Source>('sample');
  const [phase, setPhase] = useState<Phase>('loading');
  const [track, setTrack] = useState<Track>('Original');
  const [audio, setAudio] = useState<Signals>();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [position, setPosition] = useState(0);
  const [monitor, setMonitor] = useState(false);
  const [loop, setLoop] = useState(false);
  const [suppression, setSuppression] = useState<boolean>();
  const output = useRef<ReturnType<typeof createOutput> | null>(null);
  const job = useRef<AbortController | null>(null);
  const stopCapture = useRef<(() => void) | null>(null);
  const origin = useRef(0);
  const file = useRef<HTMLInputElement>(null);
  const live = source === 'microphone' || source === 'tab';
  const recording = phase === 'recording';
  const playing = phase === 'playing';
  const duration = audio ? audio.Original.length / rate : 0;
  const playable = !!audio && !recording;
  const reset = () => {
    job.current?.abort();
    output.current?.stop();
    stopCapture.current = null;
    setPosition(0);
    setAudio(undefined);
    setMonitor(false);
    setSuppression(undefined);
    setError('');
    setPhase('idle');
  };
  const load = async (kind: Source, clip?: File, index = example) => {
    reset();
    setSource(kind);
    const selected = samples[index]!;
    setName(clip?.name ?? (kind === 'sample' ? selected.name : labelsBySource[kind]));
    const controller = new AbortController();
    job.current = controller;
    const { signal } = controller;
    setPhase('loading');
    let input: Awaited<ReturnType<typeof capture>> | undefined;
    try {
      let result: Signals;
      if (kind === 'microphone' || kind === 'tab') {
        const player = (output.current ??= createOutput());
        player.select();
        [input] = await Promise.all([
          capture(player.context, kind === 'tab', signal),
          player.context.resume(),
        ]);
        signal.throwIfAborted();
        stopCapture.current = input.stop;
        setSuppression(input.suppression);
        setPhase('recording');
        const preview: Signals = {
          Original: new Float32Array(rate * seconds),
          Processed: new Float32Array(rate * seconds),
          Removed: new Float32Array(rate * seconds),
        };
        result = await compare(kind, input.stream, signal, (part, offset) => {
          if (signal.aborted) return;
          player.play(part, 0, true);
          for (const key of tracks) preview[key].set(part[key], offset);
          if (offset % 9600 === 0) {
            setPosition(offset / rate);
            setAudio({
              ...preview,
              Original: preview.Original.subarray(0),
              Processed: preview.Processed.subarray(0),
              Removed: preview.Removed.subarray(0),
            });
          }
        });
      } else {
        const decoded = await owner.decodeClip(clip ?? selected.url, signal);
        if (clip && decoded.duration > seconds) setName(`${clip.name} (first ${seconds} seconds)`);
        result = await compare(kind, decoded.stream, signal);
      }
      signal.throwIfAborted();
      setAudio(result);
      setPosition(0);
      setPhase('ready');
    } catch (error_) {
      if (signal.aborted) return;
      owner.stopCapture();
      setAudio(undefined);
      setError(error_ instanceof Error ? error_.message : 'Could not process this audio.');
      setPhase('error');
    } finally {
      input?.stop();
      if (!signal.aborted) {
        stopCapture.current = null;
        output.current?.stop();
        setMonitor(false);
      }
    }
  };
  useEffect(() => {
    void load('sample');
    const close = () => {
      job.current?.abort();
      void output.current?.context.close();
      output.current = null;
    };
    window.addEventListener('pagehide', close);
    return () => {
      window.removeEventListener('pagehide', close);
      close();
    };
  }, []);

  useEffect(() => {
    if (!playing || !audio) return;
    const player = output.current!;
    let frame: number;
    const tick = () => {
      const time = player.context.currentTime - origin.current;
      if (time >= duration) {
        if (!loop) {
          setPosition(duration);
          setPhase('ready');
          return;
        }
        origin.current = player.play(audio);
      }
      setPosition(player.context.currentTime - origin.current);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, loop, audio, duration]);

  const seek = (to: number) => {
    setPosition(to);
    if (playing && output.current && audio) {
      output.current.stop();
      origin.current = output.current.play(audio, to);
    }
  };
  const toggle = async () => {
    if (!playable) return;
    if (playing) {
      output.current?.stop();
      setPhase('ready');
      return;
    }
    const current = job.current;
    try {
      const player = (output.current ??= createOutput());
      await player.context.resume();
      if (current?.signal.aborted) return;
      player.stop();
      player.select(track);
      origin.current = player.play(audio, position >= duration ? 0 : position);
      setPhase('playing');
    } catch {
      setError('Playback unavailable. Check your audio device and try again.');
    }
  };
  const choose = (kind: Source) => {
    if (kind === 'clip') file.current?.click();
    else void load(kind);
  };
  const playbackIcon = (
    <svg aria-hidden="true" viewBox="0 0 20 20">
      <path fill="currentColor" d={playing ? 'M4 3h4v14H4zm8 0h4v14h-4z' : 'M5 2l13 8-13 8z'} />
    </svg>
  );
  const playbackLabel = playing ? 'Pause' : 'Play';
  return (
    <section className={styles.demo} data-embedded={embedded}>
      {!embedded && (
        <>
          <h1>Noise suppression</h1>
          <p>Play a clip and switch tracks to hear what RNNoise changes.</p>
        </>
      )}
      {picker ? (
        picker(source, choose)
      ) : (
        <div className={styles.sources} role="group" aria-label="Audio source">
          {sources.map(kind => (
            <button
              key={kind}
              aria-pressed={kind === source}
              disabled={recording && kind === source}
              onClick={() => choose(kind)}
            >
              {labelsBySource[kind]}
            </button>
          ))}
        </div>
      )}
      <input
        hidden
        ref={file}
        type="file"
        accept="audio/*,video/*"
        onChange={e => {
          const chosen = e.target.files?.[0];
          if (chosen) void load('clip', chosen);
          e.target.value = '';
        }}
      />
      <div className={styles.workbench}>
        <div className={styles.top}>
          {source === 'sample' ? (
            <select
              aria-label="Sample environment"
              value={example}
              onChange={e => {
                const index = Number(e.target.value);
                setExample(index);
                void load('sample', undefined, index);
              }}
            >
              {samples.map(({ name }, index) => (
                <option key={name} value={index}>
                  {name}
                </option>
              ))}
            </select>
          ) : (
            <strong>{name}</strong>
          )}
          <span role="status">
            {phase === 'loading'
              ? live
                ? 'Waiting for permission…'
                : 'Preparing audio…'
              : recording
                ? `Recording up to ${seconds}s`
                : playable
                  ? `${rate / 1000} kHz / Mono`
                  : ''}
          </span>
        </div>
        {error && (
          <p role="alert">
            {error} <button onClick={() => choose(source)}>Try again</button>
          </p>
        )}
        <div role="group" aria-label="Listen to">
          {tracks.map((key, index) => (
            <button
              className={styles.row}
              aria-pressed={key === track}
              key={key}
              onClick={() => {
                setTrack(key);
                if (playing || monitor) output.current?.select(key);
              }}
            >
              <span className={styles.label}>
                <span className={styles.radio} />
                <span>
                  {key}
                  <small>{labels[index]}</small>
                </span>
              </span>
              <span className={styles.wave}>
                <Wave samples={audio?.[key]} />
                {!!duration && <i style={{ left: `${(100 * position) / duration}%` }} />}
              </span>
            </button>
          ))}
        </div>
        <div className={styles.transport}>
          {recording || (live && phase === 'loading') ? (
            <button
              className={styles.primary}
              onClick={() => (recording ? stopCapture.current?.() : reset())}
            >
              {recording ? 'Stop' : 'Cancel'}
            </button>
          ) : renderPlayback ? (
            <div className={styles.playback}>
              {renderPlayback({
                label: playbackLabel,
                onClick: toggle,
                disabled: !playable,
                className: styles.primary!,
                icon: playbackIcon,
              })}
            </div>
          ) : (
            <button className={styles.primary} disabled={!playable} onClick={toggle}>
              {playbackIcon}
              {playbackLabel}
            </button>
          )}
          <span>{clock(position)}</span>
          <input
            aria-label="Playback position"
            type="range"
            min="0"
            max={duration || 1}
            step="0.01"
            disabled={!playable}
            value={position}
            onChange={e => seek(e.target.valueAsNumber)}
          />
          <span>{clock(duration)}</span>
          {recording ? (
            <label>
              <input
                type="checkbox"
                checked={monitor}
                onChange={e => {
                  setMonitor(e.target.checked);
                  output.current?.select(e.target.checked ? track : undefined);
                }}
              />
              Monitor
            </label>
          ) : (
            <label>
              <input type="checkbox" checked={loop} onChange={e => setLoop(e.target.checked)} />
              Loop
            </label>
          )}
        </div>
      </div>
      {recording && <p>Use headphones before enabling live monitoring. Stop to replay.</p>}
      {source === 'microphone' && (
        <p>
          Browser suppression: {suppression === undefined ? 'unknown' : suppression ? 'on' : 'off'}.
        </p>
      )}
    </section>
  );
};
