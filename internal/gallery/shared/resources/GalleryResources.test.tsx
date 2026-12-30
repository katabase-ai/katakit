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
  expect(catalog).not.toHaveProperty('deferred');
  expect(screen.getAllByRole('button', { name: 'Preview' })).toHaveLength(
    catalog.samples.filter(sample => sample.readiness === 'published').length
  );
  click('Video links');
  for (const clip of catalog.clips) {
    const heading = screen.getByRole('heading', { name: `${clip.show} — ${clip.title}` });
    expect(heading.closest('article')?.textContent).toContain(
      `Active speakers: ${clip.activeSpeakers}`
    );
  }
  expect(screen.getAllByText('Watch at source')).toHaveLength(catalog.clips.length);
  fireEvent.click(screen.getAllByText('Copy link')[0]!);
  await screen.findByText('Link copied.');
  expect(write).toHaveBeenCalledWith(catalog.clips[0]!.sourceUrl);
  click('Research collections');
  expect(screen.getAllByText('Visit dataset')).toHaveLength(catalog.collections.length);
  fireEvent.click(screen.getAllByText('View selected excerpts')[0]!);
  const other = catalog.samples.find(sample => sample.sourceId === 'jfk-rice-1962')!;
  screen.getByText('“is that wholesale or retail?”');
  expect(screen.queryByText(other.title)).toBeNull();
  click('Show all excerpts');
  screen.getByText(other.title);
});

test('AMI preview uses inline video and captions while downloads request attachments', () => {
  const { container } = render(<GalleryResources catalog={catalog} />);
  const base = 'https://katakit-samples.katabase.com/ami-design-kickoff/1/';
  const excerpt = screen.getByText('“is that wholesale or retail?”').closest('section')!;
  expect(excerpt.textContent).toContain('Active speakers: 2');
  expect(container.querySelector('video')).toBeNull();
  fireEvent.click(excerpt.querySelector('button')!);
  expect(excerpt.querySelector('video')?.src).toBe(`${base}video.mp4`);
  expect(excerpt.querySelector('track')?.src).toBe(`${base}captions.vtt`);
  expect(excerpt.querySelectorAll('a[download]')).toHaveLength(6);
  for (const link of excerpt.querySelectorAll('a[download]')) {
    expect(link.getAttribute('href')).toMatch(/\?download=1$/);
  }
  expect(screen.queryByText(/^Use in/)).toBeNull();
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
