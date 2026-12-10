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

test('switching the source does not start capture or accept consent; Upload file does', async () => {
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
  const source = await screen.findByRole('combobox', { name: 'Audio source' });
  expect(screen.getByRole('img', { name: 'Audio input off' })).toBeTruthy();
  expect(screen.getByText(/By continuing/)).toBeTruthy();
  fireEvent.click(source);
  const clip = screen.getByRole('option', { name: /Upload clip/ });
  fireEvent.pointerEnter(clip);
  expect(accept).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(clip));
  expect(source.textContent).toContain('Upload clip');
  expect(screen.queryByRole('button', { name: 'Upload file' })).toBeNull();
  expect(capture.create).not.toHaveBeenCalled();
  expect(session!.snapshot.modelDownloaded).toBe(false);
  expect(accept).not.toHaveBeenCalled();
  expect(screen.getByText(/By continuing/)).toBeTruthy();
  fireEvent.click(source);
  fireEvent.click(screen.getByRole('button', { name: 'Upload file' }));
  expect(accept).toHaveBeenCalledWith(
    expect.objectContaining({ buttonLabel: 'Upload file', termsUrl: 'https://example.com/terms' })
  );
  expect(screen.queryByText(/By continuing/)).toBeNull();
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
  const picker = await screen.findByRole('combobox', { name: 'Audio source' });
  const runtime = vi.mocked(createTopicDemo).mock.results[0]!.value as ReturnType<
    typeof createTopicDemo
  >;
  await act(async () => {
    await session!.owner.start();
  });
  fireEvent.click(picker);
  fireEvent.click(screen.getByRole('option', { name: /Upload clip/ }));
  await vi.waitFor(() => expect(stop).toHaveBeenCalled());
  expect(dispose).not.toHaveBeenCalled();
  expect(picker.textContent).toContain('Microphone');
  await act(async () => finish());
  await act(async () => fireEvent.click(picker));
  await screen.findByRole('button', { name: 'Upload file' });
  expect(picker.textContent).toContain('Upload clip');
  expect(stop).toHaveBeenCalledOnce();
  expect(dispose).toHaveBeenCalledOnce();
  expect(runtime.state$.get().completed[0]?.text).toBe('Words from the microphone.');
  view.unmount();
  await act(async () => {});
});

test('Choose tab requests sharing in the card click and accepts consent only on that action', async () => {
  const accept = vi.fn();
  capture.prepare.mockImplementation(() => ({
    ready: Promise.reject(new DOMException('Cancelled', 'NotAllowedError')),
    start: vi.fn(),
    stop: async () => {},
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
  const picker = await screen.findByRole('combobox', { name: 'Audio source' });
  fireEvent.click(picker);
  fireEvent.pointerEnter(screen.getByRole('option', { name: 'Tab audio' }));
  expect(screen.getByRole('button', { name: 'Choose tab' }).hasAttribute('disabled')).toBe(true);
  expect(accept).not.toHaveBeenCalled();
  expect(capture.prepare).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(screen.getByRole('option', { name: 'Tab audio' })));
  expect(capture.prepare).not.toHaveBeenCalled();
  expect(accept).not.toHaveBeenCalled();
  fireEvent.click(picker);
  fireEvent.click(screen.getByRole('button', { name: 'Choose tab' }));
  expect(capture.prepare).toHaveBeenCalledOnce();
  expect(picker.getAttribute('aria-expanded')).toBe('false');
  expect(accept).toHaveBeenCalledWith(expect.objectContaining({ buttonLabel: 'Choose tab' }));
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
  await screen.findByRole('combobox', { name: 'Audio source' });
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
