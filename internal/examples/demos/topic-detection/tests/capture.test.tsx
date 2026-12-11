// @vitest-environment happy-dom
import { act, fireEvent, screen } from '@testing-library/react';
import type { Root } from 'react-dom/client';
import type { createMicrophoneTranscriber } from '@katakit/transcription/browser';
import { expect, test, vi } from 'vitest';
import { deferred } from './helpers';
import { createTopicDemo } from '../src/topic/createTopicDemo';

const capture = vi.hoisted(() => ({ create: vi.fn(), roots: [] as Root[] }));
vi.mock('@katakit/transcription/browser', async importOriginal => ({
  ...(await importOriginal<typeof import('@katakit/transcription/browser')>()),
  createMicrophoneTranscriber: capture.create,
}));
vi.mock('react-dom/client', async importOriginal => {
  const original = await importOriginal<typeof import('react-dom/client')>();
  return {
    ...original,
    createRoot: (...args: Parameters<typeof original.createRoot>) => {
      const root = original.createRoot(...args);
      capture.roots.push(root);
      return root;
    },
  };
});
vi.mock('../src/topic/createTopicDemo', async importOriginal => {
  const original = await importOriginal<typeof import('../src/topic/createTopicDemo')>();
  return { createTopicDemo: vi.fn(original.createTopicDemo) };
});

test('pause and unmount drain final callbacks into the conversation before closing it', async () => {
  const stop = deferred<void>(),
    dispose = deferred<void>();
  let callbacks!: Parameters<typeof createMicrophoneTranscriber>[0];
  let sourceId = '';
  const input = {
    start: vi.fn(async (options: { sourceId: string }) => {
      sourceId = options.sourceId;
      callbacks.onState?.({ phase: 'running' });
    }),
    stop: vi.fn(async () => {
      callbacks.onState?.({ phase: 'stopping' });
      await stop.promise;
      callbacks.onStop?.();
      callbacks.onState?.({ phase: 'ready' });
    }),
    dispose: vi.fn(() => dispose.promise),
  };
  capture.create.mockImplementation(options => {
    callbacks = options;
    return input;
  });
  const container = document.createElement('div');
  container.id = 'root';
  document.body.append(container);
  await act(async () => {
    await import('../src/App');
  });
  const first = vi.mocked(createTopicDemo).mock.results[0]!.value as ReturnType<
    typeof createTopicDemo
  >;
  const firstClose = vi.spyOn(first, 'close');
  const widget = container.querySelector('[data-katakit-audio-capture-controls]')!.shadowRoot!;
  const picker = widget.querySelector('[data-katakit-source-picker]')!.shadowRoot!;
  fireEvent.click(picker.querySelector('[role="combobox"]')!);
  fireEvent.click(picker.querySelector('[role="option"][aria-label="Microphone"]')!);
  await act(async () => {});
  await act(async () => fireEvent.click(widget.querySelector('.capture-action')!));
  expect(input.stop).toHaveBeenCalledOnce();
  expect(firstClose).not.toHaveBeenCalled();
  act(() => callbacks.onFinal({ sourceId, id: 'final', text: 'Last words before pause.' }));
  await act(async () => stop.resolve());
  expect(first.state$.get().completed[0]?.text).toBe('Last words before pause.');
  expect(firstClose).not.toHaveBeenCalled();
  expect(screen.getByText('Last words before pause.')).toBeTruthy();
  await act(async () => fireEvent.click(widget.querySelector('.capture-action')!));
  act(() => callbacks.onFinal({ sourceId, id: 'initial', text: 'More conversation.' }));
  act(() => capture.roots[0]!.unmount());
  expect(firstClose).not.toHaveBeenCalled();
  callbacks.onFinal({ sourceId, id: 'final', text: 'Last words on exit.' });
  await act(async () => dispose.resolve());
  expect(input.dispose).toHaveBeenCalledOnce();
  expect(first.state$.get().completed[1]?.text).toBe('More conversation. Last words on exit.');
  expect(firstClose).toHaveBeenCalledOnce();
  expect(first.state$.get().completed).toHaveLength(2);
  container.remove();
});
