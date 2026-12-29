import { use, useEffect, useRef, useState, type ReactNode } from 'react';
import { useObservableLatest } from '@katakit/react';
import { SelectField } from '../ui/controls';
import { useBingoKatakit } from './useBingoKatakit';
import { TranscriptColumn } from '../ui/TranscriptColumn';
import './style.css';
import { useTranscriberListeners } from '@katakit/transcription/react';
import { BingoPlugin } from './plugin';
import { BingoWordListId, wordLists, drawBingoWordList } from './wordLists';
import { TranscriberContext } from './TranscriberContext';

export const Bingo = ({
  controls,
  showIntroduction = true,
  onWordListChange,
}: {
  controls?: ReactNode;
  /** Embedded hosts can supply their own page header. */
  showIntroduction?: boolean;
  /** The input owner can stop and drain capture before dealing the next card. */
  onWordListChange?: () => void;
}) => {
  const [wordList, setWordList] = useState<{ id: BingoWordListId; squares: string[] }>({
    id: wordLists[0].id,
    squares: drawBingoWordList(wordLists[0].id),
  });
  const changingWordList = useRef(false);
  const [wordListBusy, setWordListBusy] = useState(false);
  const [wordListError, setWordListError] = useState<string>();

  return (
    <BingoKatakitWrapper
      key={wordList.id}
      squares={wordList.squares}
      controls={controls}
      showIntroduction={showIntroduction}
      wordListPicker={
        <>
          <WordListPicker
            value={wordList.id}
            disabled={wordListBusy}
            onChange={async id => {
              if (changingWordList.current) return;
              changingWordList.current = true;
              setWordListBusy(true);
              try {
                await onWordListChange?.();
                setWordList({ id, squares: drawBingoWordList(id) });
                setWordListError(undefined);
              } catch (error) {
                setWordListError(error instanceof Error ? error.message : String(error));
              } finally {
                changingWordList.current = false;
                setWordListBusy(false);
              }
            }}
          />
          {wordListError && <p role="alert">Could not change word list: {wordListError}</p>}
        </>
      }
    />
  );
};

const BingoKatakitWrapper = ({
  squares,
  controls,
  showIntroduction,
  wordListPicker,
}: {
  squares: string[];
  controls?: ReactNode;
  showIntroduction?: boolean;
  wordListPicker: ReactNode;
}) => {
  const bingoKatakit = useBingoKatakit(squares);

  if (!bingoKatakit) return null;

  return (
    <BingoBody
      bingoKatakit={bingoKatakit}
      controls={controls}
      showIntroduction={showIntroduction}
      wordListPicker={wordListPicker}
    />
  );
};

const WordListPicker = ({
  value,
  onChange,
  disabled,
}: {
  value: BingoWordListId;
  onChange: (next: BingoWordListId) => void | Promise<void>;
  disabled: boolean;
}) => {
  return (
    <div className="bingo-word-list-picker">
      <SelectField
        id="bingo-word-list"
        label="Word list"
        value={value}
        disabled={disabled}
        onChange={event => {
          const wordList = event.target.value as BingoWordListId;
          if (wordList === value) return;
          void onChange(wordList);
        }}
      >
        {wordLists.map(wordList => (
          <option key={wordList.id} value={wordList.id}>
            {wordList.label}
          </option>
        ))}
      </SelectField>
    </div>
  );
};

const BingoBody = ({
  bingoKatakit,
  controls,
  showIntroduction,
  wordListPicker,
}: {
  bingoKatakit: NonNullable<ReturnType<typeof useBingoKatakit>>;
  controls?: ReactNode;
  showIntroduction?: boolean;
  wordListPicker: ReactNode;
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

  if (!squares || !marked) return null;

  const markedCount = Object.values(marked).filter(Boolean).length;

  return (
    <section
      className="browser-bingo"
      aria-labelledby={showIntroduction ? 'bingo-title' : undefined}
      aria-label={showIntroduction ? undefined : 'Conversation bingo'}
    >
      {showIntroduction && (
        <header className="bingo-intro">
          <div>
            <h1 id="bingo-title">Conversation bingo</h1>
            <p>Say it in the conversation. See it on the card. Five in a row wins!</p>
          </div>
        </header>
      )}
      <div className="bingo-layout">
        <section className="bingo-game" aria-label="Bingo card">
          <div className="bingo-score">
            <strong>
              {winningLines.length ? 'Bingo!' : `${markedCount} of ${squares.length} squares`}
            </strong>
            {winningLines.length > 0 && (
              <span>
                {`${winningLines.length} line${winningLines.length === 1 ? '' : 's'} complete`}
              </span>
            )}
            {wordListPicker}
          </div>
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
        <aside className="bingo-controls" aria-label="Bingo transcript and controls">
          {controls}
          <TranscriptColumn
            completed={completed}
            current={current ?? undefined}
            provisional={provisional?.text}
          />
        </aside>
      </div>
    </section>
  );
};
