import { act, cleanup, render } from '@testing-library/react';
import { makeKatakit } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import { afterEach, expect, test, vi } from 'vitest';
import { TranscriptTurnsFromIngestion } from './transcript-ingestion';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const rows = (container: HTMLElement) => [
  ...container
    .querySelector('[data-katakit-transcript-turns]')!
    .shadowRoot!.querySelectorAll('article'),
];

test('the optional adapter follows ingestion projections, revisions, replay, and runtime replacement', () => {
  vi.useFakeTimers();
  const plugin = makeTranscriptIngestionPlugin();
  const runtime = makeKatakit({ plugins: [plugin.configure({})] }).start();
  const methods = runtime.getMethods(plugin);
  const view = render(
    <TranscriptTurnsFromIngestion runtime={runtime} plugin={plugin} showDuration />
  );
  expect(rows(view.container)).toEqual([]);
  act(() => methods.updateProvisionalTranscriptionSegment({ speaker: 'mic', text: 'dra' }));
  expect(rows(view.container)[0]?.textContent).toContain('dra');
  act(() => methods.updateProvisionalTranscriptionSegment({ speaker: 'mic', text: 'draft' }));
  expect(rows(view.container)[0]?.textContent).toContain('draft');
  act(() =>
    methods.ingestTranscriptionSegment({
      id: 'one',
      speaker: 'mic',
      text: 'Final',
      startMs: -1,
      endMs: -1,
    })
  );
  expect(rows(view.container)[0]?.getAttribute('data-state')).toBe('current');
  expect(rows(view.container)[0]?.textContent).not.toContain('00:00');
  act(() => vi.advanceTimersByTime(1400));
  expect(rows(view.container)[0]?.getAttribute('data-state')).toBe('completed');
  expect(rows(view.container)[0]?.textContent).not.toContain('0.0s');

  const otherPlugin = makeTranscriptIngestionPlugin();
  const other = makeKatakit({ plugins: [otherPlugin.configure({})] }).start();
  view.rerender(<TranscriptTurnsFromIngestion runtime={other} plugin={otherPlugin} />);
  expect(rows(view.container)).toEqual([]);
  act(() => methods.updateProvisionalTranscriptionSegment({ speaker: 'mic', text: 'stale' }));
  expect(rows(view.container)).toEqual([]);
  view.unmount();
  runtime.stop();
  other.stop();
});
