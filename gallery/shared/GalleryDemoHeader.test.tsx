// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { Gallery } from './Gallery';
import { GallerySpeechProvider } from './GallerySpeechProvider';
import { galleryDemos } from './galleryDemos';
import { galleryDataHandling } from './galleryDemoDetails';

// These rendering tests do not run Web Audio. Real worklet loading is checked in browser/copy builds.
vi.mock('../../examples/demos/topic-detection/src/audio/pcm-worklet.ts?worker&url', () => ({
  default: '/test-worklet.js',
}));

afterEach(cleanup);

test.each(galleryDemos)(
  '$title keeps one real header before and after its lazy view and runtime are ready',
  async demo => {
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
    const headerCopy = 'subtitle' in demo ? demo.subtitle : demo.description;
    const description = screen.getByText(headerCopy);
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
    await screen.findByRole(demo.id === 'topic-detection' ? 'combobox' : 'button', {
      name:
        demo.id === 'color-clash'
          ? 'Play'
          : demo.id === 'word-rush'
            ? 'Start round'
            : demo.id === 'topic-detection'
              ? 'Choose audio source'
              : 'Start listening',
    });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toBe(heading);
    expect(screen.getByText(headerCopy)).toBe(description);
    expect(document.querySelector('.gallery-demo-stage')?.getAttribute('aria-busy')).toBe('false');
    expect(screen.queryByText('Loading demo…')).toBeNull();
    view.unmount();
  }
);
