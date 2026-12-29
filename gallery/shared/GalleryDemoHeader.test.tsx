// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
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

afterEach(cleanup);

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
    // This host has no judge connection, so Word rush cannot start a round.
    expect(load).toHaveBeenCalledTimes(['list-extraction', 'word-rush'].includes(demo.id) ? 0 : 1);
    expect(start).not.toHaveBeenCalled();
    view.unmount();
  }
);
