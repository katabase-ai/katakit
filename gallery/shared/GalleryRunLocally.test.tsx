// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import {
  bingoDemoDetails,
  sideBySideDemoDetails,
  colorClashDemoDetails,
  notesDemoDetails,
  listExtractionDemoDetails,
  transcriptCleanupDemoDetails,
  wordRushDemoDetails,
} from './galleryDemoDetails';
import { GalleryEventsContext } from './galleryEvents';
import { GalleryRunLocally, runLocallyCommand, runLocallyPrompt } from './GalleryRunLocally';

afterEach(cleanup);

test('the source link and commands use public main and start a standalone copy', () => {
  render(<GalleryRunLocally demo={notesDemoDetails} />);
  expect(
    screen.getByRole('link', { name: 'View the source code for this example' }).getAttribute('href')
  ).toBe('https://github.com/katabase-ai/katakit/tree/main/examples/demos/notes');
  expect(runLocallyCommand(notesDemoDetails)).toBe(
    [
      'npx degit katabase-ai/katakit/examples/demos/notes structured-notes',
      'cd structured-notes',
      'pnpm install',
      'pnpm dev',
    ].join('\n')
  );
  expect(runLocallyCommand(listExtractionDemoDetails)).toContain(
    'npx degit katabase-ai/katakit/examples/demos/list-extraction list-extraction'
  );
  expect(runLocallyCommand(transcriptCleanupDemoDetails)).toContain(
    'npx degit katabase-ai/katakit/examples/demos/transcript-cleanup transcript-cleanup'
  );
  expect(runLocallyPrompt(listExtractionDemoDetails)).toContain(
    'Ask me before you read, create, or edit'
  );
  expect(runLocallyCommand(bingoDemoDetails)).toMatch(
    /^npx degit katabase-ai\/katakit\/examples\/demos\/bingo conversation-bingo\n/
  );
  expect(runLocallyCommand(sideBySideDemoDetails)).toContain(
    'npx degit katabase-ai/katakit/examples/demos/side-by-side-transcription side-by-side-transcription'
  );
  expect(runLocallyCommand(colorClashDemoDetails)).toContain(
    'npx degit katabase-ai/katakit/examples/demos/color-clash color-clash'
  );
});

test('Word rush offers the current standalone copy and its model setup instructions', () => {
  render(<GalleryRunLocally demo={wordRushDemoDetails} />);
  expect(screen.getByText('Get the code')).toBeDefined();
  expect(runLocallyCommand(wordRushDemoDetails)).toBe(
    [
      'npx degit katabase-ai/katakit/examples/demos/word-rush word-rush',
      'cd word-rush',
      'pnpm install',
      'pnpm dev',
    ].join('\n')
  );
  expect(runLocallyPrompt(wordRushDemoDetails)).toContain(
    'Ask me before you read, create, or edit'
  );
});

test('only a demo that calls a model mentions an API key', () => {
  expect(runLocallyPrompt(notesDemoDetails)).toContain('Ask me before you read, create, or edit');
  expect(runLocallyPrompt(bingoDemoDetails)).not.toMatch(/API key/);
  render(<GalleryRunLocally demo={notesDemoDetails} />);
  expect(screen.getByText('Get the code')).toBeDefined();
  expect(screen.getByText(/connecting your own model API key/)).toBeDefined();
  cleanup();
  render(<GalleryRunLocally demo={bingoDemoDetails} />);
  expect(screen.getByText('Get the code')).toBeDefined();
  expect(screen.queryByText(/API key/)).toBeNull();
});

test('Color Clash offers a standalone copy without an API key', () => {
  render(<GalleryRunLocally demo={colorClashDemoDetails} />);
  expect(screen.getByText('Get the code')).toBeDefined();
  expect(runLocallyPrompt(colorClashDemoDetails)).not.toMatch(/API key/);
});

test('copying writes the text and reports which text was copied', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  const report = vi.fn();
  render(
    <GalleryEventsContext value={{ report, setActiveDemo: () => {} }}>
      <GalleryRunLocally demo={notesDemoDetails} />
    </GalleryEventsContext>
  );
  const [command, prompt] = screen.getAllByRole('button', { name: /Copy/ });
  await act(async () => {
    fireEvent.click(command!);
  });
  expect(writeText).toHaveBeenCalledWith(runLocallyCommand(notesDemoDetails));
  expect(report).toHaveBeenCalledWith({ type: 'runLocallyCopied', content: 'command' });
  expect(screen.getByRole('button', { name: /Copied/ })).toBeDefined();
  await act(async () => {
    fireEvent.click(prompt!);
  });
  expect(report).toHaveBeenLastCalledWith({ type: 'runLocallyCopied', content: 'prompt' });
});

test('a blocked clipboard asks the visitor to copy by hand', async () => {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    configurable: true,
  });
  render(<GalleryRunLocally demo={notesDemoDetails} />);
  await act(async () => {
    fireEvent.click(screen.getAllByRole('button', { name: /Copy/ })[0]!);
  });
  expect(screen.getByRole('alert').textContent).toContain('Select the text and copy it');
});

test('a press outside or Escape closes the open panel; a press inside keeps it', () => {
  render(<GalleryRunLocally demo={bingoDemoDetails} />);
  const details = screen.getByText('Get the code').closest('details')!;
  details.open = true;
  fireEvent.pointerDown(screen.getByText('Command'));
  expect(details.open).toBe(true);
  fireEvent.pointerDown(document.body);
  expect(details.open).toBe(false);
  details.open = true;
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(details.open).toBe(false);
});
