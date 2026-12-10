import { expect, it, vi } from 'vitest';
import { createMoonshineTranscriber } from './moonshine';
import type { ReqMessage, ResMessage } from './moonshine.worker';

const { worker } = vi.hoisted(() => ({
  worker: {
    onmessage: null as null | ((event: MessageEvent<ResMessage>) => void),
    postMessage: vi.fn<(message: ReqMessage) => void>(),
  },
}));
vi.mock('./moonshine.worker?worker&inline', () => ({
  default: class {
    constructor() {
      return worker;
    }
  },
}));

it('sends ordered commands with the original sample rates and routes worker events by type', async () => {
  const transcriber = await createMoonshineTranscriber(4);
  const loading = vi.fn();
  const provisional = vi.fn();
  const segment = vi.fn();
  const onError = vi.fn();
  transcriber.emitter.on('loading', loading);
  transcriber.emitter.on('provisionalSegment', provisional);
  transcriber.emitter.on('segment', segment);
  transcriber.emitter.on('error', onError);
  const first = new Float32Array([0.25]);
  const second = new Float32Array([-0.5]);
  transcriber.start();
  transcriber.addAudioChunk(first, 48_000);
  transcriber.addAudioChunk(second, 16_000);
  transcriber.stop();
  expect(worker.postMessage.mock.calls.map(([message]) => message)).toEqual([
    { type: 'load', arch: 4 },
    { type: 'addAudioChunk', chunk: first, sampleRate: 48_000 },
    { type: 'addAudioChunk', chunk: second, sampleRate: 16_000 },
    { type: 'stop' },
  ]);

  const receive = (data: ResMessage) => worker.onmessage!(new MessageEvent('message', { data }));
  receive({ type: 'loading', loaded: 1, total: 2 });
  receive({ type: 'provisionalSegment', text: 'Hi' });
  receive({ type: 'segment', text: 'Hi.', startMs: 500, endMs: 1250 });
  const error = new Error('Recognition failed');
  receive({ type: 'error', error });
  expect(loading).toHaveBeenCalledWith({ loaded: 1, total: 2 });
  expect(provisional).toHaveBeenCalledWith({ text: 'Hi' });
  expect(segment).toHaveBeenCalledWith({ text: 'Hi.', startMs: 500, endMs: 1250 });
  expect(onError).toHaveBeenCalledWith({ error });
});
