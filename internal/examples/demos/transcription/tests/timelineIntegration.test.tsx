// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { createTranscriptionDemo } from '../src/transcription/createTranscriptionDemo';
import { TranscriptView } from '../src/transcription/TranscriptView';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('provisional text is replaced by its own utterance bar, retaining selection and turn grouping', () => {
  vi.useFakeTimers();
  const runtime = createTranscriptionDemo();
  const view = render(<TranscriptView runtime={runtime} />);
  const plot = () => view.container.querySelector('[data-katakit-timeline]')!.shadowRoot!;
  const segment = { sourceId: 'mic', id: 'one', text: '', startMs: 0, endMs: 2000 };
  const draft = () => plot().querySelector<HTMLButtonElement>('[data-provisional="true"]')!;
  act(() => runtime.updateProvisional('The mourning train is late', segment));
  expect(draft().closest('[aria-label="Utterances"]')).toBeTruthy();
  expect(draft().textContent).toBe('The mourning train is late');
  expect(draft().className).toBe('provisional-text');
  expect(draft().style.width).toBe('');
  expect(plot().querySelectorAll('.interval')).toHaveLength(0);
  expect(plot().querySelector('[aria-label="Turns"] .interval')).toBeNull();
  expect(runtime.state$.get().completedTurns).toEqual([]);
  fireEvent.click(draft());
  expect(plot().textContent).toContain('Utterance 1 · Provisional');

  // Earlier words can change and a new hypothesis can be shorter, not just append text.
  act(() => runtime.updateProvisional('The morning train', { ...segment, endMs: 1800 }));
  expect(draft().textContent).toBe('The morning train');
  expect(draft().getAttribute('aria-pressed')).toBe('true');
  expect(draft().getAttribute('aria-label')).toContain('0s–1.8s');
  act(() => runtime.ingestSegment({ ...segment, text: 'The morning train.' }));
  expect(draft()).toBeNull();
  expect(plot().querySelector('[aria-pressed="true"].interval')?.textContent).toBe(
    'The morning train.'
  );
  expect(plot().textContent).not.toContain('Provisional');
  expect(plot().querySelectorAll('.interval')).toHaveLength(2);
  expect(runtime.state$.get().currentTurn?.text).toBe('The morning train.');
  expect(runtime.state$.get().completedTurns).toEqual([]);

  act(() =>
    runtime.updateProvisional('A new draft', { ...segment, id: 'two', startMs: 2100, endMs: 2500 })
  );
  expect(draft().textContent).toBe('A new draft');
  expect(plot().querySelectorAll('[aria-label="Utterances"] .interval')).toHaveLength(1);
  expect(runtime.state$.get().currentTurn?.text).toBe('The morning train.');
  act(() =>
    runtime.ingestSegment({
      ...segment,
      id: 'two',
      text: 'A new utterance.',
      startMs: 2100,
      endMs: 2500,
    })
  );
  expect(draft()).toBeNull();
  const bars = plot().querySelectorAll('[aria-label="Utterances"] .interval');
  expect([...bars].map(bar => bar.textContent)).toEqual(['The morning train.', 'A new utterance.']);
  expect(bars[1]!.getAttribute('aria-label')).toContain('2.1s–2.5s');
  expect(plot().querySelectorAll('[aria-label="Turns"] .interval')).toHaveLength(1);
  expect(runtime.state$.get().currentTurn?.text).toBe('The morning train. A new utterance.');
  act(() =>
    runtime.updateProvisional('Unfinished', { ...segment, id: 'three', startMs: 2600, endMs: 2600 })
  );
  expect(draft().getAttribute('data-point')).toBe('false');
  act(() => runtime.flush());
  expect(draft()).toBeNull();
  act(() => vi.advanceTimersByTime(1400));
  expect(runtime.state$.get().completedTurns).toHaveLength(1);
  act(() => runtime.updateProvisional('  \n ', { ...segment, id: 'three' }));
  expect(draft()).toBeNull();
  view.unmount();
  runtime.close();
});

test('timeline follows new recordings and can inspect an older recording while input continues', () => {
  vi.useFakeTimers();
  const runtime = createTranscriptionDemo();
  const view = render(<TranscriptView runtime={runtime} />);
  const plot = () => view.container.querySelector('[data-katakit-timeline]')!.shadowRoot!;
  expect(plot().textContent).toContain('No intervals yet.');
  act(() =>
    runtime.ingestSegment({
      sourceId: 'first',
      id: 'one',
      text: 'Earlier',
      startMs: 1000,
      endMs: 2000,
    })
  );
  const pending = plot().querySelector<HTMLButtonElement>('[data-pending="true"]')!;
  expect(pending.getAttribute('aria-label')).toContain('1s–2s');
  fireEvent.click(pending);
  expect(plot().textContent).toContain('Turn 1 · Pending');
  act(() => vi.advanceTimersByTime(1400));
  expect(plot().textContent).not.toContain('Turn 1 · Pending');
  expect(plot().querySelector('[aria-pressed="true"].interval')).toBeTruthy();

  act(() =>
    runtime.ingestSegment({ sourceId: 'second', id: 'one', text: 'Latest', startMs: 0, endMs: 500 })
  );
  expect(plot().textContent).toContain('recording 2');
  const select = view.getByLabelText('Timeline recording');
  fireEvent.change(select, { target: { value: runtime.timeline$.get()[0]!.id } });
  expect(plot().textContent).toContain('recording 1');
  act(() =>
    runtime.ingestSegment({
      sourceId: 'second',
      id: 'two',
      text: 'continues',
      startMs: 600,
      endMs: 1000,
    })
  );
  expect(plot().textContent).not.toContain('continues');
  expect(runtime.state$.get().currentTurn?.text).toBe('Latest continues');
  act(() =>
    runtime.updateProvisional('Live draft', {
      sourceId: 'second',
      id: 'three',
      text: 'Live draft',
      startMs: 1100,
      endMs: 1500,
    })
  );
  expect(plot().querySelector('[data-provisional="true"]')).toBeNull();
  fireEvent.change(select, { target: { value: '' } });
  expect(plot().textContent).toContain('Latest continues');
  expect(plot().querySelector('[data-provisional="true"]')?.textContent).toBe('Live draft');
  view.unmount();
  runtime.close();
});
