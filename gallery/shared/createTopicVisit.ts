import { createTopicDemo } from '../../examples/demos/topic-detection/src/topic/createTopicDemo';
import type { createGallerySpeech, GalleryInputSink } from './createGallerySpeech';
import { prepareGalleryMedia, type GalleryMedia } from './galleryMedia';
import type { MultipleProps } from './GalleryCaptureControls';

type Owner = ReturnType<typeof createGallerySpeech>;
type Source = Parameters<MultipleProps['onAdd']>[0];
type Row = {
  id: string;
  label: string;
  source: Source;
  clip?: { file: File; position: number };
  owner: Owner;
  ready: Promise<unknown>;
  unsubscribe: () => void;
  draft: string;
  error?: string;
  starting?: boolean;
  removing?: Promise<void>;
};

/** One gallery lease owns the transcript. Reuse its prepared recognizer for the
 * first input; each simultaneous input has its own cancellable speech owner. */
export const createTopicVisit = (primary: Owner, createSource: () => Owner) => {
  const runtime = createTopicDemo();
  const rows = new Map<string, Row>();
  const listeners = new Set<() => void>();
  let revision = 0;
  let sequence = 0;
  let closed = false;
  const publish = () => {
    revision++;
    listeners.forEach(listener => listener());
  };
  const sink = (owner: Owner): GalleryInputSink => {
    let lastSource: string | undefined;
    const updateProvisional = (text: string) => {
      const row = [...rows.values()].find(item => item.owner === owner);
      if (row && row.draft !== text) {
        row.draft = text;
        publish();
      }
    };
    const completeTurn = () => {
      if (lastSource) runtime.completeTurnForSource(lastSource);
      lastSource = undefined;
    };
    return {
      ingestSegment: segment => {
        updateProvisional('');
        lastSource = segment.sourceId;
        runtime.ingestSegment(segment);
      },
      updateProvisional,
      completeTurn,
      flush: () => {
        updateProvisional('');
        completeTurn();
      },
      close: completeTurn,
    };
  };
  const remove = (row: Row) => {
    row.removing ??= (async () => {
      if (row.owner !== primary) await row.owner.dispose();
      else if (!closed) await primary.cancel();
      row.unsubscribe();
      rows.delete(row.id);
      publish();
    })();
    publish();
    return row.removing;
  };
  const start = async (row: Row, automatic = false) => {
    if (row.starting || row.removing || closed) return;
    row.starting = true;
    row.error = undefined;
    publish();
    let media: GalleryMedia | undefined;
    try {
      // Browser choosers require the original click, even for a newly attached owner.
      if (row.source !== 'microphone') media = prepareGalleryMedia(row.clip);
      await row.ready;
      if (closed || row.removing || !row.starting) {
        await media?.stop();
        return;
      }
      await row.owner.start(media);
      const { input, error } = row.owner.getSnapshot();
      if (
        !closed &&
        primary.getSnapshot().attached &&
        automatic &&
        row.source === 'tab' &&
        input.phase !== 'running' &&
        !error &&
        !input.error
      )
        await remove(row);
    } catch (error) {
      await media?.stop();
      row.error = error instanceof Error ? error.message : String(error);
    } finally {
      row.starting = false;
      publish();
    }
  };
  const add = (source: Source, automatic: boolean, file?: File) => {
    if (closed || (source === 'clip' && !file)) return;
    const owner = [...rows.values()].some(row => row.owner === primary) ? createSource() : primary;
    const id = String(++sequence);
    const row: Row = {
      id,
      source,
      label: `${file?.name ?? (source === 'tab' ? 'Tab' : 'Microphone')} ${id}`,
      clip: file && { file, position: 0 },
      owner,
      ready: owner === primary ? Promise.resolve() : owner.attach(() => sink(owner)).ready,
      unsubscribe: owner.subscribe(publish),
      draft: '',
    };
    rows.set(id, row);
    publish();
    if (automatic) void start(row, true);
  };
  const controls = (): MultipleProps['instances'] =>
    [...rows.values()].map(row => {
      const { input, error, level, transitioning } = row.owner.getSnapshot();
      const active = input.phase === 'running';
      const preparing =
        !active && (row.starting || input.phase === 'starting' || input.phase === 'loading');
      const failure = row.error ?? error ?? input.error?.message;
      return {
        id: row.id,
        label: row.label,
        level,
        active,
        error: failure,
        status: row.removing
          ? 'Removing…'
          : preparing
            ? 'Starting…'
            : active
              ? 'Transcribing'
              : failure
                ? 'Unavailable'
                : row.clip?.position
                  ? 'Paused'
                  : 'Ready',
        actions: [
          {
            kind: preparing ? 'cancel' : active ? 'pause' : 'start',
            label: preparing ? 'Cancel' : active ? 'Pause' : row.clip ? 'Play' : 'Start',
            disabled: !!row.removing || (transitioning && !preparing),
            onClick: () => {
              if (preparing) {
                row.starting = false;
                void row.owner.cancel();
              } else if (active) void row.owner.stop();
              else void start(row);
            },
          },
          {
            kind: 'remove',
            label: 'Remove',
            disabled: !!row.removing,
            onClick: () => void remove(row),
          },
        ],
      };
    });
  const hidden = () => {
    if (!document.hidden) return;
    for (const row of rows.values()) {
      row.starting = false;
      if (row.owner !== primary) void row.owner.stop('tabHidden');
    }
  };
  document.addEventListener('visibilitychange', hidden);
  return {
    ...sink(primary),
    runtime,
    add,
    controls,
    drafts: () =>
      [...rows.values()]
        .filter(row => row.draft)
        .map(({ id, label, draft }) => ({ id, label, text: draft })),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => revision,
    close: async () => {
      closed = true;
      document.removeEventListener('visibilitychange', hidden);
      try {
        await Promise.all([...rows.values()].map(remove));
      } finally {
        runtime.close();
      }
    },
  };
};
