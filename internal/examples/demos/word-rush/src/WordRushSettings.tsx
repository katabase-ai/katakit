import { useEffect, useRef, useState, type ReactNode } from 'react';
import { challengeCategories } from './challenges';
import { Button, SelectField } from './ui/controls';

type WordRushSettingsProps = {
  category: string;
  seconds: number | null;
  disabled: boolean;
  onApply: (category: string, seconds: number | null) => void;
  children?: ReactNode;
};

const durationLabel = (seconds: number | null) =>
  seconds === null ? 'Unlimited' : seconds % 60 === 0 ? `${seconds / 60} min` : `${seconds} sec`;

export const roundSettingsLabel = (category: string, seconds: number | null) =>
  `${challengeCategories.find(item => item.id === category)?.title ?? 'All categories'} · ${durationLabel(seconds)}`;

export const WordRushSettings = ({
  category,
  seconds,
  disabled,
  onApply,
  children,
}: WordRushSettingsProps) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draftCategory, setDraftCategory] = useState(category);
  const [draftSeconds, setDraftSeconds] = useState(seconds);

  useEffect(() => {
    if (disabled) dialog.current?.close();
  }, [disabled]);

  return (
    <>
      <Button
        variant="border"
        className="word-rush-settings-trigger"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-controls="word-rush-settings-dialog"
        aria-label="Game settings"
        title="Game settings"
        onClick={() => {
          setDraftCategory(category);
          setDraftSeconds(seconds);
          dialog.current?.showModal();
        }}
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M10 2h4l.5 2.2a8 8 0 0 1 1.7 1l2.2-.7 2 3.5-1.7 1.5a8 8 0 0 1 0 2l1.7 1.5-2 3.5-2.2-.7a8 8 0 0 1-1.7 1L14 20h-4l-.5-2.2a8 8 0 0 1-1.7-1l-2.2.7-2-3.5 1.7-1.5a8 8 0 0 1 0-2L3.6 9l2-3.5 2.2.7a8 8 0 0 1 1.7-1L10 2Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </Button>
      <dialog
        ref={dialog}
        id="word-rush-settings-dialog"
        className="word-rush-settings-dialog"
        aria-labelledby="word-rush-settings-title"
        aria-describedby="word-rush-settings-description"
      >
        <form
          onSubmit={event => {
            event.preventDefault();
            if (disabled) return;
            if (draftCategory !== category || draftSeconds !== seconds)
              onApply(draftCategory, draftSeconds);
            dialog.current?.close();
          }}
        >
          <h2 id="word-rush-settings-title">Game settings</h2>
          <p id="word-rush-settings-description">
            Category and length apply to a fresh round.
            {children && ' The speech model changes as soon as you select it.'}
          </p>
          <div className="word-rush-settings-fields">
            <SelectField
              id="word-rush-category"
              label="Category"
              value={draftCategory}
              onChange={event => setDraftCategory(event.target.value)}
            >
              <option value="">All categories</option>
              {challengeCategories.map(item => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </SelectField>
            {children}
            <SelectField
              id="word-rush-duration"
              label="Round length"
              value={draftSeconds ?? 'unlimited'}
              onChange={event =>
                setDraftSeconds(
                  event.target.value === 'unlimited' ? null : Number(event.target.value)
                )
              }
            >
              <option value={30}>30 sec</option>
              <option value={60}>1 min</option>
              <option value={120}>2 min</option>
              <option value="unlimited">Unlimited</option>
            </SelectField>
          </div>
          <div className="word-rush-settings-actions">
            <Button variant="border" onClick={() => dialog.current?.close()}>
              Cancel
            </Button>
            <Button type="submit">Apply</Button>
          </div>
        </form>
      </dialog>
    </>
  );
};
