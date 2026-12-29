import { afterEach, expect, it, vi } from 'vitest';
import { vosk } from './vosk';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// Keep the npm SDK's model, recognizer, and event routing. Only replace its WASM worker.
const setup = (adapter = vosk()) => {
  const messages = new EventTarget();
  const loading = Promise.withResolvers<void>();
  const postMessage = vi.fn(message => {
    if (message.action === 'load') loading.resolve();
  });
  vi.stubGlobal(
    'Worker',
    class {
      addEventListener = messages.addEventListener.bind(messages);
      postMessage = postMessage;
    }
  );
  const send = (data: unknown) => messages.dispatchEvent(new MessageEvent('message', { data }));
  const controller = new AbortController();
  const session = adapter.create();
  const pending = session.start(controller.signal);
  const ready = async () => {
    await loading.promise;
    send({ event: 'load', result: true });
    return pending;
  };
  return { session, controller, postMessage, send, ready };
};

it('waits for queued replies before the final result and reuses the model', async () => {
  const { controller, postMessage, send, ready, session } = setup();
  const input = await ready();
  const events: string[] = [];
  session.emitter.on('*', type => events.push(type));
  const chunk = new Float32Array([0.5]);
  input.addAudioChunk(chunk, 16000);
  input.addAudioChunk(chunk, 16000);
  const { recognizerId } = postMessage.mock.calls.find(([m]) => m.action === 'create')![0];
  const finished = input.finish!();
  expect(input.finish!()).toBe(finished);
  send({ event: 'partialresult', recognizerId, result: { partial: 'draft' } });
  send({ event: 'result', recognizerId, result: { text: '' } });
  expect(postMessage.mock.calls.at(-1)![0].action).toBe('retrieveFinalResult');
  send({ event: 'result', recognizerId, result: { result: [{ word: 'tail', start: 0, end: 1 }] } });
  await finished;
  expect(events).toEqual(['provisionalSegment', 'segment', 'turnEnd']);
  expect(postMessage.mock.calls.at(-1)![0].action).toBe('remove');
  input.addAudioChunk(chunk, 48000);
  expect(postMessage.mock.calls.filter(([m]) => m.action === 'create')).toHaveLength(2);
  const pending = input.finish!();
  controller.abort();
  await expect(pending).rejects.toBe(controller.signal.reason);
});

it('rejects finish on a failed audio command rather than waiting for a missing result', async () => {
  const { controller, postMessage, send, ready } = setup();
  const input = await ready();
  input.addAudioChunk(new Float32Array([0.5]), 16000);
  const { recognizerId } = postMessage.mock.calls.find(([m]) => m.action === 'create')![0];
  send({ event: 'error', recognizerId, error: 'audio failed' });
  await expect(input.finish!()).rejects.toThrow('audio failed');
  controller.abort();
});

it('loads the fixed model and releases it even if no audio arrives', async () => {
  const { controller, postMessage, ready } = setup();
  await ready();
  expect(postMessage).toHaveBeenCalledWith(
    {
      action: 'load',
      modelUrl:
        'https://ccoreilly.github.io/vosk-browser/models/vosk-model-small-en-us-0.15.tar.gz',
    },
    undefined
  );
  controller.abort();
  expect(postMessage).toHaveBeenLastCalledWith({ action: 'terminate' }, undefined);
});

it('keeps zero-delay turn boundaries asynchronous and local to each session', async () => {
  vi.useFakeTimers();
  const adapter = vosk({ turnSilenceMs: 0 });
  const events: string[] = [];
  const start = async (name: string) => {
    const { session, controller, postMessage, send, ready } = setup(adapter);
    session.emitter.on('segment', ({ text }) => events.push(`${name}:${text}`));
    session.emitter.on('turnEnd', () => events.push(`${name}:end`));
    const started = await ready();
    started.addAudioChunk(new Float32Array([0.25]), 16_000);
    const { recognizerId } = postMessage.mock.calls.find(([m]) => m.action === 'create')![0];
    send({
      event: 'result',
      recognizerId,
      result: { text: 'red', result: [{ word: 'red', start: 0, end: 1, conf: 1 }] },
    });
    return controller;
  };
  const first = await start('first');
  const second = await start('second');
  expect(events).toEqual(['first:red', 'second:red']);
  second.abort();
  vi.advanceTimersByTime(0);
  expect(events).toEqual(['first:red', 'second:red', 'first:end']);
  first.abort();
});

it('reuses one recognizer, rejects rate changes, and stops accepting audio on abort', async () => {
  const { controller, postMessage, ready } = setup();
  const started = await ready();
  const pcm = new Float32Array([0.25, -0.5]);
  started.addAudioChunk(pcm, 48_000);
  started.addAudioChunk(pcm, 48_000);
  expect(() => started.addAudioChunk(pcm, 16_000)).toThrow('sample rate mismatch');
  controller.abort();
  expect(() => started.addAudioChunk(pcm, 48_000)).toThrow(controller.signal.reason);
  const commands = postMessage.mock.calls.map(([message]) => message);
  expect(commands.filter(m => m.action === 'create')).toEqual([
    expect.objectContaining({ sampleRate: 48_000 }),
  ]);
  expect(commands.filter(m => m.action === 'audioChunk')).toHaveLength(2);
  expect(commands.slice(-2).map(m => m.action)).toEqual(['remove', 'terminate']);
});

it('deduplicates successive drafts and emits one timed segment per final word', async () => {
  vi.useFakeTimers();
  const { session, controller, postMessage, send, ready } = setup();
  const turnEnd = vi.fn();
  session.emitter.on('turnEnd', turnEnd);
  const draft = vi.fn();
  const segment = vi.fn();
  session.emitter.on('provisionalSegment', draft);
  session.emitter.on('segment', segment);
  const started = await ready();
  started.addAudioChunk(new Float32Array([0.25]), 16_000);
  const { recognizerId } = postMessage.mock.calls.find(([m]) => m.action === 'create')![0];
  expect(postMessage).toHaveBeenCalledWith(
    { action: 'set', recognizerId, key: 'words', value: true },
    undefined
  );
  for (const partial of ['green', 'green', 'green blue']) {
    send({ event: 'partialresult', recognizerId, result: { partial } });
  }
  expect(draft.mock.calls).toEqual([[{ text: 'green' }], [{ text: 'green blue' }]]);
  send({ event: 'result', recognizerId, result: { text: '' } });
  vi.advanceTimersByTime(1400);
  expect(turnEnd).not.toHaveBeenCalled();
  send({
    event: 'result',
    recognizerId,
    result: {
      text: 'green blue',
      result: [
        { word: 'green', start: 1, end: 1.5, conf: 0.8 },
        { word: 'blue', start: 1.6, end: 2, conf: 1 },
      ],
    },
  });
  expect(segment.mock.calls).toEqual([
    [{ text: 'green', startMs: 1000, endMs: 1500 }],
    [{ text: 'blue', startMs: 1600, endMs: 2000 }],
  ]);
  vi.advanceTimersByTime(1399);
  expect(turnEnd).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(turnEnd).toHaveBeenCalledOnce();
  send({
    event: 'result',
    recognizerId,
    result: { text: 'red', result: [{ word: 'red', start: 3, end: 4, conf: 1 }] },
  });
  controller.abort();
  vi.advanceTimersByTime(1400);
  expect(turnEnd).toHaveBeenCalledOnce();
  send({ event: 'partialresult', recognizerId, result: { partial: 'late' } });
  expect(draft).toHaveBeenCalledTimes(2);
});
