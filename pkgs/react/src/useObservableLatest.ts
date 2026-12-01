import { useMemo, useSyncExternalStore } from 'react';
import { noop, type Observable } from 'rxjs';

const createLatestStore = <T>(source$: Observable<T>) => {
  let snapshot: { value: T } | { error: unknown } | undefined;

  const subscribe = (notify: () => void) => {
    snapshot = undefined;
    const subscription = source$.subscribe({
      next(value) {
        snapshot = { value };
        notify();
      },
      error(error: unknown) {
        snapshot = { error };
        notify();
      },
    });
    if (!snapshot) {
      subscription.unsubscribe();
      notify();
    }
    return () => subscription.unsubscribe();
  };

  // React needs a value during render. Release this read immediately so that
  // server and abandoned renders never leave a subscription behind.
  const finishRead = subscribe(noop);
  finishRead();

  const getSnapshot = () => {
    if (!snapshot) {
      throw new Error(
        'useObservableLatest requires the observable to emit synchronously on subscription.'
      );
    }
    if ('error' in snapshot) throw snapshot.error;
    return snapshot.value;
  };
  return { subscribe, getSnapshot };
};

/**
 * Returns the latest value from an observable that emits synchronously on every
 * subscription. Reads the last synchronous emission during render, then tracks
 * new values while mounted. Throws if there is no immediate value or the source fails.
 */
export const useObservableLatest = <T>(source$: Observable<T>): T => {
  const store = useMemo(() => createLatestStore(source$), [source$]);
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
};
