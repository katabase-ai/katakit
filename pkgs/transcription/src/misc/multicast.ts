export const broadcast = <T>() => {
  const subscribers = new Set<ReadableStreamDefaultController<T>>();

  let ended = false;
  let failure: { error: unknown } | undefined;

  const publish = (value: T) => {
    for (const subscriber of subscribers) {
      if (subscriber.desiredSize === 0) {
        subscriber.error(new RangeError('Audio subscriber exceeded its queue limit'));
        subscribers.delete(subscriber);
      } else {
        subscriber.enqueue(value);
      }
    }
  };

  const finish = (cause?: { error: unknown }) => {
    ended = true;
    failure = cause;
    for (const subscriber of subscribers) {
      if (cause) subscriber.error(cause.error);
      else subscriber.close();
    }
    subscribers.clear();
  };

  const subscribe = ({ maxQueuedChunks = Infinity } = {}): ReadableStream<T> => {
    if (
      maxQueuedChunks !== Infinity &&
      (!Number.isSafeInteger(maxQueuedChunks) || maxQueuedChunks < 1)
    )
      throw new RangeError('maxQueuedChunks must be a positive integer');
    let controller: ReadableStreamDefaultController<T>;

    return new ReadableStream<T>(
      {
        start(c) {
          controller = c;

          if (failure) return c.error(failure.error);
          if (ended) return c.close();

          subscribers.add(c);
        },
        cancel() {
          subscribers.delete(controller);
        },
      },
      { highWaterMark: maxQueuedChunks }
    );
  };

  return { subscribe, publish, finish };
};

export const multicast = <T>(source: ReadableStream<T>) => {
  const output = broadcast<T>();
  const pump = async () => {
    const reader = source.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        output.publish(value);
      }
      output.finish();
    } catch (error) {
      output.finish({ error });
    } finally {
      reader.releaseLock();
    }
  };
  void pump();
  return { subscribe: output.subscribe };
};
