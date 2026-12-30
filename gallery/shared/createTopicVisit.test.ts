// @vitest-environment happy-dom
import { expect, test, vi } from 'vitest';
import { createGallerySpeech } from './createGallerySpeech';
import { createTopicVisit } from './createTopicVisit';

test('a new visit waits for the auxiliary recognizer to drain before closing the topic', async () => {
  const stopping = Promise.withResolvers<void>();
  const drain = Promise.withResolvers<void>();
  const primary = createGallerySpeech({ createTranscriber: vi.fn() });
  const extra = createGallerySpeech({
    createTranscriber: options => {
      let sourceId: string | undefined;
      return {
        load: async () => {},
        start: async input => {
          sourceId = input?.sourceId;
          options.onState({ phase: 'running' });
        },
        stop: async () => {
          stopping.resolve();
          await drain.promise;
          options.onFinal({ sourceId: sourceId!, id: 'last', text: 'Final words' });
        },
        dispose: async () => {},
      };
    },
  });
  const lease = primary.attach(() => createTopicVisit(primary, () => extra));
  const visit = (await lease.ready)!;
  visit.add('microphone', false);
  visit.add('microphone', true);
  await vi.waitFor(() => expect(visit.controls()[1]?.active).toBe(true));
  const close = vi.spyOn(visit.runtime, 'close');
  const release = lease.release();
  const next = vi.fn(() => ({
    ingestSegment: vi.fn(),
    updateProvisional: vi.fn(),
    close: vi.fn(),
  }));
  const incoming = primary.attach(next);
  await stopping.promise;
  expect(close).not.toHaveBeenCalled();
  expect(next).not.toHaveBeenCalled();
  drain.resolve();
  await release;
  await incoming.ready;
  expect(visit.runtime.state$.get().completed.map(turn => turn.text)).toEqual(['Final words']);
  expect(close).toHaveBeenCalledOnce();
  expect(next).toHaveBeenCalledOnce();
  await primary.dispose();
});
