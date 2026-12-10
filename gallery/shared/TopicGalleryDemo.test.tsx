// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { MicrophoneOptions } from '@katakit/transcription/browser';
import { afterEach, expect, test, vi } from 'vitest';
import { TopicGalleryDemo } from './TopicGalleryDemo';
import { GallerySpeechProvider, useGallerySpeech } from './GallerySpeechProvider';
import { GalleryModelContext, GalleryModelError } from './galleryModel';
import { createTopicDemo } from '../../examples/demos/topic-detection/src/topic/createTopicDemo';
import { GalleryConsentProvider } from './GalleryConsentProvider';
import { GalleryTermsContext } from './GalleryTermsContext';

const capture = vi.hoisted(() => ({ create: vi.fn(), prepare: vi.fn() }));
vi.mock('../../examples/demos/topic-detection/src/audio/pcm-worklet.ts?worker&url', () => ({
  default: '/test-worklet.js',
}));
vi.mock('@katakit/transcription/browser', async importOriginal => ({
  ...(await importOriginal<typeof import('@katakit/transcription/browser')>()),
  createMicrophoneTranscriber: capture.create,
}));
vi.mock('../../examples/demos/topic-detection/src/audio/mediaCapture', async importOriginal => ({
  ...(await importOriginal<
    typeof import('../../examples/demos/topic-detection/src/audio/mediaCapture')
  >()),
  prepareMediaCapture: (...args: unknown[]) => capture.prepare(...args),
}));
vi.mock('../../examples/demos/topic-detection/src/topic/createTopicDemo', async importOriginal => {
  const original =
    await importOriginal<
      typeof import('../../examples/demos/topic-detection/src/topic/createTopicDemo')
    >();
  return { createTopicDemo: vi.fn(original.createTopicDemo) };
});

