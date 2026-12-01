import { act, renderHook } from '@testing-library/react';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { defer, of, ReplaySubject, Subject } from 'rxjs';
import { expect, test, vi } from 'vitest';
import { useObservable } from './useObservable';

test('collects every delivery in order and retains the final snapshot', () => {
  const source = new Subject<number>();
  source.next(0);
  const { result, unmount } = renderHook(() => useObservable(source));
  const initial = result.current;
  expect(initial).toEqual([]);
  act(() => {
    source.next(2);
    source.next(2);
    source.next(1);
    source.complete();
  });
  expect(result.current).toEqual([2, 2, 1]);
  expect(initial).toEqual([]);
  unmount();
});

test('switches subscriptions and collects synchronous replay once, even in Strict Mode', () => {
  const first = new ReplaySubject<string>();
  first.next('first');
  const second = new Subject<string>();
  const { result, rerender, unmount } = renderHook<readonly string[], Subject<string>>(
    source => useObservable(source),
    { initialProps: first, reactStrictMode: true }
  );
  expect(result.current).toEqual(['first']);
  rerender(second);
  expect(first.observed).toBe(false);
  expect(result.current).toEqual([]);
  act(() => second.next('second'));
  expect(result.current).toEqual(['second']);
  unmount();
  expect(second.observed).toBe(false);
});

test('retains a synchronous sequence that completes during subscription', () => {
  const source = of(1, 2, 3);
  const { result, unmount } = renderHook(() => useObservable(source));
  expect(result.current).toEqual([1, 2, 3]);
  unmount();
});

test('propagates a source failure to React', () => {
  const source = new Subject<string>();
  renderHook(() => useObservable(source));
  const error = new Error('source failed');
  expect(() => act(() => source.error(error))).toThrow(error);
});

test('renders an empty server snapshot without starting the source', () => {
  const start = vi.fn(() => of('message'));
  const source = defer(start);
  const MessageCount = () => String(useObservable(source).length);
  expect(renderToString(createElement(MessageCount))).toBe('0');
  expect(start).not.toHaveBeenCalled();
});
