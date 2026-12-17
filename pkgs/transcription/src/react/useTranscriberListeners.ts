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

    const stableListeners = Object.fromEntries(
      Object.entries(listeners).flatMap(([key, listener]) => {
        const stableListener = listener
          ? (event: T[keyof T]) => {
              getListeners()[key as keyof T]?.(event);
            }
          : null;
        return stableListener ? [[key, stableListener] as const] : [];
      })
    );

    for (const [key, stableListener] of Object.entries(stableListeners)) {
      emitter.on(key as any, stableListener);
    }

    return () => {
      for (const [key, stableListener] of Object.entries(stableListeners)) {
        emitter.off(key as any, stableListener);
      }
    };
  }, [emitter]);
};
