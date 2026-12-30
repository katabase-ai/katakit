import { expect, test, vi } from 'vitest';
import { createCleanupDemo } from '../src/createCleanupDemo';
import type { CleanupConnect } from '../src/cleanupModel';

const completion = (text: string) => ({
  choices: [{ finish_reason: 'stop', message: { content: text } }],
});
const connect =
  (text = 'Clean result'): CleanupConnect =>
  async () => ({
    model: 'test',
    maxBodyBytes: 16384,
    maxOutputTokens: 512,
    requestCompletion: async () => completion(text),
  });
const speech = { id: 'one', sourceId: 'microphone', text: 'um send it Friday' };

test('accepts one result with exact prompt provenance and replays without calling a model', async () => {
  const runtime = createCleanupDemo();
  runtime.ingestSegment(speech);
  runtime.ingestSegment(speech);
  expect(runtime.state$.get().transcript).toBe('um send it Friday');
  await runtime.run('Message', '', connect());
  const before = runtime.state$.get();
  expect(before.result).toMatchObject({
    preset: 'Message',
    text: 'Clean result',
    segmentKeys: ['["microphone","one"]'],
  });
  await runtime.run('Email', '', connect('Email result'));
  expect(runtime.state$.get().result).toMatchObject({
    preset: 'Email',
    text: 'Email result',
  });
  expect(runtime.state$.get().result).not.toHaveProperty('history');
  const history = runtime.events$.getAll();
  const request = vi.fn();
  const replayed = createCleanupDemo({ initialEvents: history });
  expect(replayed.state$.get()).toMatchObject({
    transcript: before.transcript,
    result: runtime.state$.get().result,
    stale: false,
  });
  expect(replayed.events$.getAll()).toHaveLength(history.length);
  expect(request).not.toHaveBeenCalled();
  replayed.ingestSegment({ id: 'two', sourceId: 'microphone', text: 'and ask Maya' });
  expect(replayed.state$.get().stale).toBe(true);
  expect(replayed.state$.get().result?.text).toBe('Email result');
  runtime.close();
  replayed.close();
});

test('clearing dictation removes the source and result without contacting the model', async () => {
  const runtime = createCleanupDemo();
  const request = vi.fn();
  runtime.ingestSegment(speech);
  await runtime.run('Message', '', async () => ({
    model: 'test',
    maxBodyBytes: 16384,
    maxOutputTokens: 512,
    requestCompletion: request.mockResolvedValue(completion('Clean result')),
  }));
  expect(request).toHaveBeenCalledOnce();
  runtime.clear();
  expect(runtime.state$.get().transcript).toBe('');
  expect(runtime.state$.get().result).toBeUndefined();
  expect(request).toHaveBeenCalledOnce();
  runtime.close();
});

test('ignores late results after clear, source changes, cancellation or close', async () => {
  for (const invalidate of [
    (runtime: ReturnType<typeof createCleanupDemo>) => runtime.clear(),
    (runtime: ReturnType<typeof createCleanupDemo>) =>
      runtime.ingestSegment({ id: 'two', sourceId: 'microphone', text: 'new words' }),
    (runtime: ReturnType<typeof createCleanupDemo>) => runtime.cancel(),
    (runtime: ReturnType<typeof createCleanupDemo>) => runtime.close(),
  ]) {
    const runtime = createCleanupDemo();
    runtime.ingestSegment(speech);
    let finish!: (value: unknown) => void;
    const pending = new Promise<unknown>(resolve => (finish = resolve));
    const work = runtime.run('Email', '', async () => ({
      model: 'test',
      maxBodyBytes: 16384,
      maxOutputTokens: 512,
      requestCompletion: () => pending, // Ignore AbortSignal intentionally.
    }));
    invalidate(runtime);
    finish(completion('Too late'));
    await work;
    expect(runtime.events$.getAll().some(event => event.type === 'cleanupAccepted')).toBe(false);
    runtime.close();
  }
});

test('failure retains the last accepted result; malformed histories are rejected', async () => {
  const runtime = createCleanupDemo();
  runtime.ingestSegment(speech);
  await runtime.run('Message', '', connect());
  await runtime.run('Email', '', async () => {
    throw new Error('transport failed');
  });
  expect(runtime.state$.get().result?.text).toBe('Clean result');
  expect(runtime.state$.get().request.error?.message).toMatch(/Cleanup failed/);
  const history = runtime.events$.getAll();
  expect(() =>
    createCleanupDemo({
      initialEvents: [{ ...history[0], meta: { seq: 4, timestamp: new Date() } }],
    })
  ).toThrow(/ordered/);
  expect(() =>
    createCleanupDemo({ initialEvents: [{ ...history[0], segment: { id: 'bad' } }] })
  ).toThrow(/invalid event/);
  expect(() =>
    createCleanupDemo({
      initialEvents: history.map((event, index) =>
        index === 1 && event.type === 'cleanupAccepted'
          ? { ...event, segmentKeys: ['["other","unknown"]'] }
          : event
      ),
    })
  ).toThrow(/unknown transcript/);
  runtime.close();
});
