import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useObservableLatest } from '@katakit/react';
import { of } from 'rxjs';
import { Button } from '../ui/controls';
import { WordRushSettings, roundSettingsLabel } from '../WordRushSettings';
import type { WordRushRound } from './round';
import type { RoundContent, RoundSettings } from './plugin';
import type {
  TranscriptionSegment,
  ProvisionalTranscriptionSegment,
} from '@katakit/transcript-ingestion';
import { Countdown } from './Countdown';
import '../style.css';

const emptyContent$ = of<RoundContent | null>(null);
const emptyTranscript$ = of<readonly TranscriptionSegment[]>([]);
const emptyProvisional$ = of<ProvisionalTranscriptionSegment | null>(null);
const idleJudge$ = of({ busy: false, feedback: '' });

export const WordRushView = ({
  round,
  settings,
  locked,
  onConfigure,
  action,
  microphone,
  connection,
  settingsControls,
}: {
  round: WordRushRound | null;
  settings: RoundSettings;
  locked: boolean;
  onConfigure: (settings: RoundSettings) => void;
  action: ReactNode;
  microphone?: ReactNode;
  connection: ReactNode;
  settingsControls?: ReactNode;
}) => {
  const game = useObservableLatest(round?.content$ ?? emptyContent$);
  const judge = useObservableLatest(round?.judge$ ?? idleJudge$);
  const segments = useObservableLatest(round?.collectedTranscriptionSegments$ ?? emptyTranscript$);
  const provisional = useObservableLatest(
    round?.provisionalTranscriptionSegment$ ?? emptyProvisional$
  )?.text;
  const notes = game?.notes ?? [];
  const liveTranscript = useRef<HTMLDivElement>(null);
  const completed = segments.map(segment => segment.text).join(' ');
  useLayoutEffect(() => {
    if (liveTranscript.current)
      liveTranscript.current.scrollLeft = liveTranscript.current.scrollWidth;
  }, [completed, provisional]);
  const feedback = judge.busy
    ? 'Checking your latest answers…'
    : game?.phase === 'finishing'
      ? 'Finishing the last words…'
      : game?.phase === 'finished'
        ? `Round complete. ${notes.length} ${notes.length === 1 ? 'answer' : 'answers'} collected.`
        : judge.feedback;

  return (
    <section className="word-rush" aria-label="Word rush game">
      <div className="word-rush-layout">
        <div className="word-rush-game">
          <div className="word-rush-game-header" data-in-round={!!game}>
            {game && (
              <div className="word-rush-header-start">
                <div className="word-rush-score">
                  <span>Score</span>
                  <strong aria-live="polite">{notes.length}</strong>
                </div>
                {game.phase === 'finished' && (
                  <div className="word-rush-round-controls">{action}</div>
                )}
              </div>
            )}
            {!game && (
              <span className="word-rush-settings-summary">
                {roundSettingsLabel(settings.category, settings.seconds)}
              </span>
            )}
            {game && <Countdown game={game} seconds={game.seconds} />}
            <WordRushSettings
              category={settings.category}
              seconds={settings.seconds}
              disabled={locked}
              onApply={(category, seconds) => onConfigure({ category, seconds })}
            >
              {settingsControls}
            </WordRushSettings>
          </div>
          <div className="word-rush-play-area">
            <div className="word-rush-board" data-idle={!game} aria-label="Collected answers">
              <h2 id="word-rush-prompt">{game?.challenge.prompt ?? 'How many can you name?'}</h2>
              {!game && (
                <p className="word-rush-idle-instruction">Start the round to reveal the category</p>
              )}
              {feedback && (
                <p className="word-rush-feedback" role="status" aria-live="polite">
                  {feedback}
                </p>
              )}
              {!notes.length && (
                <div className="word-rush-empty">
                  {!game && <div className="word-rush-start-control">{action}</div>}
                  {game && (
                    <p>
                      {game.phase === 'running' && (
                        <>
                          Listening...
                          <br />
                        </>
                      )}
                      Your answers will appear here.
                    </p>
                  )}
                </div>
              )}
              <ol className="word-rush-notes" aria-live="polite" aria-relevant="additions removals">
                {notes.map((note, i) => (
                  <li key={note.id} className="word-rush-note" data-color={i % 4}>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${note.text}`}
                      className="word-rush-note-remove"
                      onClick={() => round?.game.remove(note.id)}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <path d="m6 6 12 12M6 18 18 6" />
                      </svg>
                    </Button>
                    <p title={`Heard: ${note.evidence}`}>{note.text}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
          {connection}
          <div className="word-rush-live-strip">
            <div className="word-rush-transcript-action">
              {game && game.phase !== 'finished' ? (
                action
              ) : (
                <button
                  type="button"
                  className={`word-rush-mic-stop${microphone ? '' : ' word-rush-mic-stop--fallback'}`}
                  aria-label="Microphone off"
                  title="Microphone off"
                  disabled
                >
                  {microphone ?? (
                    <svg
                      viewBox="0 0 24 24"
                      width="18"
                      height="18"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path d="M9 9v2a3 3 0 0 0 5.12 2.12M15 9.34V5a3 3 0 0 0-5.93-.65M5 10a7 7 0 0 0 12 4.9M19 10a7 7 0 0 1-.62 2.9M12 17v5m-4 0h8M2 2l20 20" />
                    </svg>
                  )}
                </button>
              )}
            </div>
            <div
              ref={liveTranscript}
              className="word-rush-live-transcript"
              role="log"
              aria-label="Live transcript"
              aria-live="off"
            >
              {completed}
              {provisional && <em> {provisional}</em>}
            </div>
          </div>
        </div>
        <aside className="word-rush-transcript" aria-label="Transcript">
          <h2>Transcript</h2>
          <div
            className="word-rush-transcript-entries"
            role="region"
            aria-label="Round transcript"
            tabIndex={0}
            aria-live="polite"
            aria-relevant="additions text"
          >
            {!provisional && !segments.length && (
              <p className="word-rush-transcript-empty">Your words will appear here.</p>
            )}
            {provisional && (
              <article
                className="word-rush-transcript-entry"
                data-interim="true"
                aria-label="In progress"
              >
                <span className="word-rush-transcript-index" aria-hidden="true">
                  ··
                </span>
                <p>{provisional}</p>
              </article>
            )}
            {segments.toReversed().map((segment, index) => (
              <article
                className="word-rush-transcript-entry"
                key={segment.id}
                aria-label={`Entry ${segments.length - index}`}
              >
                <span className="word-rush-transcript-index" aria-hidden="true">
                  {String(segments.length - index).padStart(2, '0')}
                </span>
                <p>{segment.text}</p>
              </article>
            ))}
          </div>
        </aside>
      </div>
    </section>
  );
};
