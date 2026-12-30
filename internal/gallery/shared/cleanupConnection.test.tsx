// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { createCleanupDemo } from '../../examples/demos/transcript-cleanup/src/createCleanupDemo';
import { CleanupDemo } from '../../examples/demos/transcript-cleanup/src/CleanupDemo';
import { cleanupPresets } from '../../examples/demos/transcript-cleanup/src/presets';
import {
  CleanupError,
  type CleanupConnect,
} from '../../examples/demos/transcript-cleanup/src/cleanupModel';
import { GalleryDemoHeader } from './GalleryDemoHeader';
import { GallerySpeechProvider } from './GallerySpeechProvider';
import { CleanupGalleryDemo } from './CleanupGalleryDemo';

const runtimes: ReturnType<typeof createCleanupDemo>[] = [];
const create = () => {
  const runtime = createCleanupDemo();
  runtimes.push(runtime);
  return runtime;
};
const result = (text: string) => ({
  choices: [{ finish_reason: 'stop', message: { content: text } }],
});
afterEach(() => {
  cleanup();
  runtimes.splice(0).forEach(runtime => runtime.close());
});

test('prompt selection never contacts the model; one click produces one labeled result beside unchanged source', async () => {
  const runtime = create();
  const request = vi.fn(async (_input: { body: string; signal: AbortSignal }) =>
    result('Please send the draft to Maya on Friday.')
  );
  const connect: CleanupConnect = vi.fn(async () => ({
    model: 'test',
    maxBodyBytes: 16384,
    maxOutputTokens: 512,
    requestCompletion: request,
  }));
  render(<CleanupDemo runtime={runtime} connect={connect} />);
  expect(screen.queryByRole('button', { name: 'Use sample' })).toBeNull();
  act(() =>
    runtime.ingestSegment({ id: 'one', sourceId: 'mic', text: 'um send the draft Friday' })
  );
  fireEvent.change(screen.getByLabelText('Cleanup prompt'), { target: { value: 'Message' } });
  expect(connect).not.toHaveBeenCalled();
  expect(screen.getByText('um send the draft Friday')).toBeDefined();
  expect(screen.queryByText('Please send the draft to Maya on Friday.')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Run cleanup' }));
  await screen.findByText('Please send the draft to Maya on Friday.');
  expect(connect).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledOnce();
  const sent = JSON.parse(request.mock.calls[0]![0].body);
  expect(sent.messages[0].content).toBe(cleanupPresets.Message.prompt);
  expect(sent.messages[1].content).toContain(runtime.state$.get().transcript);
  expect(screen.getByText('Run with Message')).toBeDefined();
  fireEvent.click(screen.getByText('Prompt used for this result'));
  expect(screen.getAllByText(cleanupPresets.Message.prompt)).toHaveLength(2);
  const source = screen.getByRole('region', { name: 'Original transcript' });
  expect(within(source).getByText(runtime.state$.get().transcript)).toBeDefined();
  fireEvent.change(screen.getByLabelText('Cleanup prompt'), { target: { value: 'Email' } });
  expect(screen.getByText(/previous result/)).toBeDefined();
  expect(request).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('button', { name: 'New dictation' }));
  fireEvent.click(screen.getByRole('button', { name: 'Clear dictation' }));
  expect(screen.getByText('Your words will appear here.')).toBeDefined();
  expect(screen.queryByText('Please send the draft to Maya on Friday.')).toBeNull();
});

test('capture disables remote work and pending responses cannot overwrite source changes', async () => {
  const runtime = create();
  act(() => runtime.ingestSegment({ id: '1', sourceId: 'mic', text: 'original words' }));
  let complete!: (response: unknown) => void;
  let signal!: AbortSignal;
  const connect: CleanupConnect = vi.fn(async () => ({
    model: 'test',
    maxBodyBytes: 16384,
    maxOutputTokens: 512,
    requestCompletion: ({ signal: requestSignal }: { body: string; signal: AbortSignal }) => {
      signal = requestSignal;
      return new Promise(resolve => (complete = resolve));
    },
  }));
  const view = render(<CleanupDemo runtime={runtime} connect={connect} listening />);
  expect((screen.getByRole('button', { name: 'Run cleanup' }) as HTMLButtonElement).disabled).toBe(
    true
  );
  view.rerender(<CleanupDemo runtime={runtime} connect={connect} />);
  fireEvent.click(screen.getByRole('button', { name: 'Run cleanup' }));
  await vi.waitFor(() => expect(complete).toBeDefined());
  act(() => runtime.ingestSegment({ id: '2', sourceId: 'mic', text: 'new words' }));
  expect(signal.aborted).toBe(true);
  await act(async () => complete(result('Late response')));
  expect(screen.queryByText('Late response')).toBeNull();
});

test('terminal model failure survives a clear until the connection changes', async () => {
  const runtime = create();
  const connect: CleanupConnect = vi.fn(async () => {
    throw new CleanupError('Allowance exhausted.', { terminal: true });
  });
  render(<CleanupDemo runtime={runtime} connect={connect} />);
  act(() => runtime.ingestSegment({ id: 'one', sourceId: 'mic', text: 'um send it Friday' }));
  fireEvent.click(screen.getByRole('button', { name: 'Run cleanup' }));
  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', { name: 'New dictation' }));
  fireEvent.click(screen.getByRole('button', { name: 'Clear dictation' }));
  act(() => runtime.ingestSegment({ id: '1', sourceId: 'mic', text: 'fresh words' }));
  expect((screen.getByRole('button', { name: 'Run cleanup' }) as HTMLButtonElement).disabled).toBe(
    true
  );
  expect(connect).toHaveBeenCalledOnce();
});

test('gallery capture controls remain available while selecting prompts and clearing dictation', async () => {
  render(
    <GallerySpeechProvider>
      <GalleryDemoHeader demo={{ title: 'Transcript cleanup' }}>
        <CleanupGalleryDemo />
      </GalleryDemoHeader>
    </GallerySpeechProvider>
  );
  const controls = screen.getByRole('group', { name: 'Demo controls' });
  await within(controls).findByRole('button', { name: 'Start listening' });
  fireEvent.change(screen.getByLabelText('Cleanup prompt'), { target: { value: 'Email' } });
  await within(controls).findByRole('button', { name: 'Start listening' });
  expect(screen.queryByRole('button', { name: 'Use sample' })).toBeNull();
});
