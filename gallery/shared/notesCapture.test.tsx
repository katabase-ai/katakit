// @vitest-environment happy-dom
import { StrictMode } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { createMicrophoneTranscriber } from '@katakit/transcription/browser';
import { createNotesCapture } from '../../examples/demos/notes/src/createNotesCapture';
import { NotesDemo } from '../../examples/demos/notes/src/NotesDemo';
import type { NotesConnection } from '../../examples/demos/notes/src/notesModel';

vi.mock('@katakit/transcription/browser', () => ({ createMicrophoneTranscriber: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

const completion = (text: string) => ({
  choices: [
    {
      finish_reason: 'stop',
      message: { content: JSON.stringify({ additions: [{ text }], rewords: [] }) },
    },
  ],
});

test('stopped capture drains final speech and completes delayed notes in the same mounted visit', async () => {
  vi.useFakeTimers();
  const drained = Promise.withResolvers<void>();
  const first = Promise.withResolvers<unknown>();
  const final = Promise.withResolvers<unknown>();
  const onState = vi.fn();
  vi.mocked(createMicrophoneTranscriber).mockImplementation(callbacks => ({
    load: vi.fn(),
    start: vi.fn(async () => callbacks.onState?.({ phase: 'running' })),
    stop: vi.fn(async () => {
      callbacks.onState?.({ phase: 'stopping' });
      await drained.promise;
      callbacks.onFinal({ sourceId: 'mic', id: 'last', text: 'Drained final thought' });
      callbacks.onStop?.();
      callbacks.onState?.({ phase: 'ready' });
    }),
    dispose: vi.fn(async () => {}),
  }));
  const owner = createNotesCapture({ onState });
  const callbacks = vi.mocked(createMicrophoneTranscriber).mock.calls[0]![0];
  const request = vi
    .fn<NotesConnection['requestCompletion']>()
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(final.promise);
  const connect = vi.fn(async (): Promise<NotesConnection> => ({
    model: 'test',
    maxBodyBytes: 16384,
    maxOutputTokens: 1024,
    requestCompletion: request,
  }));
  const demo = (listening = false) => (
    <StrictMode>
      <NotesDemo runtime={owner.runtime} connect={connect} listening={listening} />
    </StrictMode>
  );
  const view = render(demo());
  const output = screen.getByRole('region', { name: 'Structured notes output' });
  const transcript = screen.getByLabelText('Transcript');
  try {
    expect(connect).not.toHaveBeenCalled();
    await act(async () => {
      await owner.toggle();
      view.rerender(demo(true));
    });
    await act(async () => {
      callbacks.onFinal({ sourceId: 'mic', id: 'first', text: 'First thought' });
      await vi.advanceTimersByTimeAsync(1400);
    });
    expect(request).toHaveBeenCalledOnce();
    let stopping!: Promise<void>;
    act(() => {
      stopping = owner.toggle();
      view.rerender(demo());
    });
    expect(onState).toHaveBeenLastCalledWith({ phase: 'stopping' });
    expect(request.mock.calls[0]![0].signal.aborted).toBe(false);
    await act(async () => {
      drained.resolve();
      await stopping;
      await vi.advanceTimersByTimeAsync(1400);
    });
    expect(onState).toHaveBeenLastCalledWith({ phase: 'ready' });
    expect(owner.runtime.pendingTurns$.get().map(turn => turn.text)).toEqual([
      'First thought',
      'Drained final thought',
    ]);
    const transcriptText = (
      view.container.querySelector('[data-katakit-transcript-turns]')?.shadowRoot ?? transcript
    ).textContent;
    expect(transcriptText).toContain('First thought');
    expect(transcriptText).toContain('Drained final thought');
    expect(request).toHaveBeenCalledOnce();
    await act(async () => first.resolve(completion('First note')));
    expect(screen.getByText('First note')).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1]![0].body).toContain('Drained final thought');
    await act(async () => final.resolve(completion('Final note')));
    expect(screen.getByText('Final note')).toBeTruthy();
    expect(owner.runtime.cursor$.get()).toBe(2);
    expect(owner.runtime.pendingTurns$.get()).toEqual([]);
    const history = owner.runtime.events$.getAll();
    await act(async () => {
      await owner.toggle();
      view.rerender(demo(true));
      await vi.advanceTimersByTimeAsync(1400);
    });
    expect(connect).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledTimes(2);
    expect(owner.runtime.events$.getAll()).toEqual(history);
    expect(screen.getByRole('region', { name: 'Structured notes output' })).toBe(output);
    expect(screen.getByLabelText('Transcript')).toBe(transcript);
    expect(screen.getByText('First note')).toBeTruthy();
    expect(screen.getByText('Final note')).toBeTruthy();
  } finally {
    view.unmount();
    drained.resolve();
    await owner.close();
  }
});
