// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { Gallery } from './Gallery';
import { GallerySpeechProvider } from './GallerySpeechProvider';
import { galleryDemos } from './galleryDemos';
import { galleryDataHandling } from './galleryDemoDetails';
import { createGalleryCapture } from './galleryCapture';
import { developmentDemoAlias } from '../demoSourceAlias';

vi.mock('./galleryCapture', async original => ({
  ...(await original<typeof import('./galleryCapture')>()),
  createGalleryCapture: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test.each(['notes', 'list-extraction'])(
  '%s opens the browser chooser on the Tab audio click',
  async id => {
    const { default: Demo } = await galleryDemos.find(demo => demo.id === id)!.load();
    const getDisplayMedia = vi.fn(() => new Promise<MediaStream>(() => {}));
    vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia } });
    vi.stubGlobal(
      'AudioContext',
      class {
        resume = async () => {};
        close = async () => {};
      }
    );
    const start = vi.fn(async () => {});
    vi.mocked(createGalleryCapture).mockReturnValue({
      load: async () => {},
      start,
      stop: async () => {},
      dispose: async () => {},
    });
    render(
      <GallerySpeechProvider>
        <Demo />
      </GallerySpeechProvider>
    );
    const picker = await screen.findByLabelText('Choose audio source: Microphone');
    fireEvent.click(picker);
    fireEvent.click(screen.getByRole('button', { name: 'Microphone' }));
    expect(start).not.toHaveBeenCalled();
    fireEvent.click(picker);
    const tab = screen.getByRole('button', { name: 'Tab audio' });
    fireEvent.pointerEnter(tab);
    expect(getDisplayMedia).not.toHaveBeenCalled();
    fireEvent.click(tab);
    expect(getDisplayMedia).toHaveBeenCalledOnce();
    expect(getDisplayMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: true }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await screen.findByRole('button', { name: 'Start listening' });
    expect(start).not.toHaveBeenCalled();
  }
);

test.each(galleryDemos)(
  '$title keeps one real header before and after its lazy view and runtime are ready',
  async demo => {
    const load = vi.fn(async () => {});
    const start = vi.fn(async () => {});
    vi.mocked(createGalleryCapture).mockReturnValue({
      load,
      start,
      setComparison: vi.fn(),
      stop: async () => {},
      dispose: async () => {},
    });
    const Component = demo.component;
    const view = render(
      <GallerySpeechProvider>
        <Gallery
          demos={galleryDemos}
          activeDemo={demo}
          renderLink={({ children }) => <a href="#demo">{children}</a>}
        >
          <Component />
        </Gallery>
      </GallerySpeechProvider>
    );
    const heading = screen.getByRole('heading', { level: 1 });
    const description = screen.getByText(demo.description);
    expect(heading.textContent).toBe(demo.title);
    expect(
      screen.getByRole('button', {
        name:
          galleryDataHandling(demo.requiredCapabilities).transcribedText === 'cloud'
            ? 'Cloud-assisted'
            : 'On-device',
      })
    ).toBeDefined();
    await act(() => vi.dynamicImportSettled());
    if (demo.id === 'topic-detection') await screen.findByLabelText('Add audio source');
    else
      await screen.findByRole('button', {
        name:
          demo.id === 'color-clash' || (demo.id === 'bingo' && developmentDemoAlias.length > 0)
            ? 'Play'
            : demo.id === 'word-rush'
              ? 'Start round'
              : 'Start listening',
      });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toBe(heading);
    expect(screen.getByText(demo.description)).toBe(description);
    expect(document.querySelector('.gallery-demo-stage')?.getAttribute('aria-busy')).toBe('false');
    expect(screen.queryByText('Loading demo…')).toBeNull();
    // Cleanup waits for Run cleanup; extraction waits for its action; Word rush needs a judge.
    expect(load).toHaveBeenCalledTimes(
      ['transcript-cleanup', 'list-extraction', 'word-rush'].includes(demo.id) ? 0 : 1
    );
    expect(start).not.toHaveBeenCalled();
    view.unmount();
  }
);
