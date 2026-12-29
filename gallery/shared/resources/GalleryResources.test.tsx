// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { GalleryResources, type ResourceCatalog } from './GalleryResources';
import snapshot from './catalog.generated.json';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const catalog = snapshot as ResourceCatalog;
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

test('the gallery separates external links and filters excerpts by collection', async () => {
  const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  render(<GalleryResources catalog={catalog} />);
  for (const sample of catalog.samples) screen.getByRole('heading', { name: sample.title });
  click('Watch clips');
  expect(screen.getAllByText('Watch at source')).toHaveLength(catalog.clips.length);
  fireEvent.click(screen.getAllByText('Copy link')[0]!);
  await screen.findByText('Link copied.');
  expect(write).toHaveBeenCalledWith(catalog.clips[0]!.sourceUrl);
  click('Research collections');
  expect(screen.getAllByText('Visit dataset')).toHaveLength(catalog.collections.length);
  fireEvent.click(screen.getAllByText('View selected excerpts')[0]!);
  screen.getByText('Design-team kickoff');
  expect(screen.queryByText('The Moon speech')).toBeNull();
  click('Show all excerpts');
  screen.getByText('The Moon speech');
});

const fixture: ResourceCatalog = {
  ...catalog,
  sources: [catalog.sources[0]!],
  samples: (['candidate', 'prepared', 'published', 'retired'] as const).map(readiness => ({
    ...catalog.samples[0]!,
    id: readiness,
    title: `Test ${readiness}`,
    readiness,
    durationMs: 3500,
    artifacts: [
      { kind: 'audio', url: 'https://example.org/test.mp3', mimeType: 'audio/mpeg', bytes: 1024 },
      {
        kind: 'transcript',
        url: 'https://example.org/test.txt',
        mimeType: 'text/plain',
        bytes: 20,
      },
      {
        kind: 'transcript',
        url: 'https://example.org/test.json',
        mimeType: 'application/json',
        bytes: 80,
      },
    ],
  })),
};

test('preview is independent of navigation and only published media gets actions', () => {
  const onSelect = vi.fn();
  const compatibleDemos = vi.fn(() => [{ id: 'test', title: 'Test demo' }]);
  const { container } = render(
    <GalleryResources catalog={fixture} destinations={{ compatibleDemos, onSelect }} />
  );
  expect(screen.getAllByRole('article')).toHaveLength(1);
  expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(4);
  expect(screen.getAllByText(/Download transcript/)).toHaveLength(2);
  screen.getByText('Download audio (audio/mpeg, 1,024 bytes)');
  expect(container.querySelector('audio')).toBeNull();
  click('Preview');
  expect(container.querySelector('audio')?.src).toBe('https://example.org/test.mp3');
  const pause = vi.spyOn(container.querySelector('audio')!, 'pause');
  expect(onSelect).not.toHaveBeenCalled();
  click('Close preview');
  expect(pause).toHaveBeenCalled();
  expect(container.querySelector('audio')).toBeNull();
  click('Use in Test demo');
  expect(onSelect).toHaveBeenCalledWith('test', 'published');
});

test('a host without sample input still offers preview and downloads', () => {
  render(<GalleryResources catalog={fixture} />);
  screen.getByText('Preview');
  expect(screen.queryByText(/^Use in/)).toBeNull();
});
