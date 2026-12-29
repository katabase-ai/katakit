import { Suspense, use, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useObservableLatest } from '@katakit/react';
import { TranscriptColumn } from '../ui/TranscriptColumn';
import { useBingoKatakit } from './useBingoKatakit';
import './style.css';
import { useTranscriberListeners } from '@katakit/transcription/react';
import { BingoPlugin } from './plugin';
import { BingoWordListId, wordLists, drawBingoWordList } from './wordLists';
import { TranscriberContext } from './TranscriberContext';

type BingoAction = {
  kind: 'start' | 'capture';
  label: string;
  secondary?: boolean;
  disabled?: boolean;
  onClick: () => void;
};

type BingoCapture = {
  phase: 'idle' | 'loading' | 'ready' | 'starting' | 'running' | 'stopping' | 'error' | 'disposed';
  busy?: boolean;
  error?: string;
  start: () => void;
  pause: () => void;
  cancel?: () => void;
};

export const Bingo = ({
  renderAction,
  capture,
  showIntroduction = true,
  onWordListChange,
}: {
  renderAction?: (action: BingoAction) => ReactNode;
  /** The input owner supplies capture state and commands; the game owns only its round. */
  capture: BingoCapture;
  /** Embedded hosts can supply their own page header. */
  showIntroduction?: boolean;
  /** The input owner can stop and drain capture before dealing the next card. */
  onWordListChange?: () => void | Promise<void>;
}) => {
  const [wordList, setWordList] = useState<BingoWordListId>(wordLists[0].id);
  const [round, setRound] = useState<{ id: BingoWordListId; squares: string[] }>();
  const [transcriptContainer, setTranscriptContainer] = useState<HTMLDivElement | null>(null);
  const [playRequested, setPlayRequested] = useState(false);
  const changingWordList = useRef(false);
  const settings = useRef<HTMLDetailsElement>(null);
  const [wordListBusy, setWordListBusy] = useState(false);
  const [wordListError, setWordListError] = useState<string>();
  const closeSettings = () => {
    if (!settings.current) return;
    settings.current.open = false;
    settings.current.querySelector('summary')?.focus();
  };

  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      if (settings.current?.open && !settings.current.contains(event.target as Node)) {
        settings.current.open = false;
      }
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, []);

  // A card is dealt only after the visitor's Play has obtained live capture.
  useEffect(() => {
    if (!playRequested || capture.phase !== 'running') return;
    setRound(previous => previous ?? { id: wordList, squares: drawBingoWordList(wordList) });
    setPlayRequested(false);
  }, [playRequested, capture.phase, wordList]);

  const preparing = capture.phase === 'loading' || capture.phase === 'starting';
  const playing = capture.phase === 'running';
  const preparingAction = capture.cancel
    ? {
        label: 'Cancel',
        secondary: true,
        onClick: () => {
          setPlayRequested(false);
          capture.cancel?.();
        },
      }
    : { label: 'Preparing…', disabled: true, onClick: () => {} };
  const startAction: BingoAction =
    playRequested && (preparing || playing)
      ? {
          kind: 'start',
          ...(playing
            ? { label: 'Preparing…', disabled: true, onClick: () => {} }
            : preparingAction),
        }
      : {
          kind: 'start',
          label: 'Play',
          disabled: capture.busy || wordListBusy,
          onClick: () => {
            setPlayRequested(true);
            capture.start();
          },
        };
  const captureAction: BingoAction = preparing
    ? { kind: 'capture', ...preparingAction }
    : playing
      ? {
          kind: 'capture',
          label: 'Pause',
          secondary: true,
          disabled: wordListBusy,
          onClick: capture.pause,
        }
      : {
          kind: 'capture',
          label: 'Resume',
          disabled: capture.busy || wordListBusy,
          onClick: capture.start,
        };
  const renderButton = (action: BingoAction) =>
    renderAction ? (
      renderAction(action)
    ) : (
      <button
        type="button"
        className={
          action.kind === 'start'
            ? 'bingo-play'
            : `bingo-capture-button${action.secondary ? ' bingo-capture-button--secondary' : ''}`
        }
        disabled={action.disabled}
        onClick={action.onClick}
      >
        {action.label}
      </button>
    );

  const gameChrome = (
    <>
      {showIntroduction && (
        <header className="bingo-intro">
          <h1 id="bingo-title">Conversation bingo</h1>
          <p>Say it in the conversation. See it on the card. Five in a row wins!</p>
        </header>
      )}
      <div className="bingo-game-controls" role="group" aria-label="Game controls">
        {round && <div className="bingo-capture-control">{renderButton(captureAction)}</div>}
        <details
          ref={settings}
          className="bingo-settings"
          onKeyDown={event => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            closeSettings();
          }}
        >
          <summary title="Settings">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            <span className="bingo-settings-label">Settings</span>
          </summary>
          <div className="bingo-settings-menu" role="group" aria-label="Word list">
            <WordListChoices
              value={wordList}
              disabled={wordListBusy || (preparing && !capture.cancel)}
              onCurrentChoice={closeSettings}
              onChange={async id => {
                if (changingWordList.current) return;
                changingWordList.current = true;
                setWordListBusy(true);
                try {
                  await onWordListChange?.();
                  setPlayRequested(false);
                  setRound(undefined);
                  setWordList(id);
                  setWordListError(undefined);
                  closeSettings();
                } catch (error) {
                  setWordListError(error instanceof Error ? error.message : String(error));
                } finally {
                  changingWordList.current = false;
                  setWordListBusy(false);
                }
              }}
            />
            {wordListError && <p role="alert">Could not change word list: {wordListError}</p>}
          </div>
        </details>
      </div>
      {capture.phase === 'loading' && (
        <p role="status" className="bingo-feedback">
          Downloading speech model…
        </p>
      )}
      {capture.phase === 'starting' && (
        <p role="status" className="bingo-feedback">
          Allow microphone access to play…
        </p>
      )}
      {capture.error && (
        <p role="alert" className="bingo-feedback">
          {capture.error}
        </p>
      )}
      <div className="bingo-game-info" aria-hidden="true" />
    </>
  );

  return (
    <div className="bingo-container">
      <div className="bingo-layout">
        <GameShell chrome={gameChrome} showIntroduction={showIntroduction}>
          {round ? (
            <Suspense fallback={<EmptyRoundContent transcriptContainer={transcriptContainer} />}>
              <BingoKatakitWrapper
                key={round.id}
                squares={round.squares}
                transcriptContainer={transcriptContainer}
              />
            </Suspense>
          ) : (
            <EmptyRoundContent
              transcriptContainer={transcriptContainer}
              startControl={renderButton(startAction)}
            />
          )}
        </GameShell>
        <div ref={setTranscriptContainer} className="bingo-transcript-pane" />
      </div>
    </div>
  );
};

