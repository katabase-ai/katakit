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
  let speech!: CaptureOptions;
  let sourceId!: string;
  const load = vi.fn(async () => {});
  vi.mocked(createGalleryCapture).mockImplementation(options => {
    speech = options;
    return {
      load,
      start: async input => {
        sourceId = input!.sourceId!;
        options.onState({ phase: 'running' });
      },
      stop: async () => options.onState({ phase: 'ready' }),
      dispose: async () => {},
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
  expect(connect).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Choose audio source: Microphone')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Start listening' }));
  await waitFor(() => expect(connect).toHaveBeenCalledOnce());
  const admission = connect.mock.calls[0]![0];
  expect(admission.verification.isConnected).toBe(true);
  const say = (text: string) =>
    act(() => {
      speech.onFinal({ sourceId, id: crypto.randomUUID(), text });
      speech.onTurnEnd();
    });
  say('Plan a workshop for October');
  await screen.findByText('October workshop');
  expect(requestCompletion.mock.calls[0]![0].body).toContain('Plan a workshop for October');
  fireEvent.click(screen.getByRole('button', { name: 'Confirm topic' }));
  say('Reserve the venue');
  expect(requestCompletion).toHaveBeenCalledOnce();
  requestCompletion.mockRejectedValueOnce(
    new GalleryModelError('Allowance exhausted', { terminal: true })
  );
  fireEvent.click(screen.getByRole('button', { name: 'Resume updates' }));
  await screen.findByText('Allowance exhausted');
  expect(screen.queryByText('Retry connection')).toBeNull();
  expect(requestCompletion.mock.calls[1]![0].body).toContain('Reserve the venue');
  view.unmount();
  expect(admission.signal.aborted).toBe(true);
});
