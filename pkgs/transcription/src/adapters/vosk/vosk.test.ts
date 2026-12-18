import { afterEach, expect, it, vi } from 'vitest';
import { vosk } from './vosk';

afterEach(() => vi.unstubAllGlobals());

// Keep the npm SDK's model, recognizer, and event routing. Only replace its WASM worker.
const setup = () => {
  const messages = new EventTarget();
  const postMessage = vi.fn();
  vi.stubGlobal(
    'Worker',
    class {
      addEventListener = messages.addEventListener.bind(messages);
      postMessage = postMessage;
    }
  );
  const send = (data: unknown) => messages.dispatchEvent(new MessageEvent('message', { data }));
  const controller = new AbortController();
  const session = vosk().create();
  const pending = session.start(controller.signal);
  const ready = async () => {
    send({ event: 'load', result: true });
    return pending;
  };
  return { session, controller, postMessage, send, ready };
};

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
  const { session, controller, postMessage, send, ready } = setup();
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
  controller.abort();
  send({ event: 'partialresult', recognizerId, result: { partial: 'late' } });
  expect(draft).toHaveBeenCalledTimes(2);
});
