// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { createGalleryCapture } from './galleryCapture';
import { developmentDemoAlias } from '../demoSourceAlias';
import { GallerySpeechProvider } from './GallerySpeechProvider';
import { BingoGalleryDemo } from './BingoGalleryDemo';

vi.mock('./galleryCapture', async importOriginal => ({
  ...(await importOriginal<typeof import('./galleryCapture')>()),
  createGalleryCapture: vi.fn(),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

// Public gallery copies carry the last promoted Bingo snapshot, not this editable UI.

test('Bingo offers capture in both the editable gallery and its pinned copy', async () => {
  vi.mocked(createGalleryCapture).mockImplementation(options => ({
    load: async () => options.onState({ phase: 'ready' }),
    start: async () => options.onState({ phase: 'running' }),
    stop: async () => options.onState({ phase: 'ready' }),
    dispose: async () => {},
  }));
  render(
    <GallerySpeechProvider>
      <BingoGalleryDemo />
    </GallerySpeechProvider>
  );
  expect(
    await screen.findByRole('button', {
      name: developmentDemoAlias.length ? 'Play' : 'Start listening',
    })
  ).toBeDefined();
});

test.skipIf(!developmentDemoAlias.length)(
  'changing Bingo word lists stops and drains capture before dealing a new card',
  async () => {
    let sourceId: string | undefined;
    let finalText = '';
    const stop = vi.fn(async () => {});
    vi.mocked(createGalleryCapture).mockImplementation(options => {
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
    expect(
      screen.queryByRole('group', { name: 'Click squares to mark or correct them' })
    ).toBeNull();
    const start = await screen.findByRole('button', { name: 'Play' });
    const emptyBoard = start.closest('.bingo-board');
    expect(start.closest('.bingo-empty-board')).not.toBeNull();
    expect(emptyBoard?.querySelector('.bingo-grid')).not.toBeNull();
    expect(start.closest('.bingo-game-controls')).toBeNull();
    fireEvent.click(start);
    expect(screen.getByText('Settings')).toBeDefined();
    expect(screen.getByRole('log', { name: 'Live transcript' })).toBeDefined();
    await screen.findByRole('button', { name: 'Pause' });
    const cardElement = await screen.findByRole('group', {
      name: 'Click squares to mark or correct them',
    });
    expect(cardElement.closest('.bingo-board')?.classList.contains('bingo-board--empty')).toBe(
      false
    );
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Pause' }).closest('.bingo-game-controls')
    ).not.toBeNull();
    const card = within(cardElement);
    const square = card.getAllByRole('button')[0]!;
    expect(card.getAllByRole('button')).toHaveLength(25);
    const game = cardElement.closest('.browser-bingo')!;
    const layout = game.closest('.bingo-layout')!;
    const transcript = screen.getByRole('complementary', { name: 'Transcript' });
    expect(layout.children[1]?.contains(transcript)).toBe(true);
    expect(game.contains(transcript)).toBe(false);
    expect(game.lastElementChild).toBe(
      within(game as HTMLElement).getByRole('log', { name: 'Live transcript' })
    );
    finalText = square.textContent!;
    const settings = screen.getByText('Settings').closest('summary')!;
    expect(settings.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    fireEvent.click(settings);
    const choices = within(screen.getByRole('group', { name: 'Word list' }));
    expect(settings.closest('details')?.querySelector('.bingo-settings-menu')).not.toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Word list' })).toBeNull();
    expect(choices.getAllByRole('button')).toHaveLength(7);
    expect(
      choices.getByRole('button', { name: /Meeting phrases/ }).getAttribute('aria-pressed')
    ).toBe('true');
    await act(async () => {
      fireEvent.click(choices.getByRole('button', { name: 'Animals' }));
    });
    expect(stop).toHaveBeenCalledTimes(1);
    expect(settings.closest('details')?.open).toBe(false);
    expect(await screen.findByRole('button', { name: 'Play' })).toBeDefined();
    expect(
      screen.queryByRole('group', { name: 'Click squares to mark or correct them' })
    ).toBeNull();
    fireEvent.click(settings);
    await act(async () => {
      fireEvent.click(choices.getByRole('button', { name: 'US states' }));
    });
    expect(stop).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('button', { name: 'Play' })).toBeDefined();
    expect(createGalleryCapture).toHaveBeenCalledTimes(1);
    view.rerender(<GallerySpeechProvider>{null}</GallerySpeechProvider>);
    view.rerender(
      <GallerySpeechProvider>
        <BingoGalleryDemo />
      </GallerySpeechProvider>
    );
    expect(await screen.findByRole('button', { name: 'Play' })).toBeDefined();
  }
);

test.skipIf(!developmentDemoAlias.length)(
  'live speech appears in the bottom bar and the transcript sidebar',
  async () => {
    let sourceId: string | undefined;
    let provisional: (text: string) => void = () => {};
    let final: (text: string) => void = () => {};
    vi.mocked(createGalleryCapture).mockImplementation(options => {
      provisional = text => options.onProvisional?.(text);
      final = text => options.onFinal({ id: 'spoken', sourceId: sourceId!, text });
      return {
        load: async () => {},
        start: async input => {
          sourceId = input?.sourceId;
          options.onState?.({ phase: 'running' });
        },
        stop: async () => {},
        dispose: async () => {},
      };
    });
    render(
      <GallerySpeechProvider>
        <BingoGalleryDemo />
      </GallerySpeechProvider>
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Play' }));
    const card = await screen.findByRole('group', {
      name: 'Click squares to mark or correct them',
    });
    const bar = screen.getByRole('log', { name: 'Live transcript' });
    const sidebar = screen.getByRole('complementary', { name: 'Transcript' });
    const widget = sidebar.querySelector('[data-katakit-transcript-turns]')?.shadowRoot;
    expect(widget).not.toBeNull();

    act(() => provisional('partial phrase'));
    await waitFor(() => {
      expect(bar.textContent).toContain('partial phrase');
      expect(widget?.textContent).toContain('partial phrase');
    });

    const phrase = within(card).getAllByRole('button')[0]!.textContent!;
    act(() => final(phrase));
    await waitFor(() => {
      expect(bar.textContent).toContain(phrase);
      expect(widget?.textContent).toContain(phrase);
    });
  }
);

test.skipIf(!developmentDemoAlias.length)(
  'a pending stop keeps the old Bingo card until capture drains',
  async () => {
    let resolveStop!: () => void;
    const stopped = new Promise<void>(resolve => (resolveStop = resolve));
    const stop = vi.fn(() => stopped);
    vi.mocked(createGalleryCapture).mockImplementation(options => ({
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
    const choices = within(screen.getByRole('group', { name: 'Word list' }));
    expect(
      choices.getByRole('button', { name: /Meeting phrases/ }).getAttribute('aria-pressed')
    ).toBe('true');
    fireEvent.click(choices.getByRole('button', { name: 'Animals' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(stop).toHaveBeenCalledTimes(1);
    expect(choices.getByRole('button', { name: 'Animals' }).hasAttribute('disabled')).toBe(true);
    expect(
      screen.getByRole('group', { name: 'Click squares to mark or correct them' })
    ).toBeDefined();
    await act(async () => resolveStop());
    fireEvent.click(screen.getByText('Settings'));
    expect(choices.getByRole('button', { name: /Animals/ }).getAttribute('aria-pressed')).toBe(
      'true'
    );
    expect(screen.getByRole('button', { name: 'Play' })).toBeDefined();
    expect(
      screen.queryByRole('group', { name: 'Click squares to mark or correct them' })
    ).toBeNull();
  }
);

test.skipIf(!developmentDemoAlias.length)(
  'changing word lists cancels a pending microphone start',
  async () => {
    let resolveStart!: () => void;
    const starting = new Promise<void>(resolve => (resolveStart = resolve));
    const dispose = vi.fn(async () => {
      resolveStart();
    });
    vi.mocked(createGalleryCapture).mockImplementation(options => ({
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
    expect(
      screen.queryByRole('group', { name: 'Click squares to mark or correct them' })
    ).toBeNull();
    fireEvent.click(screen.getByText('Settings'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Animals' }));
    });
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Play' })).toBeDefined();
    fireEvent.click(screen.getByText('Settings'));
    expect(screen.getByRole('button', { name: /Animals/ }).getAttribute('aria-pressed')).toBe(
      'true'
    );
  }
);

test.skipIf(!developmentDemoAlias.length)(
  'the separate Pause and Resume control preserves the current card and its marks',
  async () => {
    vi.mocked(createGalleryCapture).mockImplementation(options => ({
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
    const card = await screen.findByRole('group', {
      name: 'Click squares to mark or correct them',
    });
    const square = within(card).getAllByRole('button')[0]!;
    fireEvent.click(square);
    expect(square.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    const resume = await screen.findByRole('button', { name: 'Resume' });
    expect(resume.closest('.bingo-game-controls')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
    fireEvent.click(resume);
    await screen.findByRole('button', { name: 'Pause' });
    expect(screen.getByRole('group', { name: 'Click squares to mark or correct them' })).toBe(card);
    expect(square.getAttribute('aria-pressed')).toBe('true');
  }
);

test.skipIf(!developmentDemoAlias.length)(
  'the settings menu dismisses on Escape or an outside click',
  async () => {
    render(
      <GallerySpeechProvider>
        <BingoGalleryDemo />
      </GallerySpeechProvider>
    );
    const settings = (await screen.findByText('Settings')).closest('details')!;
    const trigger = settings.querySelector('summary')!;
    fireEvent.click(trigger);
    expect(settings.open).toBe(true);
    fireEvent.keyDown(settings, { key: 'Escape' });
    expect(settings.open).toBe(false);
    expect(document.activeElement).toBe(trigger);
    fireEvent.click(trigger);
    fireEvent.pointerDown(document.body);
    expect(settings.open).toBe(false);
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: /Meeting phrases/ }));
    expect(settings.open).toBe(false);
  }
);
