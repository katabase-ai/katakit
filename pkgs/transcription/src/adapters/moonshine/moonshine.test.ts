import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import { createTranscriber } from '../../lifecycle/createTranscriber';
import type { TranscriptionState } from '../../lifecycle/types';
import type { TranscriptEventListener, TranscriptLine } from '@moonshine-ai/moonshine-wasm';
import { moonshine as moonshineEngine, type MoonshineOptions } from './moonshine';

const moonshine = () => {
  const listeners: TranscriptEventListener[] = [];
  const stream = {
    start: vi.fn(),
    stop: vi.fn(),
    close: vi.fn(),
    addAudio: vi.fn(),
    transcribe: vi.fn(),
    addListener: (listener: TranscriptEventListener) => listeners.push(listener),
  };
  const model = { createStream: vi.fn(() => stream), close: vi.fn() };
  const load = vi.fn(async () => model);
  const sdk = { Transcriber: { load } } as unknown as Awaited<
    ReturnType<MoonshineOptions['loadSdk']>
  >;
  const options: MoonshineOptions = { loadSdk: async () => sdk };
  const line = (text: string) =>
    ({ id: '1', text, startTime: 0.5, duration: 0.75 }) as TranscriptLine;
  return { options, sdk, load, stream, model, listeners, line };
};

