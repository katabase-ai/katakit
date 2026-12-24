import { afterEach, expect, test, vi } from 'vitest';
import { createComparison, type Comparison } from '../src/createComparison';

const history = ({ a, b }: Comparison) => ({ a: a.events$.getAll(), b: b.events$.getAll() });
const content = ({ views }: Comparison['a']) => ({
  turns: views.collectedConversationTurns$.get(),
  pending: views.pendingConversationTurn$.get(),
  draft: views.provisionalTranscriptionSegment$.get(),
});
const segment = { sourceId: 'recording', id: 'one', text: '4:30', startMs: 20, endMs: 350 };

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test('restoring both histories preserves separate boundaries, times and drafts without live work', () => {
  vi.useFakeTimers();
  const live = createComparison();
  live.a.ingestSegment(segment);
  live.b.ingestSegment({ ...segment, text: 'four', endMs: 110 });
  live.a.completeTurn();
  live.b.updateProvisional('thirty');
  const saved = history(live);
  const expected = [content(live.a), content(live.b)];
  live.close();

  const uuid = vi.spyOn(crypto, 'randomUUID');
  const timer = vi.spyOn(globalThis, 'setTimeout');
  const restored = createComparison(saved);
  expect([content(restored.a), content(restored.b)]).toEqual(expected);
  expect(content(restored.a).turns).toMatchObject([{ text: '4:30', startMs: 20, endMs: 350 }]);
  expect(content(restored.b)).toMatchObject({
    turns: [],
    pending: { text: 'four', startMs: 20, endMs: 110 },
    draft: { text: 'thirty' },
  });
  restored.b.ingestSegment(segment);
  expect(history(restored)).toEqual(saved);
  expect(uuid).not.toHaveBeenCalled();
  expect(timer).not.toHaveBeenCalled();

  restored.b.ingestSegment({ ...segment, id: 'two', text: 'thirty', startMs: 110 });
  restored.b.completeTurn();
  expect(content(restored.b).turns).toMatchObject([{ text: 'four thirty', endMs: 350 }]);
  expect(content(restored.a)).toEqual(expected[0]);
  restored.close();
});

test('pause clears only drafts, closing finishes pending turns once and rejects late callbacks', () => {
  const visit = createComparison();
  for (const panel of [visit.a, visit.b]) {
    panel.ingestSegment(segment);
    panel.updateProvisional('unfinished');
  }
  visit.flush();
  for (const panel of [visit.a, visit.b]) {
    expect(content(panel)).toMatchObject({
      turns: [],
      pending: { text: '4:30' },
      draft: { text: '' },
    });
  }
  visit.close();
  const saved = history(visit);
  for (const panel of [visit.a, visit.b]) {
    expect(content(panel).turns).toMatchObject([{ text: '4:30' }]);
    panel.ingestSegment({ ...segment, id: 'late' });
    panel.updateProvisional('late draft');
    panel.completeTurn();
  }
  visit.close();
  expect(history(visit)).toEqual(saved);
  const next = createComparison();
  expect(history(next)).toEqual({ a: [], b: [] });
  next.close();
});
