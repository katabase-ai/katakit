export const multicast = <T>(source: ReadableStream<T>) => {
  const subscribers = new Set<ReadableStreamDefaultController<T>>();
  const reader = source.getReader();

  let ended = false;
  let failure: { error: unknown } | undefined;

  const pump = async () => {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        for (const subscriber of subscribers) {
          subscriber.enqueue(value);
        }
      }

      for (const subscriber of subscribers) {
        subscriber.close();
      }
    } catch (error) {
      failure = { error };

      for (const subscriber of subscribers) {
        subscriber.error(error);
      }
    } finally {
      ended = true;
      subscribers.clear();
      reader.releaseLock();
    }
  };

  void pump();

  const subscribe = (): ReadableStream<T> => {
    let controller: ReadableStreamDefaultController<T>;

    return new ReadableStream<T>({
      start(c) {
        controller = c;

        if (failure) return c.error(failure.error);
        if (ended) return c.close();

        subscribers.add(c);
      },
      cancel() {
        subscribers.delete(controller);
      },
    });
  };

  return { subscribe };
};
