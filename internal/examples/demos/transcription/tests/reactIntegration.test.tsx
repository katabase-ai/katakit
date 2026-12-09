// @vitest-environment happy-dom
import { StrictMode } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { useObservableLatest } from '@katakit/react';
import { BehaviorSubject, Observable } from 'rxjs';
import { makeKatakit, property } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import { afterEach, expect, test, vi } from 'vitest';
import { createTranscriptionDemo } from '../src/transcription/createTranscriptionDemo';
import { TranscriptView } from '../src/transcription/TranscriptView';

const transcript = (container: HTMLElement) =>
  container.querySelector('[data-katakit-transcript-turns]')!.shadowRoot!;
const rowWith = (container: HTMLElement, text: string) =>
  [...transcript(container).querySelectorAll('article')].find(row =>
    row.textContent?.includes(text)
  );

afterEach(() => {
  cleanup();
  vi.useRealTimers();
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
  expect(rowWith(view.container, 'First visit')).toBeTruthy();
  act(() => first.updateProvisional('Draft'));
  expect(rowWith(view.container, 'Draft')).toBeTruthy();
  view.unmount();

  const replay = createTranscriptionDemo({ initialEvents: first.events$.getAll() });
  const remount = render(<TranscriptView runtime={replay} />);
  expect(rowWith(remount.container, 'First visit')).toBeTruthy();
  expect(rowWith(remount.container, 'Draft')).toBeTruthy();
  const next = createTranscriptionDemo();
  remount.rerender(<TranscriptView runtime={next} />);
  expect(rowWith(remount.container, 'First visit')).toBeUndefined();
  act(() => replay.updateProvisional('Old visit'));
  expect(rowWith(remount.container, 'Old visit')).toBeUndefined();
  act(() => next.ingestSegment({ id: 'one', sourceId: 'next', text: 'Next visit' }));
  expect(rowWith(remount.container, 'Next visit')).toBeTruthy();
  remount.unmount();
  first.close();
  replay.close();
  next.close();
});

test('provisional, pending, completed and replayed turns keep their row treatment', () => {
  vi.useFakeTimers();
  const demo = createTranscriptionDemo();
  const view = render(<TranscriptView runtime={demo} />);
  expect(transcript(view.container).textContent).toContain(
    'Start listening to see your transcript.'
  );

  act(() => demo.updateProvisional('Draft words'));
  expect(rowWith(view.container, 'Draft words')?.getAttribute('data-state')).toBe('provisional');
  expect(view.queryByText('Listening')).toBeNull();

  act(() => demo.ingestSegment({ id: 'one', sourceId: 'mic', text: 'Final words', startMs: 2000 }));
  const pending = rowWith(view.container, 'Final words')!;
  expect(pending.getAttribute('data-state')).toBe('current');
  expect(pending.textContent).toBe('0100:02Final words');
  expect(view.queryByText('Turn in progress')).toBeNull();
  const savedPending = demo.events$.getAll();

  act(() => vi.advanceTimersByTime(1400));
  const completed = rowWith(view.container, 'Final words')!;
  expect(completed.getAttribute('data-state')).toBe('completed');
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
    expect(rowWith(restored.container, 'Final words')?.getAttribute('data-state')).toBe(
      live ? 'current' : 'completed'
    );
    expect(restored.queryByText('Turn in progress')).toBeNull();
    restored.unmount();
    replay.close();
  }
});

test('the full transcript keeps its own bundled styles', () => {
  const demo = createTranscriptionDemo();
  const view = render(<TranscriptView runtime={demo} />);
  expect(transcript(view.container).querySelector('style')?.textContent).toContain('.entry');
  expect(view.container.querySelector('style')).toBeNull();
  view.unmount();
  demo.close();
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
  const {
    collectedConversationTurns$,
    pendingConversationTurn$,
    provisionalTranscriptionSegment$,
  } = kit.getObservables(TranscriptIngestionPlugin);
  const View = () => {
    const turns = useObservableLatest(collectedConversationTurns$);
    const current = useObservableLatest(pendingConversationTurn$);
    const provisional = useObservableLatest(provisionalTranscriptionSegment$);
    return <output>{`${turns.length}|${current?.text ?? '-'}|${provisional?.text ?? '-'}`}</output>;
  };
  const view = render(<View />);

  expect(view.getByRole('status').textContent).toBe('0|-|-');
  act(() => methods.updateProvisionalTranscriptionSegment({ text: 'Hello', speaker: 'mic' }));
  expect(view.getByRole('status').textContent).toBe('0|-|Hello');
  act(() =>
    methods.ingestTranscriptionSegment({
      id: '1',
      speaker: 'mic',
      text: 'Hello.',
      startMs: 0,
      endMs: 100,
    })
  );
  expect(view.getByRole('status').textContent).toBe('0|Hello.|-');
  act(() => runtime.stop());
  expect(view.getByRole('status').textContent).toBe('1|-|-');

  view.unmount();
  const remounted = render(<View />);
  expect(remounted.getByRole('status').textContent).toBe('1|-|-');
  remounted.unmount();
});
