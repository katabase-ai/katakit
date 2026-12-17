import { Emitter } from 'mitt';
import { TranscriberEvents } from '../adapters/adapter';
import { useEffect } from 'react';
import { useGetter } from './utils/useGetter';

export const useTranscriberListeners = <T extends TranscriberEvents>(
  transcriber: { emitter: Emitter<T> | null },
  listeners: Partial<{ [K in keyof T]: (event: T[K]) => void }>
) => {
  const getListeners = useGetter(listeners);

  const emitter = transcriber.emitter;

  useEffect(() => {
    if (!emitter) return;

    const listener = (type: keyof T, event: T[keyof T]) => {
      getListeners()[type as keyof T]?.(event);
    };

    emitter.on('*', listener);

    return () => {
      emitter.off('*', listener);
    };
  }, [emitter]);
};