test('file option opens chooser and accepts consent; cancellation leaves the prompt', async () => {
  capture.create.mockClear();
  const accept = vi.fn();
  let session: ReturnType<typeof useGallerySpeech>;
  const Observe = () => {
    session = useGallerySpeech();
    return null;
  };
  const view = render(
    <GallerySpeechProvider>
      <Observe />
      <GalleryConsentProvider acceptanceKey="topic-input-test" onAccept={accept}>
        <GalleryTermsContext value="https://example.com/terms">
          <TopicGalleryDemo />
        </GalleryTermsContext>
      </GalleryConsentProvider>
    </GallerySpeechProvider>
  );
  const source = await screen.findByRole('combobox', { name: 'Choose audio source' });
  expect(screen.getByRole('img', { name: 'Audio input off' })).toBeTruthy();
  expect(screen.getByText(/By continuing/)).toBeTruthy();
  fireEvent.click(source);
  const clip = screen.getByRole('option', { name: /Uploaded clip/ });
  fireEvent.pointerEnter(clip);
  expect(accept).not.toHaveBeenCalled();
  const chooser = screen.getByLabelText('Choose audio or video clip') as HTMLInputElement;
  const click = vi.spyOn(chooser, 'click');
  fireEvent.click(clip);
  expect(click).toHaveBeenCalledOnce();
  expect(source.textContent).toContain('Choose audio source');
  expect(screen.queryByRole('button', { name: 'Upload file' })).toBeNull();
  expect(capture.create).not.toHaveBeenCalled();
  expect(session!.snapshot.modelDownloaded).toBe(false);
  expect(accept).toHaveBeenCalledWith(
    expect.objectContaining({ buttonLabel: 'Upload file', termsUrl: 'https://example.com/terms' })
  );
  expect(screen.queryByText(/By continuing/)).toBeNull();
  await act(async () => fireEvent.change(chooser, { target: { files: [] } }));
  expect(source.textContent).toContain('Choose audio source');
  view.unmount();
  await act(async () => {});
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

test('switching sources drains the old capture before making the next source available', async () => {
  let callbacks!: MicrophoneOptions;
  let sourceId = '';
  let finish!: () => void;
  const drain = new Promise<void>(resolve => {
    finish = resolve;
  });
  const stop = vi.fn(async () => {
    await drain;
    callbacks.onFinal({ sourceId, id: 'tail', text: 'Words from the microphone.' });
    callbacks.onStop?.();
    callbacks.onState?.({ phase: 'ready' });
  });
  const dispose = vi.fn(async () => {});
  capture.create.mockImplementation((options: MicrophoneOptions) => {
    callbacks = options;
    return {
      load: async () => {},
      start: async (input: { sourceId: string }) => {
        sourceId = input.sourceId;
        callbacks.onState?.({ phase: 'running' });
      },
      stop,
      dispose,
    };
  });
  let session: ReturnType<typeof useGallerySpeech>;
  const Observer = () => {
    session = useGallerySpeech();
    return null;
  };
  const view = render(
    <GallerySpeechProvider>
      <Observer />
      <TopicGalleryDemo />
    </GallerySpeechProvider>
  );
  const picker = await screen.findByRole('combobox', { name: 'Choose audio source' });
  const runtime = vi.mocked(createTopicDemo).mock.results[0]!.value as ReturnType<
    typeof createTopicDemo
  >;
  await act(async () => {
    await session!.owner.start();
  });
  fireEvent.click(picker);
  fireEvent.click(screen.getByRole('option', { name: /Uploaded clip/ }));
  fireEvent.change(screen.getByLabelText('Choose audio or video clip'), {
    target: { files: [new File(['audio'], 'test.wav')] },
  });
  await vi.waitFor(() => expect(stop).toHaveBeenCalled());
  expect(dispose).not.toHaveBeenCalled();
  expect(picker.textContent).toContain('Choose audio source');
  await act(async () => finish());
  await vi.waitFor(() => expect(picker.textContent).toContain('Uploaded clip'));
  expect(stop).toHaveBeenCalledOnce();
  expect(dispose).toHaveBeenCalledOnce();
  expect(runtime.state$.get().completed[0]?.text).toBe('Words from the microphone.');
  view.unmount();
  await act(async () => {});
});

test('Tab audio option requests sharing and accepts consent; cancellation keeps the prompt', async () => {
  const accept = vi.fn();
  const stop = vi.fn(async () => {});
  capture.prepare.mockImplementation(() => ({
    ready: Promise.reject(new DOMException('Cancelled', 'NotAllowedError')),
    start: vi.fn(),
    stop,
  }));
  const view = render(
    <GallerySpeechProvider>
      <GalleryConsentProvider acceptanceKey="topic-tab-test" onAccept={accept}>
        <GalleryTermsContext value="https://example.com/terms">
          <TopicGalleryDemo />
        </GalleryTermsContext>
      </GalleryConsentProvider>
    </GallerySpeechProvider>
  );
  const picker = await screen.findByRole('combobox', { name: 'Choose audio source' });
  fireEvent.click(picker);
  fireEvent.pointerEnter(screen.getByRole('option', { name: 'Tab audio' }));
  expect(screen.queryByRole('button', { name: 'Choose tab' })).toBeNull();
  expect(accept).not.toHaveBeenCalled();
  expect(capture.prepare).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(screen.getByRole('option', { name: 'Tab audio' })));
  expect(capture.prepare).toHaveBeenCalledOnce();
  expect(picker.getAttribute('aria-expanded')).toBe('false');
  expect(accept).toHaveBeenCalledWith(expect.objectContaining({ buttonLabel: 'Choose tab' }));
  expect(stop).toHaveBeenCalledOnce();
  expect(picker.textContent).toContain('Choose audio source');
  await act(async () => {});
  view.unmount();
  await act(async () => {});
});

test('gallery exit drains the outgoing lease and adapts terminal host failures without retrying', async () => {
  let callbacks!: MicrophoneOptions;
  let sourceId = '';
  let release!: () => void;
  const drain = new Promise<void>(resolve => {
    release = resolve;
  });
  const stop = vi.fn(async () => {
    callbacks.onState?.({ phase: 'stopping' });
    await drain;
    callbacks.onFinal({ sourceId, id: 'tail', text: 'Final words before exit.' });
    callbacks.onStop?.();
    callbacks.onState?.({ phase: 'ready' });
  });
  capture.create.mockImplementation((options: MicrophoneOptions) => {
    callbacks = options;
    return {
      load: async () => callbacks.onState?.({ phase: 'ready' }),
      start: async (input: { sourceId: string }) => {
        sourceId = input.sourceId;
        callbacks.onState?.({ phase: 'running' });
      },
      stop,
      dispose: async () => {},
    };
  });
  let session: ReturnType<typeof useGallerySpeech>;
  const Observer = () => {
    session = useGallerySpeech();
    return null;
  };
  const connect = vi.fn(async () => {
    throw new GalleryModelError('Host allowance exhausted', { terminal: true });
  });
  const view = render(
    <GallerySpeechProvider>
      <GalleryModelContext value={{ connect }}>
        <Observer />
        <TopicGalleryDemo />
      </GalleryModelContext>
    </GallerySpeechProvider>
  );
  await screen.findByRole('combobox', { name: 'Choose audio source' });
  const first = vi.mocked(createTopicDemo).mock.results[0]!.value as ReturnType<
    typeof createTopicDemo
  >;
  const closed = vi.spyOn(first, 'close');
  await act(async () => {
    await session!.owner.start();
  });
  await screen.findByText('Host allowance exhausted');
  expect(connect).toHaveBeenCalledOnce();
  expect(screen.queryByRole('button', { name: 'Retry connection' })).toBeNull();
  view.rerender(
    <GallerySpeechProvider>
      <Observer />
    </GallerySpeechProvider>
  );
  await vi.waitFor(() => expect(stop).toHaveBeenCalled());
  expect(closed).not.toHaveBeenCalled();
  expect(createTopicDemo).toHaveBeenCalledOnce();
  await act(async () => release());
  expect(first.state$.get().completed[0]?.text).toBe('Final words before exit.');
  expect(closed).toHaveBeenCalledOnce();
  expect(createTopicDemo).toHaveBeenCalledOnce();
  expect(screen.queryByText('Final words before exit.')).toBeNull();
  expect(connect).toHaveBeenCalledOnce();
  view.unmount();
  await act(async () => {});
});
