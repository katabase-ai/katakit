// @vitest-environment happy-dom
import { existsSync, readFileSync } from 'node:fs';
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useObservableLatest } from '@katakit/react';
import { BehaviorSubject, Observable } from 'rxjs';
import { makeKatakit, property } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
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
  const plot = () => view.container.querySelector('[data-katakit-duration-timeline]')!.shadowRoot!;
  const segment = { sourceId: 'mic', id: 'one', text: '', startMs: 0, endMs: 2000 };
  const draft = () => plot().querySelector<HTMLButtonElement>('[data-provisional="true"]')!;
  act(() => runtime.updateProvisional('The mourning train is late', segment));
  expect(draft().closest('[aria-label="Utterances"]')).toBeTruthy();
  expect(draft().textContent).toBe('The mourning train is late');
  expect(draft().className).toBe('provisional-text');
  expect(draft().style.width).toBe('');
  expect(plot().querySelectorAll('.interval')).toHaveLength(0);
  expect(plot().querySelector('[aria-label="Turns"] .interval')).toBeNull();
  expect(view.queryByRole('region', { name: 'Provisional utterance' })).toBeNull();
  expect(runtime.state$.get().completedTurns).toEqual([]);
  fireEvent.click(draft());
  expect(plot().textContent).toContain('Utterance 1 · Provisional');

  // Earlier words can change and a new hypothesis can be shorter, not just append text.
  act(() => runtime.updateProvisional('The morning train', { ...segment, endMs: 1800 }));
  expect(draft().textContent).toBe('The morning train');
  expect(draft().getAttribute('aria-pressed')).toBe('true');
  expect(draft().getAttribute('aria-label')).toContain('0s–1.8s');
  act(() =>
    runtime.ingestSegment({
      sourceId: 'mic',
      id: 'one',
      text: 'The morning train.',
      startMs: 0,
      endMs: 2000,
    })
  );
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
  const plot = () => view.container.querySelector('[data-katakit-duration-timeline]')!.shadowRoot!;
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

test('the demo view follows its runtime through updates, remount and replacement', () => {
  vi.useFakeTimers();
  const first = createTranscriptionDemo();
  first.ingestSegment({ id: 'one', sourceId: 'first', text: 'First visit' });
  vi.advanceTimersByTime(1400);
  const view = render(
    <StrictMode>
      <TranscriptView runtime={first} />
    </StrictMode>
  );
  expect(view.getByText('First visit')).toBeTruthy();
  act(() => first.updateProvisional('Draft'));
  expect(view.getByText('Draft')).toBeTruthy();
  view.unmount();

  const replay = createTranscriptionDemo({ initialEvents: first.events$.getAll() });
  const remount = render(<TranscriptView runtime={replay} />);
  expect(remount.getByText('First visit')).toBeTruthy();
  expect(remount.getByText('Draft')).toBeTruthy();
  const next = createTranscriptionDemo();
  remount.rerender(<TranscriptView runtime={next} />);
  expect(remount.queryByText('First visit')).toBeNull();
  act(() => replay.updateProvisional('Old visit'));
  expect(remount.queryByText('Old visit')).toBeNull();
  act(() => next.ingestSegment({ id: 'one', sourceId: 'next', text: 'Next visit' }));
  expect(remount.getByText('Next visit')).toBeTruthy();
  remount.unmount();
  first.close();
  replay.close();
  next.close();
});

test('provisional, pending, completed and replayed turns keep their row treatment', () => {
  vi.useFakeTimers();
  const demo = createTranscriptionDemo();
  const view = render(<TranscriptView runtime={demo} />);
  expect(view.getByText('Start listening to see your transcript.')).toBeTruthy();

  act(() => demo.updateProvisional('Draft words'));
  expect(view.getByText('Draft words').closest('div')?.className).toContain('interim');
  expect(view.queryByText('Listening')).toBeNull();

  act(() => demo.ingestSegment({ id: 'one', sourceId: 'mic', text: 'Final words', startMs: 2000 }));
  const pending = view.getByText('Final words').closest('article')!;
  expect(pending.className).toContain('live');
  expect(pending.textContent).toBe('0100:02Final words');
  expect(view.queryByText('Turn in progress')).toBeNull();
  const savedPending = demo.events$.getAll();

  act(() => vi.advanceTimersByTime(1400));
  const completed = view.getByText('Final words').closest('article')!;
  expect(completed.className).not.toContain('live');
  expect(completed.textContent).toBe('0100:02Final words');
  const savedCompleted = demo.events$.getAll();
  view.unmount();
  demo.close();

  for (const [events, live] of [
    [savedPending, true],
    [savedCompleted, false],
  ] as const) {
    const replay = createTranscriptionDemo({ initialEvents: events });
    const restored = render(<TranscriptView runtime={replay} />);
    expect(restored.getByText('Final words').closest('article')?.className.includes('live')).toBe(
      live
    );
    expect(restored.queryByText('Turn in progress')).toBeNull();
    restored.unmount();
    replay.close();
  }
});

