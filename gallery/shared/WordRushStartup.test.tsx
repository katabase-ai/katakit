// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import type { CaptureOptions } from './galleryCapture';
import { Gallery } from './Gallery';
import { GallerySpeechProvider } from './GallerySpeechProvider';
import { WordRushGalleryDemo } from './WordRushGalleryDemo';
import { developmentDemoAlias } from '../demoSourceAlias';
import { wordRushDemoDetails } from './galleryDemoDetails';
import { GalleryConsentProvider } from './GalleryConsentProvider';

const decisions = {
  model: 'typesafe/jev-1.13',
  maxQuestions: 16,
  requestDecision: async ({ body }: { body: string }) => ({
    answers: Object.fromEntries(
      Object.keys(JSON.parse(body).questions).map(key => [
        key,
        key.startsWith('word_')
          ? { type: 'choice', choice: 'begin' }
          : { type: 'noul', noul: 0.99 },
      ])
    ),
  }),
};

const capture = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock('./galleryCapture', async importOriginal => ({
  ...(await importOriginal<typeof import('./galleryCapture')>()),
  createGalleryCapture: (options: CaptureOptions) => capture.create(options),
}));
afterEach(() => {
  cleanup();
  capture.create.mockReset();
  window.sessionStorage.clear();
});

const deferred = <T,>() => {
  let complete!: (value: T) => void;
  const promise = new Promise<T>(resolve => {
    complete = resolve;
  });
  return { promise, resolve: complete };
};
const microphone = () => {
  const ready = deferred<void>();
  let callbacks!: CaptureOptions;
  let disposed = false;
  let sourceId = 'test-mic';
  const start = vi.fn(async (input?: { sourceId?: string }) => {
    sourceId = input?.sourceId ?? sourceId;
    callbacks.onState?.({ phase: 'loading', progress: 0.5 });
    await ready.promise;
    if (!disposed) callbacks.onState?.({ phase: 'running' });
  });
  const stop = vi.fn(async () => {
    callbacks.onFinal({ id: crypto.randomUUID(), sourceId, text: 'seal' });
    callbacks.onStop?.();
    callbacks.onState?.({ phase: 'ready' });
  });
  const dispose = vi.fn(async () => {
    disposed = true;
    ready.resolve();
  });
  capture.create.mockImplementation((options: CaptureOptions) => {
    callbacks = options;
    return { load: async () => {}, start, stop, dispose };
  });
  return {
    ready,
    start,
    stop,
    dispose,
    final: () => callbacks.onFinal({ id: crypto.randomUUID(), sourceId, text: 'seal' }),
  };
};

