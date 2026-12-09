import type { createTopicDemo } from '../src/topic/createTopicDemo';
import type { TopicConnection } from '../src/topic/model';

export const completion = (topic: string | null) => ({
  choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ topic }) } }],
});
export const connection = (
  requestCompletion: TopicConnection['requestCompletion']
): TopicConnection => ({
  model: 'test/model',
  maxBodyBytes: 65536,
  maxOutputTokens: 256,
  requestCompletion,
});
export const turn = (
  runtime: ReturnType<typeof createTopicDemo>,
  text: string,
  id: string = crypto.randomUUID()
) => {
  runtime.ingestSegment({ sourceId: 'microphone', id, text });
  runtime.flush();
};
export const deferred = <T>() => {
  let finish!: (value: T) => void;
  const promise = new Promise<T>(resolve => {
    finish = resolve;
  });
  return { promise, resolve: finish };
};
