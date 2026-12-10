import { Emitter } from 'mitt';
import { TranscriptionEvents } from '../adapters/adapter';
import { useEffect } from 'react';
import { useGetter } from './utils/useGetter';

export const useTranscriberListeners = <T extends TranscriptionEvents>(
  transcriber: { emitter: Emitter<T> },
  listeners: Partial<{ [K in keyof T]: (event: T[K]) => void }>
) => {
  const getListeners = useGetter(listeners);

  const emitter = transcriber.emitter;

  useEffect(() => {
    for (const key of Object.keys(listeners) as (keyof T)[]) {
      const listener = getListeners()[key];
      if (listener) {
        emitter.on(key, listener);
      }
    }

    return () => {
      for (const key of Object.keys(listeners) as (keyof T)[]) {
        const listener = getListeners()[key];
        if (listener) {
          emitter.off(key, listener);
        }
      }
    };
  }, [emitter]);
};