test('the real gallery adapter has one round action, waits for both services, and drains final speech', async () => {
  const mic = microphone();
  const admission = deferred<{
    model: string;
    maxBodyBytes: number;
    maxOutputTokens: number;
    decisions: typeof decisions;
    requestCompletion: ReturnType<typeof vi.fn>;
  }>();
  const request = vi.fn().mockResolvedValue({
    choices: [
      {
        finish_reason: 'stop',
        message: { content: JSON.stringify({ answers: [{ text: 'Seal', evidence: 'seal' }] }) },
      },
    ],
  });
  const connect = vi.fn(() => admission.promise);
  const view = render(
    <GalleryConsentProvider>
      <GallerySpeechProvider>
        <Gallery
          demos={[wordRushDemoDetails]}
          activeDemo={wordRushDemoDetails}
          connectModel={connect}
          termsUrl="https://example.com/terms"
          onOpenSettings={() => {}}
          renderLink={({ children }) => <a href="#demo">{children}</a>}
        >
          <WordRushGalleryDemo />
        </Gallery>
      </GallerySpeechProvider>
    </GalleryConsentProvider>
  );
  const start = await screen.findByRole('button', { name: 'Start round' });
  expect(screen.getAllByRole('button', { name: 'Start round' })).toHaveLength(1);
  const inGameStart = within(screen.getByLabelText('Collected answers')).queryByRole('button', {
    name: 'Start round',
  });
  // Public gallery copies still use the previous promoted Word Rush view.
  expect(!!inGameStart).toBe(developmentDemoAlias.length > 0);
  expect(start.closest(inGameStart ? '.word-rush-board' : '.word-rush')).not.toBeNull();
  expect(Boolean(screen.queryByRole('button', { name: 'Microphone off' }))).toBe(
    Boolean(inGameStart)
  );
  expect(
    Boolean(screen.queryByRole('button', { name: 'Microphone off' })?.querySelector('svg'))
  ).toBe(Boolean(inGameStart));
  expect(
    within(screen.getByLabelText('Collected answers')).queryByRole('img', {
      name: 'Microphone off',
    })
  ).toBeNull();
  expect(
    within(screen.getByRole('group', { name: 'Demo controls' })).queryByRole('button')
  ).toBeNull();
  expect(screen.queryByRole('button', { name: 'Start listening' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Connect judge' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Configure inference' })).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.getByText('Get the code')).toBeDefined();
  const consent = screen.getByText(/By continuing, you agree/);
  expect(consent.closest('.gallery-capture-action')).toBe(start.closest('.gallery-capture-action'));
  expect(consent.closest('.word-rush-start-control') !== null).toBe(Boolean(inGameStart));
  expect(screen.getByRole('link', { name: 'Terms of Service' }).getAttribute('href')).toBe(
    'https://example.com/terms'
  );
  fireEvent.click(start);
  expect(screen.queryByText(/By continuing, you agree/)).toBeNull();
  const downloading = await screen.findByText('Downloading speech model… 50%');
  expect(downloading.closest('.gallery-capture-action')).toBe(
    start.closest('.gallery-capture-action')
  );
  expect(downloading.closest('.word-rush-start-control') !== null).toBe(Boolean(inGameStart));
  expect(connect).not.toHaveBeenCalled();
  expect(screen.queryByRole('timer')?.textContent ?? null).toBe(inGameStart ? null : '1:00');
  expect(screen.queryByText('Name ocean animals.')).toBeNull();
  await act(async () => {
    mic.ready.resolve();
  });
  expect(connect).toHaveBeenCalledOnce();
  expect(screen.getByText('Connecting judge…')).toBeDefined();
  act(() => mic.final());
  expect(request).not.toHaveBeenCalled();
  expect(screen.queryByRole('timer')?.textContent ?? null).toBe(inGameStart ? null : '1:00');
  expect(screen.queryByText('Name ocean animals.')).toBeNull();
  await act(async () => {
    admission.resolve({
      model: 'test',
      maxBodyBytes: 16384,
      maxOutputTokens: 1024,
      decisions,
      requestCompletion: request,
    });
  });
  const end = screen.getByRole('button', { name: 'Stop round' });
  expect(screen.getAllByRole('button', { name: 'Stop round' })).toHaveLength(1);
  expect(end.querySelector('.gallery-microphone-indicator[data-size="small"]')).not.toBeNull();
  expect(end.closest(inGameStart ? '.word-rush-live-strip' : '.word-rush')).not.toBeNull();
  expect(screen.queryByRole('button', { name: /Pause/ })).toBeNull();
  expect(screen.getByRole('heading', { name: 'Name ocean animals.' })).toBeDefined();
  fireEvent.click(end);
  await screen.findByText(/^seal$/i, { selector: '.word-rush-note p' });
  expect(request).toHaveBeenCalledTimes(developmentDemoAlias.length ? 0 : 1);
  expect(mic.stop).toHaveBeenCalledOnce();
  expect(screen.getByRole('button', { name: 'Next round' })).toBeDefined();
  expect(Boolean(screen.queryByRole('button', { name: 'Microphone off' }))).toBe(
    Boolean(inGameStart)
  );
  view.unmount();
  await act(async () => {});
});

test('the gallery requires a model connection and has no alternative input or judging mode', async () => {
  microphone();
  const view = render(
    <GallerySpeechProvider>
      <Gallery
        demos={[wordRushDemoDetails]}
        activeDemo={wordRushDemoDetails}
        onOpenSettings={() => {}}
        renderLink={({ children }) => <a href="#demo">{children}</a>}
      >
        <WordRushGalleryDemo />
      </Gallery>
    </GallerySpeechProvider>
  );
  const start = await screen.findByRole('button', { name: 'Start round' });
  expect(start.hasAttribute('disabled')).toBe(true);
  fireEvent.click(start);
  expect(capture.create).not.toHaveBeenCalled();
  expect(screen.queryByText(/still transcribe locally/)).toBeNull();
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.queryByText(/Sample practice|typed answers|sample answers count/)).toBeNull();
  expect(screen.queryByRole('timer')?.textContent ?? null).toBe(
    developmentDemoAlias.length ? null : '1:00'
  );
  expect(
    screen.getByRole('heading', {
      name: developmentDemoAlias.length ? 'How many can you name?' : 'Ready when you are.',
    })
  ).toBeDefined();
  view.unmount();
  await act(async () => {});
});

test('a chat-only host cannot reveal a challenge or spend round time without a Jev judge', async () => {
  const mic = microphone();
  mic.ready.resolve();
  const view = render(
    <GallerySpeechProvider>
      <Gallery
        demos={[wordRushDemoDetails]}
        activeDemo={wordRushDemoDetails}
        connectModel={async () => ({
          model: 'chat-only',
          maxBodyBytes: 16384,
          maxOutputTokens: 1024,
          requestCompletion: vi.fn(),
        })}
        renderLink={({ children }) => <a href="#demo">{children}</a>}
      >
        <WordRushGalleryDemo />
      </Gallery>
    </GallerySpeechProvider>
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Start round' }));
  expect(await screen.findByRole('alert')).toHaveProperty(
    'textContent',
    expect.stringContaining('does not provide a Jev judge')
  );
  expect(screen.queryByText('Name ocean animals.')).toBeNull();
  expect(screen.queryByRole('timer')?.textContent ?? null).toBe(
    developmentDemoAlias.length ? null : '1:00'
  );
  expect(mic.stop).toHaveBeenCalledOnce();
  view.unmount();
  await act(async () => {});
});
