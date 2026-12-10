// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { createMicrophoneTranscriber } from '@katakit/transcription/browser';
import { GallerySpeechProvider } from './GallerySpeechProvider';
import { BingoGalleryDemo } from './BingoGalleryDemo';

vi.mock('@katakit/transcription/browser', async importOriginal => ({
  ...(await importOriginal<typeof import('@katakit/transcription/browser')>()),
  createMicrophoneTranscriber: vi.fn(),
}));
afterEach(cleanup);

test('changing Bingo word lists stops and drains capture before dealing a new card', async () => {
  let sourceId: string | undefined;
  let finalText = '';
  const stop = vi.fn(async () => {});
  vi.mocked(createMicrophoneTranscriber).mockImplementation(options => {
    stop.mockImplementation(async () => {
      if (!sourceId) return;
      options.onFinal({ id: 'last', sourceId, text: finalText });
      options.onStop?.();
      options.onState?.({ phase: 'ready' });
      sourceId = undefined;
    });
    return {
      load: async () => {},
      start: async input => {
        sourceId = input?.sourceId;
        options.onState?.({ phase: 'running' });
      },
      stop,
      dispose: async () => {},
    };
  });
  const view = render(
    <GallerySpeechProvider>
      <BingoGalleryDemo />
    </GallerySpeechProvider>
  );
  expect(screen.queryByRole('group', { name: 'Click squares to mark or correct them' })).toBeNull();
  fireEvent.click(await screen.findByRole('button', { name: 'Play' }));
  await screen.findByRole('button', { name: 'Pause' });
  const card = within(
    await screen.findByRole('group', { name: 'Click squares to mark or correct them' })
  );
  const square = card.getAllByRole('button')[0]!;
  expect(card.getAllByRole('button')).toHaveLength(25);
  finalText = square.textContent!;
  const settings = screen.getByText('Settings').closest('summary')!;
  expect(settings.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  fireEvent.click(settings);
  await act(async () => {
    fireEvent.change(screen.getByLabelText('Word list'), { target: { value: 'animals' } });
  });
  expect(stop).toHaveBeenCalledTimes(1);
  expect(await screen.findByRole('button', { name: 'Play' })).toBeDefined();
  expect(screen.queryByRole('group', { name: 'Click squares to mark or correct them' })).toBeNull();
  await act(async () => {
    fireEvent.change(screen.getByLabelText('Word list'), { target: { value: 'us-states' } });
  });
  expect(stop).toHaveBeenCalledTimes(1);
  expect(await screen.findByRole('button', { name: 'Play' })).toBeDefined();
  expect(createMicrophoneTranscriber).toHaveBeenCalledTimes(1);
  view.rerender(<GallerySpeechProvider>{null}</GallerySpeechProvider>);
  view.rerender(
    <GallerySpeechProvider>
      <BingoGalleryDemo />
    </GallerySpeechProvider>
  );
  expect(await screen.findByRole('button', { name: 'Play' })).toBeDefined();
});

test('a pending stop keeps the old Bingo card until capture drains', async () => {
  let resolveStop!: () => void;
  const stopped = new Promise<void>(resolve => (resolveStop = resolve));
  const stop = vi.fn(() => stopped);
  vi.mocked(createMicrophoneTranscriber).mockImplementation(options => ({
    load: async () => {},
    start: async () => options.onState?.({ phase: 'running' }),
    stop: async () => {
      await stop();
      options.onStop?.();
      options.onState?.({ phase: 'ready' });
    },
    dispose: async () => {},
  }));
  render(
    <GallerySpeechProvider>
      <BingoGalleryDemo />
    </GallerySpeechProvider>
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Play' }));
  await screen.findByRole('button', { name: 'Pause' });
  fireEvent.click(screen.getByText('Settings'));
  const picker = screen.getByLabelText('Word list') as HTMLSelectElement;
  expect(picker.value).toBe('meeting');
  fireEvent.change(picker, { target: { value: 'animals' } });
  await act(async () => {
    await Promise.resolve();
  });
  expect(stop).toHaveBeenCalledTimes(1);
  expect(picker.disabled).toBe(true);
  expect(
    screen.getByRole('group', { name: 'Click squares to mark or correct them' })
  ).toBeDefined();
  await act(async () => resolveStop());
  expect((screen.getByLabelText('Word list') as HTMLSelectElement).value).toBe('animals');
  expect(screen.getByRole('button', { name: 'Play' })).toBeDefined();
  expect(screen.queryByRole('group', { name: 'Click squares to mark or correct them' })).toBeNull();
});

test('changing word lists cancels a pending microphone start', async () => {
  let resolveStart!: () => void;
  const starting = new Promise<void>(resolve => (resolveStart = resolve));
  const dispose = vi.fn(async () => {
    resolveStart();
  });
  vi.mocked(createMicrophoneTranscriber).mockImplementation(options => ({
    load: async () => {},
    start: async () => {
      options.onState?.({ phase: 'starting' });
      await starting;
    },
    stop: async () => {},
    dispose,
  }));
  render(
    <GallerySpeechProvider>
      <BingoGalleryDemo />
    </GallerySpeechProvider>
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Play' }));
  await screen.findByRole('button', { name: 'Cancel' });
  expect(screen.queryByRole('group', { name: 'Click squares to mark or correct them' })).toBeNull();
  fireEvent.click(screen.getByText('Settings'));
  await act(async () => {
    fireEvent.change(screen.getByLabelText('Word list'), { target: { value: 'animals' } });
  });
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Play' })).toBeDefined();
  expect((screen.getByLabelText('Word list') as HTMLSelectElement).value).toBe('animals');
});

test('pausing and playing again preserves the current card and its marks', async () => {
  vi.mocked(createMicrophoneTranscriber).mockImplementation(options => ({
    load: async () => {},
    start: async () => options.onState?.({ phase: 'running' }),
    stop: async () => {
      options.onStop?.();
      options.onState?.({ phase: 'ready' });
    },
    dispose: async () => {},
  }));
  render(
    <GallerySpeechProvider>
      <BingoGalleryDemo />
    </GallerySpeechProvider>
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Play' }));
  const card = await screen.findByRole('group', { name: 'Click squares to mark or correct them' });
  const square = within(card).getAllByRole('button')[0]!;
  fireEvent.click(square);
  expect(square.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Play' }));
  await screen.findByRole('button', { name: 'Pause' });
  expect(screen.getByRole('group', { name: 'Click squares to mark or correct them' })).toBe(card);
  expect(square.getAttribute('aria-pressed')).toBe('true');
});
