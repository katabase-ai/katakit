import type { TranscriptEventListener, TranscriptLine } from '@moonshine-ai/moonshine-wasm';
import { afterEach, expect, it, vi } from 'vitest';
import type { ReqMessage, ResMessage } from './moonshine';

const { load } = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('https://cdn.jsdelivr.net/npm/@moonshine-ai/moonshine-wasm@0.1.6/dist/index.js', () => ({
  ModelArch: { MediumStreaming: 5 },
  Transcriber: { load },
}));

afterEach(() => vi.unstubAllGlobals());

it('loads the selected model, forwards PCM, and emits the final timed segment on stop', async () => {
  const postMessage = vi.fn<(response: ResMessage) => void>();
  const scope = {
    onmessage: null as null | ((event: MessageEvent<ReqMessage>) => Promise<void>),
    postMessage,
  };
  vi.stubGlobal('self', scope);
  await import('./moonshine.worker');
  const send = (data: ReqMessage) => scope.onmessage!(new MessageEvent('message', { data }));

  const model = {
    start: vi.fn(),
    addAudio: vi.fn(),
    addListener: vi.fn<(listener: TranscriptEventListener) => void>(),
    stop: vi.fn(),
    close: vi.fn(),
  };
  load.mockResolvedValue(model);
  await send({ type: 'load', arch: 'medium' });
  expect(load).toHaveBeenCalledWith(expect.objectContaining({ language: 'en', modelArch: 5 }));
  expect(model.start).toHaveBeenCalledOnce();
  load.mock.calls[0]![0].onProgress(3, 10);

  const chunk = new Float32Array([0.25, -0.5]);
  await send({ type: 'addAudioChunk', chunk, sampleRate: 48_000 });
  expect(model.addAudio).toHaveBeenCalledWith(chunk, 48_000);

  const listener = model.addListener.mock.calls[0]![0];
  const line = { text: 'Hi', startTime: 0.5, duration: 0.75 } as TranscriptLine;
  listener.onLineStarted?.({ line });
  listener.onLineTextChanged?.({ line: { ...line, text: 'Hi there' } });
  model.stop.mockImplementation(() =>
    listener.onLineCompleted?.({ line: { ...line, text: 'Hi there.' } })
  );
  await send({ type: 'stop' });
  expect(model.stop).toHaveBeenCalledOnce();
  expect(postMessage.mock.calls.map(([message]) => message)).toEqual([
    { type: 'loading', loaded: 3, total: 10 },
    { type: 'provisionalSegment', text: 'Hi' },
    { type: 'provisionalSegment', text: 'Hi there' },
    { type: 'segment', text: 'Hi there.', startMs: 500, endMs: 1250 },
  ]);
  const error = new Error('Recognition failed');
  listener.onError?.({ error });
  expect(postMessage).toHaveBeenLastCalledWith({ type: 'error', error });
});
