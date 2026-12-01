import { describe, expect, it, vi } from 'vitest';
import { createTranscriber } from '../../lifecycle/createTranscriber';
import { whisper } from './whisper';
import type { WhisperRequest, WhisperResponse } from './protocol';

class FakeWorker {
  onmessage: Worker['onmessage'] = null;
  onerror: Worker['onerror'] = null;
  onmessageerror: Worker['onmessageerror'] = null;
  requests: WhisperRequest[] = [];
  terminate = vi.fn();
  autoReady = true;
  postMessage = (request: WhisperRequest) => {
    this.requests.push(request);
    if (request.type === 'warmup' && this.autoReady)
      queueMicrotask(() => this.send({ type: 'ready' }));
  };
  send = (data: WhisperResponse) => {
    this.onmessage?.call(this as unknown as Worker, { data } as MessageEvent<WhisperResponse>);
  };
  asWorker = () => this as unknown as Worker;
}

describe('Whisper adapter lifecycle integration', () => {
  it('keeps invalid Whisper alignment unknown instead of substituting processing boundaries', async () => {
    const worker = new FakeWorker();
    const words = vi.fn();
    const model = createTranscriber({
      engine: whisper({ createWorker: worker.asWorker }),
      onWordFinalized: words,
    });
    await model.start({ sourceId: 'clip' });
    model.write(new Float32Array(16000), 16000);
    const stopped = model.stop();
    await vi.waitFor(() =>
      expect(worker.requests.some(message => message.type === 'transcribe')).toBe(true)
    );
    worker.send({
      type: 'transcript',
      id: 0,
      text: 'Hello there',
      words: [
        { text: 'Hello', timestamp: [0.2, 1.98] },
        { text: ' there', timestamp: [-1, 0.8] },
      ],
    });
    await stopped;
    expect(words.mock.calls.map(([word]) => word.audio)).toEqual([
      { audioSourceId: 'clip', startMs: 200, endMs: undefined },
      { audioSourceId: 'clip', startMs: undefined, endMs: 800 },
    ]);
    await model.dispose();
  });
  it('queues Whisper chunks in order, keeps source buffers intact, and drains the partial tail', async () => {
    const worker = new FakeWorker();
    const onFinal = vi.fn();
    const onStop = vi.fn();
    const model = createTranscriber({
      engine: whisper({ createWorker: worker.asWorker }),
      onWordFinalized: onFinal,
      onStop,
    });
    await model.start({ sourceId: 'buffer-source' });
    const audio = new Float32Array(320_032).fill(0.5);
    model.write(audio, 16_000);
    audio.fill(0);
    expect(worker.requests.map(request => request.type)).toEqual(['warmup', 'transcribe']);
    expect(worker.requests[1]).toMatchObject({ id: 0, audio: new Float32Array(160_000).fill(0.5) });
    const stop = model.stop();
    await vi.waitFor(() => expect(onStop).not.toHaveBeenCalled());
    worker.send({
      type: 'transcript',
      id: 0,
      text: 'First.',
      words: [{ text: 'First.', timestamp: [0.5, 0.8] }],
    });
    expect(worker.requests[2]).toMatchObject({ id: 1 });
    worker.send({
      type: 'transcript',
      id: 1,
      text: ' Second.',
      words: [{ text: ' Second.', timestamp: [null, 1] }],
    });
    expect(worker.requests[3]).toMatchObject({ id: 2, audio: new Float32Array(32).fill(0.5) });
    expect(onStop).not.toHaveBeenCalled();
    worker.send({
      type: 'transcript',
      id: 2,
      text: 'Tail.',
      words: [{ text: 'Tail.', timestamp: [0, null] }],
    });
    await stop;
    expect(onFinal.mock.calls.map(([segment]) => segment)).toEqual([
      {
        id: JSON.stringify(['buffer-source', 'whisper', 0, 0]),
        text: 'First.',
        audio: { audioSourceId: 'buffer-source', startMs: 500, endMs: 800 },
      },
      {
        id: JSON.stringify(['buffer-source', 'whisper', 1, 0]),
        text: ' Second.',
        audio: { audioSourceId: 'buffer-source', startMs: undefined, endMs: 11_000 },
      },
      {
        id: JSON.stringify(['buffer-source', 'whisper', 2, 0]),
        text: 'Tail.',
        audio: { audioSourceId: 'buffer-source', startMs: 20_000, endMs: undefined },
      },
    ]);
    expect(onStop).toHaveBeenCalledOnce();
    await model.start({ sourceId: 'another-source' });
    model.write(new Float32Array(16), 16_000);
    const secondStop = model.stop();
    await vi.waitFor(() => expect(worker.requests).toHaveLength(5));
    worker.send({
      type: 'transcript',
      id: 0,
      text: 'Again.',
      words: [{ text: 'Again.', timestamp: [null, null] }],
    });
    await secondStop;
    expect(onFinal.mock.calls.at(-1)?.[0]).toMatchObject({
      audio: { audioSourceId: 'another-source' },
      id: JSON.stringify(['another-source', 'whisper', 0, 0]),
    });
    expect(worker.requests.filter(request => request.type === 'warmup')).toHaveLength(1);
    await Promise.all([model.dispose(), model.dispose()]);
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it('unblocks failed Whisper loading and terminates the failed worker before retry', async () => {
    const first = new FakeWorker();
    first.autoReady = false;
    const next = new FakeWorker();
    const createWorker = vi
      .fn()
      .mockReturnValueOnce(first.asWorker())
      .mockReturnValue(next.asWorker());
    const model = createTranscriber({
      engine: whisper({ createWorker }),
      onWordFinalized: vi.fn(),
    });
    const start = model.start();
    const rejection = (async () => {
      await expect(start).rejects.toThrow('worker crashed');
    })();
    await vi.waitFor(() => expect(first.requests).toHaveLength(1));
    first.send({ type: 'error', message: 'worker crashed' });
    await rejection;
    await model.start();
    expect(first.terminate).toHaveBeenCalledOnce();
    expect(createWorker).toHaveBeenCalledTimes(2);
    await model.dispose();
    expect(next.terminate).toHaveBeenCalledOnce();
  });

  it('disposes a Whisper worker once a pending warmup settles without starting a session', async () => {
    const worker = new FakeWorker();
    worker.autoReady = false;
    const onFinal = vi.fn();
    const model = createTranscriber({
      engine: whisper({ createWorker: worker.asWorker }),
      onWordFinalized: onFinal,
    });
    const start = model.start();
    await vi.waitFor(() => expect(worker.requests).toHaveLength(1));
    const dispose = model.dispose();
    worker.send({ type: 'ready' });
    await Promise.all([start, dispose, model.dispose()]);
    expect(() => model.write(new Float32Array(160_000), 16_000)).toThrow('disposed');
    expect(worker.requests).toHaveLength(1);
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(onFinal).not.toHaveBeenCalled();
  });

  it('unblocks a failed Whisper drain and ignores subsequent results', async () => {
    const worker = new FakeWorker();
    const onFinal = vi.fn();
    const model = createTranscriber({
      engine: whisper({ createWorker: worker.asWorker }),
      onWordFinalized: onFinal,
    });
    await model.start();
    model.write(new Float32Array(16), 16_000);
    const stop = model.stop();
    const rejection = (async () => {
      await expect(stop).rejects.toThrow('inference failed');
    })();
    await vi.waitFor(() => expect(worker.requests).toHaveLength(2));
    worker.send({ type: 'error', message: 'inference failed' });
    await rejection;
    await model.dispose();
    expect(worker.terminate).toHaveBeenCalledOnce();
    worker.send({ type: 'transcript', id: 0, text: 'late' });
    expect(onFinal).not.toHaveBeenCalled();
  });

  it('rejects unsupported Whisper sample rates and releases resources', async () => {
    const worker = new FakeWorker();
    const model = createTranscriber({
      engine: whisper({ createWorker: worker.asWorker }),
      onWordFinalized: vi.fn(),
    });
    await model.start();
    expect(() => model.write(new Float32Array(8), 48_000)).toThrow('16 kHz');
    await vi.waitFor(() => expect(worker.terminate).toHaveBeenCalledOnce());
    await model.dispose();
  });
});
