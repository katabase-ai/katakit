import { expect, it } from 'vitest';
import { createTranscriber, type EngineEvents } from '@katakit/transcription';
import { createTranscriptionDemo } from '../src/transcription/createTranscriptionDemo';

it('connects standalone speech callbacks to local transcript events and turns', async () => {
  const methods = createTranscriptionDemo();
  let sink!: EngineEvents;
  let sourceId = '';
  const input = createTranscriber({
    engine: async callbacks => {
      sink = callbacks;
      return {
        start: id => {
          sourceId = id;
        },
        write: () =>
          sink.onUtteranceAdded?.({
            id: '1',
            content: { kind: 'text', text: 'unfinished' },
            audio: { audioSourceId: sourceId },
          }),
        stop: () =>
          sink.onUtteranceFinalized?.({
            id: '1',
            content: { kind: 'text', text: 'Final words.' },
            audio: { audioSourceId: sourceId, startMs: 0, endMs: 100 },
          }),
        close: () => {},
      };
    },
    ...methods.callbacks,
    onStop: methods.flush,
  });
  await input.start({ sourceId: 'plain-pcm' });
  input.write(new Float32Array(1600), 16_000);
  expect(methods.state$.get().provisional).toBe('unfinished');
  await input.stop();
  expect(methods.state$.get().completedTurns).toMatchObject([
    { startMs: 0, endMs: 100, text: 'Final words.' },
  ]);
  expect(methods.state$.get().provisional).toBeUndefined();
  await input.dispose();
  methods.close();
});