const GameShell = ({
  chrome,
  showIntroduction,
  children,
}: {
  chrome: ReactNode;
  showIntroduction: boolean;
  children: ReactNode;
}) => (
  <section
    className="browser-bingo"
    aria-labelledby={showIntroduction ? 'bingo-title' : undefined}
    aria-label={showIntroduction ? undefined : 'Conversation bingo'}
  >
    {chrome}
    {children}
  </section>
);

const EmptyRoundContent = ({
  transcriptContainer,
  startControl,
}: {
  transcriptContainer: HTMLDivElement | null;
  startControl?: ReactNode;
}) => (
  <>
    <div className="bingo-board bingo-board--empty">
      <div className="bingo-grid" aria-hidden="true" />
      <div className="bingo-empty-board">
        {startControl && <div className="bingo-start-control">{startControl}</div>}
      </div>
    </div>
    <LiveTranscript completed="" />
    {transcriptContainer && createPortal(<TranscriptColumn completed={[]} />, transcriptContainer)}
  </>
);

const BingoKatakitWrapper = ({
  squares,
  transcriptContainer,
}: {
  squares: string[];
  transcriptContainer: HTMLDivElement | null;
}) => {
  const bingoKatakit = useBingoKatakit(squares);

  if (!bingoKatakit) {
    return <EmptyRoundContent transcriptContainer={transcriptContainer} />;
  }

  return <BingoBody bingoKatakit={bingoKatakit} transcriptContainer={transcriptContainer} />;
};

