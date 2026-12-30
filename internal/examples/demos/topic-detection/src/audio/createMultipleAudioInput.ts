import { BehaviorSubject } from 'rxjs';
import { createAudioInput, type AudioInput, type AudioSource } from './createAudioInput';
import { observe } from './mediaCapture';
import type { createTopicDemo } from '../topic/createTopicDemo';

type Runtime = ReturnType<typeof createTopicDemo>;
type Record = {
  id: string;
  source: AudioSource;
  label: string;
  input: AudioInput;
  shared: boolean;
  ignored: boolean;
  requesting: boolean;
  removing: boolean;
  error?: string;
};
type Instance = Omit<Record, 'input'> & { state: AudioInput['state$']['value'] };
type Draft = { id: string; label: string; text: string };
type Snapshot = { instances: Instance[]; drafts: Draft[]; listening: boolean; error?: string };

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
const cancelled = (error: unknown) =>
  error instanceof DOMException && ['NotAllowedError', 'AbortError'].includes(error.name);

/** Owns concurrent transient audio resources; the topic runtime remains the sole transcript history. */
export const createMultipleAudioInput = (runtime: Runtime, createInput = createAudioInput) => {
  const records = new Map<string, Record>();
  const drafts = new Map<string, Draft>();
  const pending = new Set<AudioInput>();
  const pendingTabs = new Map<string, ReturnType<AudioInput['requestTab']>>();
  let epoch = 0;
  let disposed = false;
  let error: string | undefined;
  let closing: Promise<void> | undefined;
  const state$ = new BehaviorSubject<Snapshot>({ instances: [], drafts: [], listening: false });
  const publish = () => {
    if (disposed) return;
    const instances = [...records.values()].map(({ input, ...record }) => ({
      ...record,
      state: input.state$.value,
    }));
    state$.next({
      instances,
      drafts: [...drafts.values()],
      listening: instances.some(
        instance => instance.state.input.phase === 'running' && !instance.ignored
      ),
      error,
    });
  };
  const clearDraft = (id: string) => {
    if (drafts.delete(id)) publish();
  };
  const makeInput = (id: string, source: AudioSource, label: string) => {
    let lastSourceId: string | undefined;
    return createInput(
      {
        onFinal: segment => {
          lastSourceId = segment.sourceId;
          clearDraft(id);
          if (!disposed) runtime.ingestSegment(segment);
        },
        onTurnEnd: sourceId => {
          if (!disposed) runtime.completeTurnForSource(sourceId);
        },
        onProvisional: text => {
          if (disposed || records.get(id)?.ignored) return;
          if (text) drafts.set(id, { id, label, text });
          else drafts.delete(id);
          publish();
        },
        onStop: () => {
          clearDraft(id);
          // This recognizer's silence timer ends on stop; do not split another live source.
          if (lastSourceId) runtime.completeTurnForSource(lastSourceId);
          if (
            !disposed &&
            ![...records.values()].some(
              record =>
                record.id !== id &&
                ['starting', 'loading', 'running', 'stopping'].includes(
                  record.input.state$.value.input.phase
                )
            )
          )
            runtime.flush();
          lastSourceId = undefined;
          const record = records.get(id);
          if (record?.source === 'tab') {
            record.shared = false;
            record.ignored = false;
            record.input.setIgnored(false);
          }
          publish();
        },
        onState: () => publish(),
        onLevel: () => publish(),
      },
      undefined,
      source
    );
  };
  const createRecord = (source: AudioSource, label: string): Record => {
    const id = crypto.randomUUID();
    return {
      id,
      source,
      label,
      input: makeInput(id, source, label),
      shared: false,
      ignored: false,
      requesting: false,
      removing: false,
    };
  };
  const register = (record: Record) => {
    if (disposed) return false;
    records.set(record.id, record);
    publish();
    return true;
  };
  const setError = (cause: unknown) => {
    if (!disposed) {
      error = message(cause);
      publish();
    }
  };
  const start = (id: string) => {
    const record = records.get(id);
    if (!record || record.removing || record.requesting || disposed || closing) return;
    const startedIn = epoch;
    error = undefined;
    record.error = undefined;
    // Request sharing before any await. An idle tab has no grant until this action.
    let tab: ReturnType<AudioInput['requestTab']> | undefined;
    try {
      if (record.source === 'tab' && !record.shared) {
        tab = record.input.requestTab();
        pendingTabs.set(id, tab);
        record.requesting = true;
      } else if (record.source === 'clip') record.input.prepare();
    } catch (error_) {
      record.error = message(error_);
      publish();
      return;
    }
    publish();
    void observe(
      (async () => {
        try {
          await tab?.ready;
          if (disposed || record.removing || epoch !== startedIn) return;
          if (tab) {
            tab.use();
            record.shared = true;
          }
          await record.input.start();
          if (tab && record.input.state$.value.input.phase !== 'running') record.shared = false;
        } catch (error_) {
          if (!cancelled(error_) && !record.removing && !disposed) record.error = message(error_);
        } finally {
          if (tab && pendingTabs.get(id) === tab) pendingTabs.delete(id);
          if (tab && !record.shared) await tab.release();
          record.requesting = false;
          publish();
        }
      })(),
      setError
    );
  };
  const add = (source: AudioSource, startOnAdd: boolean) => {
    if (disposed || closing || source === 'clip') return;
    const startedIn = epoch;
    error = undefined;
    const record = createRecord(
      source,
      `${source === 'tab' ? 'Tab' : 'Microphone'} ${records.size + 1}`
    );
    if (source !== 'tab' || !startOnAdd) {
      if (register(record) && startOnAdd) start(record.id);
      else if (disposed) void record.input.dispose();
      return;
    }
    // Auto-start tabs commit only after a valid audio grant; cancellation adds no tile.
    let tab: ReturnType<AudioInput['requestTab']>;
    try {
      tab = record.input.requestTab();
    } catch (error_) {
      void record.input.dispose();
      setError(error_);
      return;
    }
    pending.add(record.input);
    void observe(
      (async () => {
        try {
          await tab.ready;
          // Once registered, stopAll must stop this reusable tile, not dispose it
          // as an abandoned chooser while its recognizer is still starting.
          pending.delete(record.input);
          if (epoch === startedIn && register(record)) {
            tab.use();
            record.shared = true;
            publish();
            await record.input.start();
            if (record.input.state$.value.input.phase !== 'running') record.shared = false;
          }
        } catch (error_) {
          if (!cancelled(error_) && !disposed) {
            if (records.has(record.id)) {
              record.error = message(error_);
              publish();
            } else setError(error_);
          }
        } finally {
          pending.delete(record.input);
          if (!record.shared) await tab.release();
          if (!records.has(record.id)) await record.input.dispose();
        }
      })(),
      setError
    );
  };
  const addClip = (file: File, startOnAdd: boolean) => {
    if (disposed || closing) return;
    error = undefined;
    const record = createRecord('clip', file.name);
    record.input.setFile(file);
    if (register(record) && startOnAdd) start(record.id);
    else if (disposed) void record.input.dispose();
  };
  const ignore = (id: string) => {
    const record = records.get(id);
    if (!record || record.source !== 'tab' || !record.shared || record.removing) return;
    record.ignored = !record.ignored;
    record.input.setIgnored(record.ignored);
    if (record.ignored) clearDraft(id);
    publish();
  };
  const stop = (id: string) => {
    const record = records.get(id);
    if (!record || record.removing) return;
    const pendingTab = pendingTabs.get(id);
    if (pendingTab) void observe(pendingTab.release(), setError);
    else void observe(record.input.stop(), setError);
  };
  const remove = (id: string) => {
    const record = records.get(id);
    if (!record || record.removing) return;
    record.removing = true;
    publish();
    void (async () => {
      try {
        await record.input.dispose();
        clearDraft(id);
        records.delete(id);
        publish();
      } catch (error_) {
        record.removing = false;
        record.error = message(error_);
        publish();
      }
    })();
  };
  const stopAll = async () => {
    epoch++;
    await Promise.all([
      ...[...pendingTabs.values()].map(tab => tab.release()),
      ...[...pending].map(input => input.dispose()),
      ...[...records.values()].map(async record => {
        await record.input.stop();
        record.ignored = false;
        record.input.setIgnored(false);
        if (record.source === 'tab') record.shared = false;
      }),
    ]);
    drafts.clear();
    publish();
  };
  const stopHidden = () => {
    for (const record of records.values()) if (record.source !== 'tab') stop(record.id);
  };
  const dispose = () => {
    closing ??= (async () => {
      epoch++;
      await Promise.allSettled([
        ...[...pendingTabs.values()].map(tab => tab.release()),
        ...[...pending, ...[...records.values()].map(record => record.input)].map(input =>
          input.dispose()
        ),
      ]);
      records.clear();
      drafts.clear();
      disposed = true;
      state$.complete();
    })();
    return closing;
  };
  return { state$, add, addClip, start, stop, ignore, remove, stopAll, stopHidden, dispose };
};

export type MultipleAudioInput = ReturnType<typeof createMultipleAudioInput>;
