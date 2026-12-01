import { act, renderHook } from '@testing-library/react';
import { createElement, useLayoutEffect } from 'react';
import { renderToString } from 'react-dom/server';
import { BehaviorSubject, defer, EMPTY, of, ReplaySubject, Subject, throwError } from 'rxjs';
import { expect, test } from 'vitest';
import { useObservableLatest } from './useObservableLatest';

test('reads the last replayed value and follows only the current source', () => {
  const first = new ReplaySubject<number | undefined>();
  first.next(1);
  first.next(2);
  const second = new BehaviorSubject<number | undefined>(undefined);
  const { result, rerender, unmount } = renderHook(
    (source: Subject<number | undefined>) => useObservableLatest(source),
    { initialProps: first as Subject<number | undefined>, reactStrictMode: true }
  );
  expect(result.current).toBe(2);
  act(() => first.next(3));
  expect(result.current).toBe(3);
  rerender(second);
  expect(first.observed).toBe(false);
  expect(result.current).toBeUndefined();
  act(() => second.next(4));
  expect(result.current).toBe(4);
  act(() => second.complete());
  expect(result.current).toBe(4);
  rerender(first);
  unmount();
  expect(first.observed).toBe(false);
});

test('picks up a change between rendering and the live subscription', () => {
  const source = new BehaviorSubject('before');
  const { result, unmount } = renderHook(() => {
    const value = useObservableLatest(source);
    useLayoutEffect(() => source.next('after'), []);
    return value;
  });
  expect(result.current).toBe('after');
  unmount();
});

test('requires a synchronous emission, including when a source completes empty', () => {
  const silent = new Subject<string>();
  for (const source of [silent, EMPTY]) {
    expect(() => renderHook(() => useObservableLatest(source))).toThrow(/emit synchronously/);
  }
  expect(silent.observed).toBe(false);
});

test('also validates the live subscription after a successful initial read', () => {
  const silent = new Subject<string>();
  let subscriptions = 0;
  const source = defer(() => (++subscriptions === 1 ? of('initial') : silent));
  expect(() => renderHook(() => useObservableLatest(source))).toThrow(/emit synchronously/);
  expect(silent.observed).toBe(false);
});

test('preserves source failures during the initial read and after mount', () => {
  const error = new Error('source failed');
  const failed = throwError(() => error);
  expect(() => renderHook(() => useObservableLatest(failed))).toThrow(error);
  const source = new BehaviorSubject('ready');
  renderHook(() => useObservableLatest(source));
  expect(() => act(() => source.error(error))).toThrow(error);
});

test('renders the latest value on the server without retaining a subscription', () => {
  const source = new BehaviorSubject('ready');
  const Status = () => useObservableLatest(source);
  expect(renderToString(createElement(Status))).toBe('ready');
  expect(source.observed).toBe(false);
});
