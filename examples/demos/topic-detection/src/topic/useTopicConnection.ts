import { useCallback, useEffect, useRef, useState } from 'react';
import { delay } from 'es-toolkit';
import type { createTopicDemo } from './createTopicDemo';
import { TopicRequestError, type TopicConnection } from './model';

type Admission =
  | { type: 'idle' | 'connecting' | 'connected'; error?: never }
  | { type: 'failed'; error: TopicRequestError };

/** Admission starts with listening. Stop retains the connection for the final drained turn. */
export const useTopicConnection = ({
  runtime,
  connect,
  listening = false,
}: {
  runtime: ReturnType<typeof createTopicDemo>;
  connect?: (input: { signal: AbortSignal }) => Promise<TopicConnection>;
  listening?: boolean;
}) => {
  const [admission, setAdmission] = useState<Admission>({ type: 'idle' });
  const owner = useRef<{ lifetime: AbortController; admission: Admission }>(undefined);
  const restarts = useRef(0);
  useEffect(() => {
    owner.current = { lifetime: new AbortController(), admission: { type: 'idle' } };
    setAdmission(owner.current.admission);
    return () => {
      owner.current?.lifetime.abort();
      owner.current = undefined;
      runtime.topic.pause();
    };
  }, [runtime, connect]);

  const connectModel = useCallback(async () => {
    if (!owner.current || owner.current.admission.type === 'connecting' || !connect) return;
    owner.current.lifetime.abort();
    runtime.topic.pause();
    const current = {
      lifetime: new AbortController(),
      admission: { type: 'connecting' } as Admission,
    };
    owner.current = current;
    const update = (next: Admission) => {
      if (owner.current !== current) return;
      current.admission = next;
      setAdmission(next);
    };
    update({ type: 'connecting' });
    for (let attempt = 0; ; attempt++) {
      try {
        const connection = await connect({ signal: current.lifetime.signal });
        if (owner.current !== current || current.lifetime.signal.aborted) return;
        runtime.topic.connect(connection);
        update({ type: 'connected' });
        return;
      } catch (error) {
        if (current.lifetime.signal.aborted) return;
        const failure =
          error instanceof TopicRequestError
            ? error
            : new TopicRequestError('Topic detection could not connect.');
        if (failure.policy.terminal || attempt >= (failure.policy.retryLimit ?? 2)) {
          update({ type: 'failed', error: failure });
          return;
        }
        try {
          await delay(failure.policy.retryAfterMs ?? 300, { signal: current.lifetime.signal });
        } catch {
          return;
        }
      }
    }
  }, [connect, runtime]);

  useEffect(() => {
    if (!listening) return;
    restarts.current = 0;
    const current = owner.current?.admission;
    if (current?.type === 'idle' || (current?.type === 'failed' && !current.error.policy.terminal))
      void connectModel();
    else if (current?.type === 'connected') runtime.topic.retry();
  }, [listening, connectModel, runtime]);

  useEffect(() => {
    const subscription = runtime.state$.subscribe(({ topic }) => {
      if (
        topic.status === 'paused' &&
        topic.failure.policy.restart &&
        !topic.failure.policy.terminal &&
        owner.current?.admission.type === 'connected' &&
        restarts.current < 2
      ) {
        restarts.current++;
        void connectModel();
      }
    });
    return () => subscription.unsubscribe();
  }, [runtime, connectModel]);

  return {
    connecting: admission.type === 'connecting',
    admissionError: admission.error,
    retry: () => {
      if (admission.error?.policy.terminal) return;
      if (admission.type === 'failed' || runtime.state$.get().topic.failure?.policy.restart)
        void connectModel();
      else runtime.topic.retry();
    },
  };
};
