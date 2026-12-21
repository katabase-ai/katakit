// @vitest-environment happy-dom
import { completeTestTurn } from './completeTestTurn';
import { StrictMode } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { createNotesDemo } from '../../examples/demos/notes/src/createNotesDemo';
import { NotesDemo } from '../../examples/demos/notes/src/NotesDemo';
import type { NotesConnection } from '../../examples/demos/notes/src/notesModel';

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

test('pause preserves delivered speech and completes delayed notes in the same mounted visit', async () => {
  vi.useFakeTimers();
  const first = Promise.withResolvers<unknown>();
  const final = Promise.withResolvers<unknown>();
  const runtime = createNotesDemo();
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
      <NotesDemo runtime={runtime} connect={connect} listening={listening} />
    </StrictMode>
  );
  const view = render(demo());
  const output = screen.getByRole('region', { name: 'Structured notes output' });
  const transcript = screen.getByLabelText('Transcript');
  try {
    expect(connect).not.toHaveBeenCalled();
    await act(async () => {
      view.rerender(demo(true));
    });
    await act(async () => {
      runtime.ingestSegment({ sourceId: 'mic', id: 'first', text: 'First thought' });
      completeTestTurn(runtime);
    });
    expect(request).toHaveBeenCalledOnce();
    act(() => {
      runtime.ingestSegment({ sourceId: 'mic', id: 'last', text: 'Last delivered thought' });
      runtime.flush();
      view.rerender(demo());
    });
    expect(request.mock.calls[0]![0].signal.aborted).toBe(false);
    await act(async () => {
      completeTestTurn(runtime);
    });
    expect(runtime.pendingTurns$.get().map(turn => turn.text)).toEqual([
      'First thought',
      'Last delivered thought',
    ]);
    const transcriptText = (
      view.container.querySelector('[data-katakit-transcript-turns]')?.shadowRoot ?? transcript
    ).textContent;
    expect(transcriptText).toContain('First thought');
    expect(transcriptText).toContain('Last delivered thought');
    expect(request).toHaveBeenCalledOnce();
    await act(async () => first.resolve(completion('First note')));
    expect(screen.getByText('First note')).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1]![0].body).toContain('Last delivered thought');
    await act(async () => final.resolve(completion('Final note')));
    expect(screen.getByText('Final note')).toBeTruthy();
    expect(runtime.cursor$.get()).toBe(2);
    expect(runtime.pendingTurns$.get()).toEqual([]);
    const history = runtime.events$.getAll();
    await act(async () => {
      view.rerender(demo(true));
      await vi.advanceTimersByTimeAsync(1400);
    });
    expect(connect).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledTimes(2);
    expect(runtime.events$.getAll()).toEqual(history);
    expect(screen.getByRole('region', { name: 'Structured notes output' })).toBe(output);
    expect(screen.getByLabelText('Transcript')).toBe(transcript);
    expect(screen.getByText('First note')).toBeTruthy();
    expect(screen.getByText('Final note')).toBeTruthy();
  } finally {
    view.unmount();
    runtime.close();
  }
});
