import { useMemo, useSyncExternalStore } from 'react';
import { type Observable, scan } from 'rxjs';

const empty = { values: [] as readonly never[] };
const getServerSnapshot = () => empty;

type Snapshot<T> = { values: readonly T[] } | { error: unknown };

const createHistoryStore = <T>(source$: Observable<T>) => {
  let snapshot: Snapshot<T> = empty;

  return {
    getSnapshot: () => snapshot,
    subscribe(notify: () => void) {
      snapshot = empty;
      const subscription = source$
        .pipe(scan<T, readonly T[]>((history, value) => [...history, value], empty.values))
        .subscribe({
          next: values => {
            snapshot = { values };
            notify();
          },
          error: (error: unknown) => {
            snapshot = { error };
            notify();
          },
        });
      return () => subscription.unsubscribe();
    },
  };
};

/**
 * Returns all values delivered by the current observable since this hook subscribed,
 * in emission order. Starts empty, retains the final history on completion, and
 * starts over when the observable changes. Unmounting releases the subscription.
 */
export const useObservable = <T>(source$: Observable<T>): readonly T[] => {
  const store = useMemo(() => createHistoryStore(source$), [source$]);
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, getServerSnapshot);
  if ('error' in snapshot) throw snapshot.error;
  return snapshot.values;
};