test('turn styles keep time before text, dim live text and avoid padded divider rows', () => {
  const path = 'src/transcription/transcription.module.css';
  const css = readFileSync(
    existsSync(path) ? path : `examples/demos/transcription/${path}`,
    'utf8'
  );
  const row = css.match(/\.turn \{([^}]+)\}/)?.[1];
  expect(row).toMatch(/grid-template-columns: 2\.5rem 3\.5rem minmax\(0, 1fr\)/);
  expect(row).toContain('padding: 0.65rem 0');
  expect(row).not.toContain('border-bottom');
  expect(css).toMatch(/\.live p,\s*\.interim p \{\s*color: var\(--color-muted\)/);
});

test('mounted views follow property updates and release their subscriptions', () => {
  const subject = new BehaviorSubject(1);
  const count$ = property(subject.asObservable());
  let activeSubscriptions = 0;
  const source$ = new Observable<number>(observer => {
    activeSubscriptions++;
    const subscription = count$.subscribe(observer);
    return () => {
      subscription.unsubscribe();
      activeSubscriptions--;
    };
  });
  const CounterView = () => <output>{useObservableLatest(source$)}</output>;
  const view = (
    <StrictMode>
      <CounterView />
      <CounterView />
    </StrictMode>
  );

  // A property may have changed before React first mounts.
  subject.next(2);
  const first = render(view);
  expect(first.getAllByRole('status').map(node => node.textContent)).toEqual(['2', '2']);
  act(() => subject.next(3));
  expect(first.getAllByRole('status').map(node => node.textContent)).toEqual(['3', '3']);

  first.unmount();
  expect(activeSubscriptions).toBe(0);
  // UI cleanup does not dispose the source: remount reads its latest value.
  subject.next(4);
  const second = render(view);
  expect(second.getAllByRole('status').map(node => node.textContent)).toEqual(['4', '4']);
  second.unmount();
  expect(activeSubscriptions).toBe(0);
});

test('a view follows multiple streams and releases each subscription', () => {
  const transcript$ = new BehaviorSubject('hello');
  const board$ = new BehaviorSubject(0);
  const View = () => (
    <output>{`${useObservableLatest(transcript$)}: ${useObservableLatest(board$)}`}</output>
  );
  const view = render(<View />);

  expect(view.getByRole('status').textContent).toBe('hello: 0');
  act(() => transcript$.next('latest'));
  expect(view.getByRole('status').textContent).toBe('latest: 0');
  act(() => board$.next(1));
  expect(view.getByRole('status').textContent).toBe('latest: 1');
  view.unmount();
  expect(transcript$.observed).toBe(false);
  expect(board$.observed).toBe(false);
});

test('transcription bindings render empty, pending and completed turns across remounts', () => {
  const TranscriptIngestionPlugin = makeTranscriptIngestionPlugin();
  const kit = makeKatakit({ plugins: [TranscriptIngestionPlugin.configure({})] });
  const runtime = kit.start();
  const methods = runtime.getMethods(TranscriptIngestionPlugin);
  const { collectedConversationTurns$, pendingConversationTurn$, provisionalUtterance$ } =
    kit.getObservables(TranscriptIngestionPlugin);
  const View = () => {
    const turns = useObservableLatest(collectedConversationTurns$);
    const current = useObservableLatest(pendingConversationTurn$);
    const provisional = useObservableLatest(provisionalUtterance$);
    return <output>{`${turns.length}|${current?.text ?? '-'}|${provisional?.text ?? '-'}`}</output>;
  };
  const view = render(<View />);

  expect(view.getByRole('status').textContent).toBe('0|-|-');
  act(() => methods.updateProvisionalUtterance({ text: 'Hello', speaker: 'mic' }));
  expect(view.getByRole('status').textContent).toBe('0|-|Hello');
  act(() =>
    methods.ingestUtterance({ id: '1', speaker: 'mic', text: 'Hello.', startMs: 0, endMs: 100 })
  );
  expect(view.getByRole('status').textContent).toBe('0|Hello.|-');
  act(() => runtime.stop());
  expect(view.getByRole('status').textContent).toBe('1|-|-');

  view.unmount();
  const remounted = render(<View />);
  expect(remounted.getByRole('status').textContent).toBe('1|-|-');
  remounted.unmount();
});