const WordListChoices = ({
  value,
  onChange,
  onCurrentChoice,
  disabled,
}: {
  value: BingoWordListId;
  onChange: (next: BingoWordListId) => void | Promise<void>;
  onCurrentChoice: () => void;
  disabled: boolean;
}) => {
  return wordLists.map(wordList => (
    <button
      key={wordList.id}
      type="button"
      className="bingo-word-list-choice"
      aria-pressed={value === wordList.id}
      disabled={disabled}
      onClick={() => {
        if (wordList.id === value) onCurrentChoice();
        else void onChange(wordList.id);
      }}
    >
      {wordList.label}
      {value === wordList.id && <span aria-hidden="true">✓</span>}
    </button>
  ));
};

const BingoBody = ({
  bingoKatakit,
  transcriptContainer,
}: {
  bingoKatakit: NonNullable<ReturnType<typeof useBingoKatakit>>;
  transcriptContainer: HTMLDivElement | null;
}) => {
  const { board, transcript } = bingoKatakit;
  const squares = useObservableLatest(board.squares$);
  const marked = useObservableLatest(board.marked$);
  const winningLines = useObservableLatest(board.winningLanes$);
  const completed = useObservableLatest(transcript.collectedConversationTurns$);
  const current = useObservableLatest(transcript.pendingConversationTurn$);
  const provisional = useObservableLatest(transcript.provisionalTranscriptionSegment$);

  const transcriber = use(TranscriberContext);
  useEffect(() => {
    // A replacement recognizer cannot deliver the old one's pending silence boundary.
    if (!transcriber.emitter) return;
    bingoKatakit.completeTurn();
    if (transcript.provisionalTranscriptionSegment$.get()?.text)
      bingoKatakit.updateProvisionalTranscriptionSegment({ text: '' });
  }, [bingoKatakit, transcript, transcriber.emitter]);
  useTranscriberListeners(transcriber, {
    segment: bingoKatakit.ingestTranscriptionSegment,
    turnEnd: bingoKatakit.completeTurn,
    provisionalSegment: bingoKatakit.updateProvisionalTranscriptionSegment,
  });

  if (!squares || !marked) {
    return <EmptyRoundContent transcriptContainer={transcriptContainer} />;
  }

  return (
    <>
      <div className="bingo-board">
        <section aria-label="Bingo card">
          <div
            className="bingo-grid"
            role="group"
            aria-label="Click squares to mark or correct them"
          >
            {squares.map((phrase, index) => (
              <button
                className="bingo-square"
                key={index}
                type="button"
                data-marked={marked[index]}
                aria-pressed={marked[index]}
                onClick={() => {
                  bingoKatakit.katakit.getMethods(BingoPlugin).changeSquare(index, !marked[index]);
                }}
              >
                {phrase}
              </button>
            ))}
          </div>
        </section>
        {winningLines.length > 0 && (
          <p role="status">Bingo! {winningLines.length} lines complete.</p>
        )}
      </div>
      <LiveTranscript
        completed={completed.map(turn => turn.text).join(' ')}
        current={current?.text}
        provisional={provisional?.text}
      />
      {transcriptContainer &&
        createPortal(
          <TranscriptColumn
            completed={completed}
            current={current ?? undefined}
            provisional={provisional?.text}
          />,
          transcriptContainer
        )}
    </>
  );
};

const LiveTranscript = ({
  completed,
  current,
  provisional,
}: {
  completed: string;
  current?: string;
  provisional?: string;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollLeft = ref.current.scrollWidth;
  }, [completed, current, provisional]);
  return (
    <div
      ref={ref}
      className="bingo-live-transcript"
      role="log"
      aria-label="Live transcript"
      aria-live="off"
    >
      {[completed, current].filter(Boolean).join(' ')}
      {provisional && <em> {provisional}</em>}
    </div>
  );
};
