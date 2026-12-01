// @vitest-environment happy-dom
import { StrictMode } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import {
  createMicrophoneTranscriber,
  type MicrophoneOptions,
} from '../browser/microphone/createMicrophoneTranscriber';
import { useMicrophoneLevel } from './useMicrophoneLevel';
import { useMicrophoneTranscriber } from './useMicrophoneTranscriber';
import { useMicrophoneTranscriberCallbacks } from './useMicrophoneTranscriberCallbacks';

vi.mock('../browser/microphone/createMicrophoneTranscriber', () => ({
  createMicrophoneTranscriber: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const setup = () => {
  const order: string[] = [];
  const transcribers: {
    options: MicrophoneOptions;
    stop: ReturnType<typeof vi.fn>;
    dispose: ReturnType<typeof vi.fn>;
  }[] = [];
  vi.mocked(createMicrophoneTranscriber).mockImplementation(options => {
    const transcriber = {
      options,
      load: vi.fn(),
      start: vi.fn(async () => options.onState?.({ phase: 'running' })),
      stop: vi.fn(async () => {
        order.push('stop');
        options.onUtteranceFinalized?.({
          id: 'last',
          content: { kind: 'text', text: 'last words' },
        });
        options.onStop?.();
        options.onState?.({ phase: 'ready' });
      }),
      dispose: vi.fn(async () => {
        order.push('dispose');
      }),
    };
    transcribers.push(transcriber);
    return transcriber;
  });
  return { order, transcribers };
};

test('unmount while listening stops capture, emits the final segment and flush, then disposes and closes', async () => {
  const { order } = setup();
  const view = renderHook(() => useMicrophoneTranscriber());
  const { emitter } = view.result.current;
  emitter.on('evidence', event => {
    if (event.type === 'utteranceFinalized' && event.utterance.content.kind === 'text')
      order.push(event.utterance.content.text);
  });
  emitter.on('flush', () => order.push('flush'));
  emitter.on('close', () => order.push('close'));
  expect(view.result.current.listening).toBe(false);

  await act(() => view.result.current.toggle());
  expect(view.result.current.listening).toBe(true);

  view.unmount();
  await vi.waitFor(() =>
    expect(order).toEqual(['stop', 'last words', 'flush', 'dispose', 'close'])
  );
});

test('toggle stops a running session and forwards level, provisional text, and state', async () => {
  const { transcribers } = setup();
  const onProvisionalUtterance = vi.fn();
  const view = renderHook(() => {
    const microphone = useMicrophoneTranscriber();
    const level = useMicrophoneLevel(microphone);
    useMicrophoneTranscriberCallbacks(microphone, { onUtteranceAdded: onProvisionalUtterance });
    return { microphone, level };
  });
  await act(() => view.result.current.microphone.toggle());
  act(() => transcribers[0]!.options.onLevel?.(0.5));
  expect(view.result.current.level).toBe(0.5);
  const utterance = { id: 'u', content: { kind: 'text' as const, text: 'partial words' } };
  act(() => transcribers[0]!.options.onUtteranceAdded?.(utterance));
  expect(onProvisionalUtterance).toHaveBeenCalledWith(utterance);

  await act(() => view.result.current.microphone.toggle());
  expect(transcribers[0]!.stop).toHaveBeenCalledOnce();
  expect(view.result.current.microphone.listening).toBe(false);

  act(() => transcribers[0]!.options.onState?.({ phase: 'loading', progress: 0.5 }));
  expect(view.result.current.microphone.busy).toBe(true);
});

test('Strict Mode disposes the discarded transcriber and keeps the replacement usable', async () => {
  const { transcribers } = setup();
  const view = renderHook(() => useMicrophoneTranscriber(), { wrapper: StrictMode });
  expect(transcribers).toHaveLength(2);
  expect(transcribers[0]!.dispose).toHaveBeenCalledOnce();
  await act(() => view.result.current.toggle());
  expect(view.result.current.listening).toBe(true);
  expect(transcribers[1]!.dispose).not.toHaveBeenCalled();
  view.unmount();
  await vi.waitFor(() => expect(transcribers[1]!.dispose).toHaveBeenCalledOnce());
});

test('owned sinks remain attached through asynchronous unmount drain and close only afterward', async () => {
  const { transcribers } = setup();
  const order: string[] = [];
  const drain = Promise.withResolvers<void>();
  const createSink = () => ({
    callbacks: { onUtteranceFinalized: () => order.push('final') },
    flush: () => order.push('flush'),
    close: () => order.push('close'),
  });
  const view = renderHook(() => useMicrophoneTranscriber({ createSink }));
  await act(() => view.result.current.toggle());
  transcribers[0]!.stop.mockImplementation(async () => {
    await drain.promise;
    transcribers[0]!.options.onUtteranceFinalized?.({
      id: 'tail',
      content: { kind: 'text', text: 'Tail' },
    });
    transcribers[0]!.options.onStop?.();
  });
  view.unmount();
  expect(order).toEqual([]);
  drain.resolve();
  await vi.waitFor(() => expect(order).toEqual(['final', 'flush', 'close']));
});
