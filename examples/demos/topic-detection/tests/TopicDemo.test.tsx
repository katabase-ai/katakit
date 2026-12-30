// @vitest-environment happy-dom
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { TopicDemo } from '../src/topic/TopicDemo';
import { createTopicDemo } from '../src/topic/createTopicDemo';
import { TopicRequestError, type TopicConnection } from '../src/topic/model';
import { completion, connection, deferred, turn } from './helpers';

const runtimes: ReturnType<typeof createTopicDemo>[] = [];
const create = () => {
  const runtime = createTopicDemo();
  runtimes.push(runtime);
  return runtime;
};
afterEach(() => {
  cleanup();
  for (const runtime of runtimes.splice(0)) runtime.close();
});

test('admission starts with listening; pause drains into the same connection and a changed host cancels it', async () => {
  const runtime = create(),
    pending = deferred<unknown>();
  const request = vi.fn().mockResolvedValue(completion('Launch planning'));
  const connect = vi.fn(async () => connection(request));
  const props = { runtime, connect };
  const view = render(<TopicDemo {...props} />);
  act(() => turn(runtime, 'Launch planning.'));
  expect(connect).not.toHaveBeenCalled();
  view.rerender(<TopicDemo {...props} listening />);
  await screen.findByText('Launch planning');
  view.rerender(<TopicDemo {...props} />);
  act(() => turn(runtime, 'Final speech delivered while stopping.'));
  await vi.waitFor(() => expect(runtime.state$.get().topic.cursor).toBe(2));
  expect(connect).toHaveBeenCalledOnce();
  request.mockReturnValueOnce(pending.promise);
  act(() => turn(runtime, 'Keep the next request pending.'));
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(3));
  const nextRequest = vi.fn().mockResolvedValue(completion('New connection topic'));
  const nextConnect = vi.fn(async () => connection(nextRequest));
  view.rerender(<TopicDemo {...props} connect={nextConnect} listening />);
  await screen.findByText('New connection topic');
  expect(request.mock.calls[2]![0].signal.aborted).toBe(true);
  await act(async () => pending.resolve(completion('Obsolete topic')));
  expect(screen.queryByText('Obsolete topic')).toBeNull();
});

test('editing keeps its draft during a model update; save confirms and resume catches up', async () => {
  const runtime = create();
  const request = vi
    .fn()
    .mockResolvedValueOnce(completion('Launch planning'))
    .mockResolvedValue(completion('Planning a pilot'));
  const connect = async () => connection(request);
  render(<TopicDemo runtime={runtime} connect={connect} listening />);
  act(() => turn(runtime, 'Plan the launch.'));
  await screen.findByText('Launch planning');
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  const draft = screen.getByRole('textbox');
  fireEvent.change(draft, { target: { value: 'My own topic' } });
  act(() => turn(runtime, 'Start with a pilot.'));
  await vi.waitFor(() => expect(runtime.state$.get().topic.title).toBe('Planning a pilot'));
  expect((draft as HTMLTextAreaElement).value).toBe('My own topic');
  fireEvent.click(screen.getByRole('button', { name: 'Save and confirm' }));
  expect(screen.getByRole('heading', { name: 'My own topic' })).toBeTruthy();
  expect(screen.getByText('Your title is confirmed')).toBeTruthy();
  act(() => turn(runtime, 'More speech while confirmed.'));
  expect(request).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button', { name: 'Resume updates' }));
  await screen.findByRole('heading', { name: 'Planning a pilot' });
  expect(runtime.state$.get().topic.cursor).toBe(3);
  const articles = screen.getByLabelText('Transcript').querySelectorAll('article');
  expect(articles[0]?.textContent).toContain('More speech while confirmed.');
  expect(articles[0]?.querySelector('time')?.textContent).toBe('00:00');
});

test('cancel does not edit content', () => {
  const runtime = create();
  runtime.topic.editAndConfirm('Manual title', null);
  render(<TopicDemo runtime={runtime} />);
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Discard this' } });
  fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
  expect(runtime.state$.get().topic.title).toBe('Manual title');
});

test('leaving aborts pending admission and never uses its late connection', async () => {
  const runtime = create(),
    pending = deferred<TopicConnection>();
  const connect = vi.fn(() => pending.promise),
    request = vi.fn();
  const view = render(<TopicDemo runtime={runtime} connect={connect} listening />);
  act(() => turn(runtime, 'A topic.'));
  view.unmount();
  await act(async () => pending.resolve(connection(request)));
  expect(request).not.toHaveBeenCalled();
});

test('Strict Mode and expired admission reconnect without losing transcript or starting duplicate inference', async () => {
  const runtime = create();
  const stale = vi
    .fn()
    .mockRejectedValue(new TopicRequestError('Expired session', { restart: true }));
  const fresh = vi.fn().mockResolvedValue(completion('Recovered topic'));
  // Strict Mode's first admission is cancelled, so allow the second admission the stale transport too.
  let used = false;
  const connect = vi.fn(async () =>
    connection(async input => {
      if (!used) {
        used = true;
        return stale(input);
      }
      return fresh(input);
    })
  );
  render(
    <StrictMode>
      <TopicDemo runtime={runtime} connect={connect} listening />
    </StrictMode>
  );
  act(() => turn(runtime, 'Retain this conversation.'));
  await screen.findByText('Recovered topic');
  expect(stale).toHaveBeenCalledOnce();
  expect(fresh).toHaveBeenCalledOnce();
  expect(runtime.state$.get().completed).toHaveLength(1);
});

test('terminal failures preserve transcription and do not offer a retry that restores allowance', async () => {
  const runtime = create();
  const request = vi
    .fn()
    .mockRejectedValue(new TopicRequestError('Allowance exhausted', { terminal: true }));
  render(<TopicDemo runtime={runtime} connect={async () => connection(request)} listening />);
  act(() => turn(runtime, 'A topic.'));
  await screen.findByText('Allowance exhausted');
  expect(screen.queryByRole('button', { name: 'Retry connection' })).toBeNull();
  act(() => turn(runtime, 'Still transcribing.'));
  expect(runtime.state$.get().completed).toHaveLength(2);
  expect(request).toHaveBeenCalledOnce();
});
