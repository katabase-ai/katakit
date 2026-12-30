import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createGallerySpeech } from './createGallerySpeech';
import { createGalleryCapture, transcriptionModels } from './galleryCapture';
import { GalleryInferenceProvider } from './GalleryInferenceProvider';
import { GalleryEventsContext, type GalleryEvent } from './galleryEvents';

type Session = {
  owner: ReturnType<typeof createGallerySpeech>;
  createSource: () => ReturnType<typeof createGallerySpeech>;
  snapshot: ReturnType<ReturnType<typeof createGallerySpeech>['getSnapshot']>;
};
const GallerySpeechContext = createContext<Session | undefined>(undefined);
const modelKey = 'katakit.gallery.transcriptionModel';
const readDefaultModel = () => {
  try {
    const saved = localStorage.getItem(modelKey);
    return transcriptionModels.find(model => model.id === saved)?.id;
  } catch {
    return undefined;
  }
};

/**
 * Each mounted host gets an inert owner after hydration; no visitor state lives in a module.
 * A host that measures usage passes `onEvent`; see `GalleryEvent` for what it receives.
 */
export const GallerySpeechProvider = ({
  children,
  onEvent,
}: {
  children: ReactNode;
  onEvent?: (event: GalleryEvent) => void;
}) => {
  const [session, setSession] = useState<Session>();
  const [engine, renderEngine] = useState<ReactNode>(null);
  const [sources, setSources] = useState(new Map<string, ReactNode>());
  // The speech owner outlives renders, so it reads the host's current handler and demo here.
  const host = useRef<{ onEvent?: (event: GalleryEvent) => void; demoId?: string }>({});
  useEffect(() => {
    host.current.onEvent = onEvent;
  }, [onEvent]);
  const events = useMemo(
    () => ({
      report: (event: GalleryEvent) => {
        try {
          host.current.onEvent?.({ demoId: host.current.demoId, ...event });
        } catch {
          // A host's measurement must never interrupt capture or a demo.
        }
      },
      setActiveDemo: (demoId: string | undefined) => {
        host.current.demoId = demoId;
      },
    }),
    []
  );
  useEffect(() => {
    const owner = createGallerySpeech({
      defaultModel: readDefaultModel(),
      onDefaultModelChange: model => {
        try {
          localStorage.setItem(modelKey, model);
        } catch {
          // The speech owner retains the choice for this visit when storage is blocked.
        }
      },
      createTranscriber: options => createGalleryCapture(options, renderEngine),
      onEvent: events.report,
      getDemoId: () => host.current.demoId,
    });
    // A multi-input visit owns these additional workers until removal or lease close.
    // Separate keyed roots keep two instances of the same model independent.
    const createSource = () => {
      const id = crypto.randomUUID();
      return createGallerySpeech({
        defaultModel: owner.getSnapshot().model,
        onEvent: events.report,
        getDemoId: () => host.current.demoId,
        createTranscriber: options =>
          createGalleryCapture(options, node => {
            setSources(previous => {
              const next = new Map(previous);
              if (node) next.set(id, node);
              else next.delete(id);
              return next;
            });
          }),
      });
    };
    const update = () => setSession({ owner, createSource, snapshot: owner.getSnapshot() });
    const unsubscribe = owner.subscribe(update);
    const hidden = () => {
      if (document.hidden) void owner.stop('tabHidden');
    };
    document.addEventListener('visibilitychange', hidden);
    update();
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      unsubscribe();
      void owner.dispose();
    };
  }, [events]);
  return (
    <GalleryEventsContext value={events}>
      <GalleryInferenceProvider>
        {engine}
        {Array.from(sources, ([id, node]) => (
          <Fragment key={id}>{node}</Fragment>
        ))}
        <GallerySpeechContext value={session}>{children}</GallerySpeechContext>
      </GalleryInferenceProvider>
    </GalleryEventsContext>
  );
};

export const useGallerySpeech = () => useContext(GallerySpeechContext);
