import { makeKatakit, makeKatakitPlugin, START, type Katakit } from '@katakit/core';
import { renderHook } from '@testing-library/react';
import { Subject } from 'rxjs';
import { expect, test, vi } from 'vitest';
import { useKatakit, useKatakitInit } from './useKatakit';

const trackedRuntime = () => {
  const input = new Subject<string>();
  const receive = vi.fn();
  const stopped = vi.fn();
  const start = vi.fn(() => {
    const subscription = input.subscribe(receive);
    return () => {
      subscription.unsubscribe();
      stopped();
    };
  });
  const plugin = makeKatakitPlugin({
    type: 'Listener',
    configure: () => ({}),
    methods: () => ({ [START]: start, send: (message: string) => input.next(message) }),
  });
  const create = () => makeKatakit({ plugins: [plugin.configure({})] });
  return { create, plugin, start, stopped, receive };
};

test.each(['useKatakit', 'useKatakitInit'] as const)(
  '%s keeps one live runtime through Strict Mode replay and stops it on unmount',
  hook => {
    const runtime = trackedRuntime();
    const kit = runtime.create();
    const useRuntime =
      hook === 'useKatakit' ? () => useKatakit(kit) : () => useKatakitInit(runtime.create);
    const { result, rerender, unmount } = renderHook(useRuntime, { reactStrictMode: true });

    const running = result.current!;
    rerender();
    expect(result.current).toBe(running);
    expect(runtime.start).toHaveBeenCalledOnce();
    running.getMethods(runtime.plugin).send('mounted');
    expect(runtime.receive).toHaveBeenCalledExactlyOnceWith('mounted');
    expect(runtime.stopped).not.toHaveBeenCalled();

    unmount();
    expect(runtime.stopped).toHaveBeenCalledOnce();
    running.getMethods(runtime.plugin).send('unmounted');
    expect(runtime.receive).toHaveBeenCalledTimes(1);
  }
);

test('useKatakit transfers ownership when given a fresh instance', () => {
  const first = trackedRuntime();
  const second = trackedRuntime();
  const secondKit = second.create();
  const { result, rerender, unmount } = renderHook((kit: Katakit) => useKatakit(kit), {
    initialProps: first.create(),
    reactStrictMode: true,
  });
  rerender(secondKit);
  expect(first.stopped).toHaveBeenCalledOnce();
  expect(result.current?.getObservables).toBe(secondKit.getObservables);
  expect(second.stopped).not.toHaveBeenCalled();
  unmount();
  expect(second.stopped).toHaveBeenCalledOnce();
});