describe('Moonshine adapter lifecycle integration', () => {
  it('forwards changed Moonshine post-final snapshots under the same utterance ID', async () => {
    const mock = moonshine();
    const finalized = vi.fn();
    const updated = vi.fn();
    const model = createTranscriber({
      engine: moonshineEngine(mock.options),
      onUtteranceFinalized: finalized,
      onUtteranceUpdated: updated,
    });
    await model.start({ sourceId: 'source' });
    const listener = mock.listeners[0]!;
    listener.onLineCompleted?.({ line: mock.line('Jon') });
    listener.onLineTextChanged?.({ line: mock.line('John') });
    listener.onLineCompleted?.({ line: mock.line('John') });
    expect(finalized).toHaveBeenCalledTimes(1);
    expect(updated).toHaveBeenCalledWith(
      expect.objectContaining({
        id: finalized.mock.calls[0]![0].id,
        content: { kind: 'text', text: 'John' },
      })
    );
    await model.dispose();
  });
  it('loads once, normalizes Moonshine results, and drains before notifying stop', async () => {
    expectTypeOf<typeof import('@moonshine-ai/moonshine-wasm')>().toMatchTypeOf<
      Awaited<ReturnType<MoonshineOptions['loadSdk']>>
    >();
    const mock = moonshine();
    const finals: import('@katakit/transcript-ingestion').Utterance[] = [];
    let provisional = '';
    const onStop = vi.fn();
    const phases: TranscriptionState['phase'][] = [];
    const model = createTranscriber({
      engine: moonshineEngine({ ...mock.options, model: 'medium' }),
      onState: ({ phase }) => phases.push(phase),
      onUtteranceAdded: unit => {
        if (unit.content.kind === 'text') provisional = unit.content.text;
      },
      onUtteranceFinalized: unit => finals.push(unit),
      onStop,
    });
    await Promise.all([
      model.load(),
      model.start({ sourceId: 'pcm-source' }),
      model.start({ sourceId: 'ignored' }),
    ]);
    expect(mock.load).toHaveBeenCalledTimes(1);
    expect(mock.load).toHaveBeenCalledWith(
      expect.objectContaining({ language: 'en', modelArch: 5 })
    );
    expect(mock.model.createStream).toHaveBeenCalledTimes(1);
    const audio = new Float32Array([0.1, 0.2]);
    model.write(audio, 48_000);
    expect(mock.stream.addAudio).toHaveBeenCalledWith(audio, 48_000);
    expect(mock.stream.transcribe).toHaveBeenCalledOnce();
    const listener = mock.listeners[0]!;
    listener.onLineStarted?.({ line: mock.line('preview') });
    expect(provisional).toBe('preview');
    mock.stream.stop.mockImplementation(() => {
      listener.onLineCompleted?.({ line: mock.line('Final.') });
      listener.onLineCompleted?.({ line: mock.line('Final.') });
    });
    await Promise.all([model.stop(), model.stop()]);
    expect(finals).toHaveLength(1);
    expect(onStop).toHaveBeenCalledOnce();
    expect(finals[0]).toMatchObject({
      id: JSON.stringify(['pcm-source', 'moonshine', '1']),
      content: { kind: 'text', text: 'Final.' },
      audio: { audioSourceId: 'pcm-source', startMs: 500, endMs: 1250 },
    });
    expect(mock.stream.stop).toHaveBeenCalledOnce();
    expect(mock.stream.close).toHaveBeenCalledOnce();
    await model.start({ sourceId: 'second-source' });
    await model.stop();
    expect(mock.load).toHaveBeenCalledOnce();
    await Promise.all([model.dispose(), model.dispose()]);
    await expect(model.start()).rejects.toMatchObject({ code: 'disposed' });
    expect(mock.model.close).toHaveBeenCalledOnce();
    expect(mock.model.createStream).toHaveBeenCalledTimes(2);
    expect(phases).toContain('running');
  });

  it('waits for a pending load on disposal and suppresses late results', async () => {
    const mock = moonshine();
    const loading = Promise.withResolvers<Awaited<ReturnType<MoonshineOptions['loadSdk']>>>();
    const loadSdk = vi.fn(() => loading.promise);
    const onFinal = vi.fn();
    const onState = vi.fn();
    const model = createTranscriber({
      engine: moonshineEngine({ ...mock.options, loadSdk }),
      onUtteranceFinalized: onFinal,
      onState,
    });
    const start = model.start();
    await vi.waitFor(() => expect(loadSdk).toHaveBeenCalledOnce());
    const dispose = model.dispose();
    const stateCalls = onState.mock.calls.length;
    loading.resolve(mock.sdk);
    await Promise.all([start, dispose]);
    expect(mock.model.createStream).not.toHaveBeenCalled();
    expect(mock.model.close).toHaveBeenCalledOnce();
    expect(onState).toHaveBeenCalledTimes(stateCalls);
    expect(onFinal).not.toHaveBeenCalled();
  });

  it('closes a failed Moonshine stream and allows model loading to be retried', async () => {
    const mock = moonshine();
    const states: TranscriptionState[] = [];
    const model = createTranscriber({
      engine: moonshineEngine(mock.options),
      onUtteranceFinalized: vi.fn(),
      onState: state => states.push(state),
    });
    await model.start();
    mock.stream.transcribe.mockImplementationOnce(() => {
      throw new Error('recognition failed');
    });
    expect(() => model.write(new Float32Array(8), 16_000)).toThrow('recognition failed');
    await vi.waitFor(() => expect(mock.model.close).toHaveBeenCalledOnce());
    expect(mock.stream.close).toHaveBeenCalledOnce();
    expect(states.at(-1)).toMatchObject({
      phase: 'error',
      error: { code: 'recognition-failed', message: 'recognition failed' },
    });
    await model.start();
    expect(mock.load).toHaveBeenCalledTimes(2);
    await model.dispose();
  });

  it('rejects a failed load and supports retry', async () => {
    const mock = moonshine();
    const loadSdk = vi
      .fn()
      .mockRejectedValueOnce(new Error('download failed'))
      .mockResolvedValue(mock.sdk);
    const model = createTranscriber({
      engine: moonshineEngine({ ...mock.options, loadSdk }),
      onUtteranceFinalized: vi.fn(),
    });
    await expect(model.load()).rejects.toThrow('download failed');
    await model.start();
    expect(loadSdk).toHaveBeenCalledTimes(2);
    await model.dispose();
  });
});
