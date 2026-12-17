import mitt from 'mitt';
import { afterEach, expect, it, vi } from 'vitest';
import { loadSdk, type ModelEvents, type RecognizerEvents } from './sdk';
import { vosk } from './vosk';

vi.mock('./sdk', () => ({ loadSdk: vi.fn() }));
afterEach(() => vi.resetAllMocks());

const setup = (grammar?: string[]) => {
  const controller = new AbortController();
  const session = vosk({ grammar }).create();
  const worker = { terminate: vi.fn(), addEventListener: vi.fn() };
  const setWords = vi.fn();
  const acceptWaveformFloat = vi.fn();
  const retrieveFinalResult = vi.fn();
  const created = vi.fn();
  const loading = Promise.withResolvers<void>();
  const modelEvents = mitt<ModelEvents>();
  const results = mitt<RecognizerEvents>();
  vi.mocked(loadSdk).mockResolvedValue({
    worker,
    on(name, handler) {
      modelEvents.on(name, handler);
      if (name === 'load') loading.resolve();
    },
    KaldiRecognizer: class {
      constructor(rate: number, phrases?: string) {
        created(rate, phrases);
      }
      on = results.on;
      setWords = setWords;
      acceptWaveformFloat = acceptWaveformFloat;
      retrieveFinalResult = retrieveFinalResult;
    },
  });
  const pending = session.start(controller.signal);
  const ready = async () => {
    await loading.promise;
    modelEvents.emit('load', { result: true });
    return pending;
  };
  return {
    controller,
    session,
    worker,
    pending,
    loading,
    ready,
    created,
    send: results.emit,
    modelEvents,
    setWords,
    acceptWaveformFloat,
    retrieveFinalResult,
  };
};

it('aborts during the model download and terminates the worker immediately', async () => {
  const { controller, worker, pending, loading } = setup();
  await loading.promise;
  controller.abort();
  await expect(pending).rejects.toBe(controller.signal.reason);
  expect(worker.terminate).toHaveBeenCalledOnce();
});

it('rejects startup when the SDK reports a download error instead of a load event', async () => {
  const { modelEvents, worker, pending, loading } = setup();
  await loading.promise;
  modelEvents.emit('error', { error: 'Download failed' });
  await expect(pending).rejects.toThrow('Download failed');
  expect(worker.terminate).toHaveBeenCalledOnce();
});

it('drains queued speech before closing and keeps word times and confidence', async () => {
  const {
    session,
    ready,
    created,
    setWords,
    acceptWaveformFloat,
    retrieveFinalResult,
    worker,
    send,
  } = setup(['blue', 'green']);
  const draft = vi.fn();
  const segment = vi.fn();
  session.emitter.on('provisionalSegment', draft);
  session.emitter.on('segment', segment);
  const started = await ready();
  const pcm = new Float32Array([0.3, -0.5]);
  for (let i = 0; i < 3; i++) await started.addAudioChunk(pcm, 48_000);
  expect(created).toHaveBeenCalledWith(48_000, '["blue","green"]');
  expect(setWords).toHaveBeenCalledWith(true);
  expect(acceptWaveformFloat).toHaveBeenCalledWith(pcm, 48_000);
  await expect(started.addAudioChunk(pcm, 16_000)).rejects.toThrow('constant sample rate');

  const finished = started.finish();
  expect(started.finish()).toBe(finished);
  expect(retrieveFinalResult).toHaveBeenCalledOnce();
  send('partialresult', { result: { partial: 'blue' } });
  send('partialresult', { result: { partial: 'blue' } });
  expect(draft).toHaveBeenCalledExactlyOnceWith({ text: 'blue' });
  send('result', {
    result: { text: 'blue', result: [{ word: 'blue', start: 0, end: 0.4, conf: 1 }] },
  });
  expect(worker.terminate).not.toHaveBeenCalled();
  send('result', {
    result: {
      text: 'green blue',
      result: [
        { word: 'green', start: 1, end: 1.5, conf: 0.8 },
        { word: 'blue', start: 1.6, end: 2, conf: 1 },
      ],
    },
  });
  await finished;
  expect(segment).toHaveBeenLastCalledWith({
    text: 'green blue',
    startMs: 1000,
    endMs: 2000,
    words: [
      { text: 'green', startMs: 1000, endMs: 1500, confidence: 0.8 },
      { text: 'blue', startMs: 1600, endMs: 2000, confidence: 1 },
    ],
  });
  expect(worker.terminate).toHaveBeenCalledAfter(segment);
  await expect(started.addAudioChunk(pcm, 48_000)).rejects.toThrow('ended');
});

it('rejects a pending finish on recognition failure and ignores late messages', async () => {
  const { controller, worker, ready, send, session } = setup();
  const onError = vi.fn();
  const draft = vi.fn();
  session.emitter.on('error', onError);
  session.emitter.on('provisionalSegment', draft);
  const started = await ready();
  await started.addAudioChunk(new Float32Array([0.5]), 16_000);
  const finished = started.finish();
  send('error', { error: 'Recognition failed' });
  await expect(finished).rejects.toThrow('Recognition failed');
  expect(onError).toHaveBeenCalledWith({ error: new Error('Recognition failed') });
  controller.abort();
  send('partialresult', { result: { partial: 'late' } });
  expect(draft).not.toHaveBeenCalled();
  expect(worker.terminate).toHaveBeenCalledOnce();
});
