// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { Gallery } from './Gallery';
import { GalleryInferenceProvider, useGalleryInference } from './GalleryInferenceProvider';
import { useGalleryUsage } from './GalleryUsageProvider';
import type { GalleryModelConnect } from './galleryModel';
import {
  bingoDemoDetails,
  wordRushDemoDetails,
  colorClashDemoDetails,
  listExtractionDemoDetails,
  notesDemoDetails,
  transcriptionDemoDetails,
} from './galleryDemoDetails';

afterEach(cleanup);

const renderNavigation = (demos: Parameters<typeof Gallery>[0]['demos']) =>
  render(
    <Gallery
      demos={demos}
      activeDemo={bingoDemoDetails}
      renderLink={({ demo, children, current }) => (
        <a href={demo ? `/demos/${demo.id}` : '/'} aria-current={current ? 'page' : undefined}>
          {children}
        </a>
      )}
    />
  );

test('groups selected demos in section order, preserving host order and the active link', () => {
  renderNavigation([
    notesDemoDetails,
    wordRushDemoDetails,
    bingoDemoDetails,
    transcriptionDemoDetails,
    colorClashDemoDetails,
    listExtractionDemoDetails,
  ]);
  const nav = screen.getByRole('navigation', { name: 'React demos' });
  const groups = within(nav).getAllByRole('group');
  expect(groups.map(group => group.getAttribute('aria-label'))).toEqual([
    'Basics',
    'Games',
    'Meetings',
  ]);
  expect(
    within(nav)
      .getAllByRole('link')
      .map(link => link.textContent)
  ).toEqual([
    'Welcome',
    'Transcription',
    'Word rush',
    'Bingo',
    'Color clash',
    'Structured notes',
    'List extraction',
  ]);
  expect(within(nav).getByRole('link', { name: 'Bingo' }).getAttribute('aria-current')).toBe(
    'page'
  );
});

test('omits empty sections and never shows demos the host did not select', () => {
  renderNavigation([bingoDemoDetails]);
  const nav = screen.getByRole('navigation', { name: 'React demos' });
  expect(
    within(nav)
      .getAllByRole('group')
      .map(group => group.getAttribute('aria-label'))
  ).toEqual(['Games']);
  expect(
    within(nav)
      .getAllByRole('link')
      .map(link => link.textContent)
  ).toEqual(['Welcome', 'Bingo']);
});

test('only cloud-assisted demos get focusable markers when a valid host allowance is exhausted', () => {
  const connectModel = (async () => {
    throw new Error('unused');
  }) as GalleryModelConnect;
  const Report = () => {
    const inference = useGalleryInference();
    const usage = useGalleryUsage();
    const report = (remaining: number, total = 5) =>
      usage?.reportAllowance(connectModel, inference!.owner.getSignal(), { remaining, total });
    return (
      <>
        <button onClick={() => report(1)}>Report partial</button>
        <button onClick={() => report(0, 0)}>Report invalid</button>
        <button onClick={() => report(0)}>Report exhaustion</button>
      </>
    );
  };
  render(
    <GalleryInferenceProvider>
      <Report />
      <Gallery
        demos={[
          transcriptionDemoDetails,
          bingoDemoDetails,
          colorClashDemoDetails,
          wordRushDemoDetails,
          notesDemoDetails,
          listExtractionDemoDetails,
        ]}
        activeDemo={bingoDemoDetails}
        connectModel={connectModel}
        renderLink={({ demo, children }) => (
          <a href={demo ? `/demos/${demo.id}` : '/'}>{children}</a>
        )}
      />
    </GalleryInferenceProvider>
  );
  const nav = within(screen.getByRole('navigation', { name: 'React demos' }));
  expect(nav.queryAllByRole('button', { name: /demo usage exhausted/ })).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Report partial' }));
  expect(nav.queryAllByRole('button', { name: /demo usage exhausted/ })).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Report invalid' }));
  expect(nav.queryAllByRole('button', { name: /demo usage exhausted/ })).toHaveLength(0);
  act(() => fireEvent.click(screen.getByRole('button', { name: 'Report exhaustion' })));
  expect(
    nav
      .getAllByRole('button', { name: /demo usage exhausted/ })
      .map(button => button.getAttribute('aria-label'))
  ).toEqual([
    'Word rush: demo usage exhausted',
    'Structured notes: demo usage exhausted',
    'List extraction: demo usage exhausted',
  ]);
  const marker = nav.getByRole('button', { name: 'Word rush: demo usage exhausted' });
  fireEvent.focus(marker);
  expect(screen.getByRole('tooltip').textContent).toBe(
    'This cloud-assisted demo will not work until you get more credits.'
  );
  expect(screen.getByRole('tooltip').getAttribute('data-align')).toBe('end');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('tooltip')).toBeNull();
  expect(nav.getByRole('link', { name: 'Word rush' }).getAttribute('href')).toBe(
    '/demos/word-rush'
  );
  expect(nav.getByRole('link', { name: 'Bingo' }).getAttribute('href')).toBe('/demos/bingo');
});
