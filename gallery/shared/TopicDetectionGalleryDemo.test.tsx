// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { GallerySpeechProvider } from './GallerySpeechProvider';
import { GalleryModelContext, GalleryModelError, type GalleryModelConnect } from './galleryModel';
import { createGalleryCapture, type CaptureOptions } from './galleryCapture';
import { TopicDetectionGalleryDemo } from './TopicDetectionGalleryDemo';

vi.mock('./galleryCapture', async original => ({
  ...(await original<typeof import('./galleryCapture')>()),
  createGalleryCapture: vi.fn(),
}));

afterEach(cleanup);

test('gallery turns drive topic updates through the host and leaving cancels admission', async () => {
  const inputs: { speech: CaptureOptions; sourceId: string; dispose: ReturnType<typeof vi.fn> }[] =
    [];
  const load = vi.fn(async () => {});
  vi.mocked(createGalleryCapture).mockImplementation(options => {
    const source = { speech: options, sourceId: '', dispose: vi.fn(async () => {}) };
    inputs.push(source);
    return {
      load,
      start: async input => {
        source.sourceId = input!.sourceId!;
        options.onState({ phase: 'running' });
      },
      stop: async () => options.onState({ phase: 'ready' }),
      dispose: source.dispose,
    };
  });
  const requestCompletion = vi.fn(async (_input: { body: string; signal: AbortSignal }) => ({
    choices: [{ finish_reason: 'stop', message: { content: '{"topic":"October workshop"}' } }],
  }));
  const connect = vi.fn<GalleryModelConnect>(async () => ({
    model: 'host-model',
    maxBodyBytes: 16384,
    maxOutputTokens: 1024,
    requestCompletion,
  }));
  const view = render(
    <GallerySpeechProvider>
      <GalleryModelContext value={{ connect }}>
        <TopicDetectionGalleryDemo />
      </GalleryModelContext>
    </GallerySpeechProvider>
  );
  await waitFor(() => expect(load).toHaveBeenCalledOnce());
  expect(screen.queryByRole('checkbox', { name: /start on add/i })).toBeNull();
  expect(connect).not.toHaveBeenCalled();
  const add = () => {
    fireEvent.click(screen.getByLabelText('Add audio source'));
    fireEvent.click(screen.getByRole('button', { name: 'Microphone' }));
  };
  add();
  await waitFor(() => expect(connect).toHaveBeenCalledOnce());
  const admission = connect.mock.calls[0]![0];
  expect(admission.verification.isConnected).toBe(true);
  add();
  await waitFor(() => expect(screen.getAllByText('Transcribing')).toHaveLength(2));
  expect(connect).toHaveBeenCalledOnce();
  act(() => {
    inputs[0]!.speech.onProvisional('First draft');
    inputs[1]!.speech.onProvisional('Other draft');
  });
  expect(screen.getByText(/First draft/)).toBeDefined();
  expect(screen.getByText(/Other draft/)).toBeDefined();
  const say = (text: string, index = 0) =>
    act(() => {
      const { speech, sourceId } = inputs[index]!;
      speech.onFinal({ sourceId, id: crypto.randomUUID(), text });
      speech.onTurnEnd();
    });
  say('Plan a workshop for October');
  await screen.findByText('October workshop');
  expect(screen.queryByText(/First draft/)).toBeNull();
  expect(screen.getByText(/Other draft/)).toBeDefined();
  expect(requestCompletion.mock.calls[0]![0].body).toContain('Plan a workshop for October');
  fireEvent.click(screen.getByRole('button', { name: 'Confirm topic' }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Pause' })[0]!);
  await screen.findByRole('button', { name: 'Start' });
  expect(screen.getAllByText('Transcribing')).toHaveLength(1);
  say('Reserve the venue', 1);
  expect(requestCompletion).toHaveBeenCalledOnce();
  requestCompletion.mockRejectedValueOnce(
    new GalleryModelError('Allowance exhausted', { terminal: true })
  );
  fireEvent.click(screen.getByRole('button', { name: 'Resume updates' }));
  await screen.findByText('Allowance exhausted');
  expect(screen.queryByText('Retry connection')).toBeNull();
  expect(requestCompletion.mock.calls[1]![0].body).toContain('Reserve the venue');
  expect(requestCompletion.mock.calls[1]![0].body).toContain('Plan a workshop for October');
  fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]!);
  await waitFor(() => expect(screen.queryByText('Microphone 1')).toBeNull());
  expect(screen.getByText('Transcribing')).toBeDefined();
  view.unmount();
  expect(admission.signal.aborted).toBe(true);
  await waitFor(() => expect(inputs[1]!.dispose).toHaveBeenCalledOnce());
});
