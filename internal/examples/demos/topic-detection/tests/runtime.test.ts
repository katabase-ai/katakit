import { afterEach, expect, test, vi } from 'vitest';
import { makeKatakit } from '@katakit/core';
import { makeTranscriptIngestionPlugin } from '@katakit/transcript-ingestion';
import { createTopicDemo } from '../src/topic/createTopicDemo';
import { makeTopicPlugin } from '../src/topic/plugin';
import { TopicRequestError, type TopicConnection } from '../src/topic/model';
import { completion, connection, deferred, turn } from './helpers';

const runtimes: ReturnType<typeof createTopicDemo>[] = [];
const create = (options?: Parameters<typeof createTopicDemo>[0]) => {
  const runtime = createTopicDemo(options);
  runtimes.push(runtime);
  return runtime;
};
afterEach(() => {
  for (const runtime of runtimes.splice(0)) runtime.close();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test('interleaved independent source segments share one replayable conversation', () => {
  const runtime = create();
  runtime.ingestSegment({
    sourceId: 'clip-one',
    id: '1',
    text: 'Plan a neighborhood festival.',
    startMs: 0,
    endMs: 1100,
  });
  runtime.ingestSegment({
    sourceId: 'tab-two',
    id: '1',
    text: 'Invite the local musicians.',
    startMs: 0,
    endMs: 950,
  });
  runtime.flush();
  const before = runtime.state$.get().completed;
  expect(before.map(turn => turn.text)).toEqual([
    'Plan a neighborhood festival.',
    'Invite the local musicians.',
  ]);
  const history = runtime.events$.getAll();
  const restored = create({ initialEvents: history });
  expect(restored.state$.get().completed).toEqual(before);
  expect(restored.events$.getAll()).toEqual(history);
});

test('recognizer turn boundaries complete only the matching source and do not duplicate turns', () => {
  const runtime = create();
  runtime.ingestSegment({ sourceId: 'clip', id: '1', text: 'First thought.' });
  runtime.completeTurnForSource('clip');
  runtime.completeTurnForSource('clip');
  runtime.ingestSegment({ sourceId: 'tab', id: '1', text: 'Second thought.' });
  runtime.completeTurnForSource('clip');
  expect(runtime.state$.get().completed.map(turn => turn.text)).toEqual(['First thought.']);
  expect(runtime.state$.get().current?.text).toBe('Second thought.');
  runtime.completeTurnForSource('tab');
  expect(runtime.state$.get().completed.map(turn => turn.text)).toEqual([
    'First thought.',
    'Second thought.',
  ]);
});

test('unknown and unchanged assessments advance coverage without repeated inference', async () => {
  const runtime = create();
  const request = vi
    .fn()
    .mockResolvedValueOnce(completion(null))
    .mockResolvedValue(completion('Planning a pilot launch'));
  runtime.topic.connect(connection(request));
  turn(runtime, 'Hello there.');
  await vi.waitFor(() => expect(runtime.state$.get().topic.cursor).toBe(1));
  expect(runtime.state$.get().topic.title).toBeNull();
  turn(runtime, 'Let’s plan the pilot launch.');
  await vi.waitFor(() => expect(runtime.state$.get().topic.cursor).toBe(2));
  turn(runtime, 'Yes, exactly.');
  await vi.waitFor(() => expect(runtime.state$.get().topic.cursor).toBe(3));
  expect(runtime.state$.get().topic.title).toBe('Planning a pilot launch');
  expect(request).toHaveBeenCalledTimes(3);
  request.mockResolvedValue(completion(null));
  turn(runtime, 'Hmm.');
  await vi.waitFor(() => expect(runtime.state$.get().topic.cursor).toBe(4));
  expect(runtime.state$.get().topic.title).toBe('Planning a pilot launch');
});

test('single-flight catch-up sends all accumulated conversation, including speech during a request', async () => {
  const runtime = create(),
    pending = deferred<unknown>();
  const request = vi
    .fn()
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValue(completion('Planning a safer launch'));
  runtime.topic.connect(connection(request));
  turn(runtime, 'Launch planning.');
  await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
  turn(runtime, 'Start with a small group.');
  turn(runtime, 'Prepare a rollback plan.');
  expect(request).toHaveBeenCalledOnce();
  pending.resolve(completion('Planning a launch'));
  await vi.waitFor(() => expect(runtime.state$.get().topic.cursor).toBe(3));
  expect(request).toHaveBeenCalledTimes(2);
  const body = JSON.parse(request.mock.calls[1]![0].body);
  expect(JSON.parse(body.messages[1].content).conversation).toEqual([
    'Launch planning.',
    'Start with a small group.',
    'Prepare a rollback plan.',
  ]);
});

test('confirmation freezes the exact displayed title and cancels a late response', async () => {
  const runtime = create(),
    pending = deferred<unknown>();
  const request = vi
    .fn()
    .mockResolvedValueOnce(completion('Planning a pilot'))
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValue(completion('Planning a safer pilot'));
  runtime.topic.connect(connection(request));
  turn(runtime, 'Pilot.');
  await vi.waitFor(() => expect(runtime.state$.get().topic.title).toBe('Planning a pilot'));
  const sequence = runtime.state$.get().topic.titleSequence!;
  expect(runtime.topic.confirm(sequence - 1)).toBe(false);
  turn(runtime, 'A safer pilot.');
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  const signal = request.mock.calls[1]![0].signal;
  expect(runtime.topic.confirm(sequence)).toBe(true);
  expect(signal.aborted).toBe(true);
  turn(runtime, 'Keep the rollout small.');
  pending.resolve(completion('Obsolete response'));
  await Promise.resolve();
  expect(runtime.state$.get().topic.title).toBe('Planning a pilot');
  expect(request).toHaveBeenCalledTimes(2);
  runtime.topic.resume();
  await vi.waitFor(() => expect(runtime.state$.get().topic.title).toBe('Planning a safer pilot'));
  expect(runtime.state$.get().topic.cursor).toBe(3);
});

test('manual edit wins over pending inference and resume can reassess without new speech', async () => {
  const runtime = create(),
    pending = deferred<unknown>();
  const request = vi
    .fn()
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValue(completion('Planning a pilot'));
  runtime.topic.connect(connection(request));
  turn(runtime, 'A pilot launch.');
  await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
  expect(() => runtime.topic.editAndConfirm('   ', null)).toThrow(/length/);
  runtime.topic.editAndConfirm('  Customer pilot  ', null);
  expect(runtime.state$.get().topic).toMatchObject({
    title: 'Customer pilot',
    confirmed: true,
    origin: 'manual',
  });
  runtime.topic.resume();
  // The abandoned transport has not resolved, but its aborted logical request releases the queue.
  await vi.waitFor(() => expect(runtime.state$.get().topic.title).toBe('Planning a pilot'));
  pending.resolve(completion('Must be ignored'));
  await Promise.resolve();
  expect(runtime.state$.get().topic.title).toBe('Planning a pilot');
});

test('replacing a connection rejects late results even from a transport that ignores abort', async () => {
  const runtime = create(),
    pending = deferred<unknown>();
  const old = vi.fn().mockReturnValue(pending.promise),
    fresh = vi.fn().mockResolvedValue(completion('Fresh assessment'));
  runtime.topic.connect(connection(old));
  turn(runtime, 'Some discussion.');
  await vi.waitFor(() => expect(old).toHaveBeenCalledOnce());
  runtime.topic.connect(connection(fresh));
  await vi.waitFor(() => expect(runtime.state$.get().topic.title).toBe('Fresh assessment'));
  pending.resolve(completion('Old assessment'));
  await Promise.resolve();
  expect(runtime.state$.get().topic.title).toBe('Fresh assessment');
  expect(old.mock.calls[0]![0].signal.aborted).toBe(true);
});

test('replay restores transcript, title, provenance and confirmation before start without effects', async () => {
  const runtime = create();
  runtime.topic.connect(connection(async () => completion('Planning a pilot')));
  turn(runtime, 'Plan the pilot.', 'one');
  await vi.waitFor(() => expect(runtime.state$.get().topic.cursor).toBe(1));
  runtime.topic.editAndConfirm('Customer pilot', runtime.state$.get().topic.titleSequence);
  runtime.ingestSegment({ sourceId: 'microphone', id: 'two', text: 'Pending thought.' });
  runtime.updateProvisional('Still speaking');
  const history = runtime.events$.getAll();
  runtime.close();
  vi.useFakeTimers();
  const uuid = vi.spyOn(crypto, 'randomUUID');
  const transcript = makeTranscriptIngestionPlugin();
  const topic = makeTopicPlugin(transcript);
  const kit = makeKatakit({
    existingEvents: history,
    plugins: [transcript.configure({}), topic.configure({})],
  });
  expect(kit.getObservables(topic).content$.get()).toEqual({
    title: 'Customer pilot',
    titleSequence: history.find(event => event.type === 'topicEditedAndConfirmed')!.meta.seq,
    origin: 'manual',
    confirmed: true,
    cursor: 1,
  });
  const restored = create({ initialEvents: history });
  expect(restored.state$.get()).toEqual(runtime.state$.get());
  expect(restored.events$.getAll()).toEqual(history);
  expect(vi.getTimerCount()).toBe(0);
  expect(uuid).not.toHaveBeenCalled();
  restored.ingestSegment({ sourceId: 'microphone', id: 'two', text: 'Duplicate thought.' });
  expect(restored.events$.getAll()).toEqual(history);
  const request = vi.fn().mockResolvedValue(completion('Another topic'));
  restored.topic.connect(connection(request));
  expect(request).not.toHaveBeenCalled();
  restored.close();
});

test('restored pending input stays pending until explicitly flushed; sources deduplicate separately', () => {
  const runtime = create();
  runtime.ingestSegment({ sourceId: 'a', id: 'one', text: 'One' });
  const history = runtime.events$.getAll();
  runtime.close();
  vi.useFakeTimers();
  const restored = create({ initialEvents: history });
  expect(vi.getTimerCount()).toBe(0);
  restored.flush();
  restored.ingestSegment({ sourceId: 'a', id: 'one', text: 'Duplicate' });
  restored.ingestSegment({ sourceId: 'b', id: 'one', text: 'Two' });
  restored.flush();
  expect(restored.state$.get().completed.map(turn => turn.text)).toEqual(['One', 'Two']);
});

test('request failures retry within a bounded policy and speech alone cannot resume a paused failure', async () => {
  vi.useFakeTimers();
  const runtime = create();
  const request = vi.fn().mockRejectedValue(new TopicRequestError('Temporarily unavailable'));
  runtime.topic.connect(connection(request));
  turn(runtime, 'A topic.');
  await vi.runAllTimersAsync();
  expect(request).toHaveBeenCalledTimes(3);
  expect(runtime.state$.get().topic.status).toBe('paused');
  turn(runtime, 'More speech.');
  await vi.runAllTimersAsync();
  expect(request).toHaveBeenCalledTimes(3);
  request.mockResolvedValue(completion('Recovered topic'));
  runtime.topic.retry();
  await vi.runAllTimersAsync();
  expect(runtime.state$.get().topic.cursor).toBe(2);
});

test('terminal allowance failure survives edit, resume, retry and new speech', async () => {
  const runtime = create();
  const request = vi
    .fn()
    .mockRejectedValue(new TopicRequestError('Allowance exhausted', { terminal: true }));
  runtime.topic.connect(connection(request));
  turn(runtime, 'A topic.');
  await vi.waitFor(() => expect(runtime.state$.get().topic.status).toBe('paused'));
  runtime.topic.editAndConfirm('Manual topic', null);
  runtime.topic.resume();
  runtime.topic.retry();
  turn(runtime, 'More.');
  expect(request).toHaveBeenCalledOnce();
  expect(runtime.state$.get().topic.status).toBe('paused');
});

test('oversized whole-conversation requests pause without dropping or sending text', async () => {
  const runtime = create(),
    request = vi.fn();
  runtime.topic.connect({ ...connection(request), maxBodyBytes: 1 });
  turn(runtime, 'A complete thought.');
  await vi.waitFor(() =>
    expect(runtime.state$.get().topic.failure?.policy.code).toBe('context_limit')
  );
  expect(request).not.toHaveBeenCalled();
  expect(runtime.state$.get().completed).toHaveLength(1);
  expect(runtime.state$.get().topic.cursor).toBe(0);
});

test('close cancels requests and rejects late input without affecting another instance', async () => {
  vi.useFakeTimers();
  const runtime = create(),
    other = create(),
    pending = deferred<unknown>();
  const request = vi.fn<TopicConnection['requestCompletion']>().mockReturnValue(pending.promise);
  runtime.topic.connect(connection(request));
  turn(runtime, 'First conversation.');
  await vi.runAllTimersAsync();
  expect(request).toHaveBeenCalledOnce();
  runtime.ingestSegment({ sourceId: 'a', id: 'later', text: 'Unfinished' });
  // Turn endpointing belongs to the recognizer, not this replayable runtime.
  expect(vi.getTimerCount()).toBe(0);
  runtime.close();
  runtime.close();
  expect(vi.getTimerCount()).toBe(0);
  const history = runtime.events$.getAll();
  pending.resolve(completion('Late'));
  await vi.runAllTimersAsync();
  turn(runtime, 'Too late.');
  runtime.updateProvisional('Too late');
  expect(runtime.events$.getAll()).toEqual(history);
  expect(other.state$.get().completed).toEqual([]);
  expect(request.mock.calls[0]![0].signal.aborted).toBe(true);
});
