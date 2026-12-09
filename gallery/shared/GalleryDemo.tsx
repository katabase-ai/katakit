import { useEffect, useState, type ReactNode } from 'react';
import type { GalleryInputSink, GalleryInputFactory } from './createGallerySpeech';
import { useGallerySpeech } from './GallerySpeechProvider';
import { useGalleryDemoReady } from './GalleryDemoFrame';

/** React unmount releases a lease; the owner keeps its sink alive until stop/drain completes. */
export const GalleryDemo = <T extends GalleryInputSink>({
  create,
  createInput,
  render,
}: {
  create: () => T;
  createInput?: GalleryInputFactory<T>;
  render: (runtime: T) => ReactNode;
}) => {
  const session = useGallerySpeech();
  const owner = session?.owner;
  const [result, setResult] = useState<{
    owner: typeof owner;
    create: () => T;
    createInput: typeof createInput;
    runtime: T | undefined;
  }>();
  const settled =
    !!result &&
    result.owner === owner &&
    result.create === create &&
    result.createInput === createInput;
  const runtime = settled ? result.runtime : undefined;
  const inFrame = useGalleryDemoReady(settled);
  useEffect(() => {
    if (!owner) return;
    let mounted = true;
    const attachment = owner.attach(create, createInput);
    void (async () => {
      const current = await attachment.ready;
      if (mounted) setResult({ owner, create, createInput, runtime: current });
    })();
    return () => {
      mounted = false;
      void attachment.release();
    };
  }, [owner, create, createInput]);
  if (!runtime) {
    if (settled)
      return (
        <p role="alert">
          {session?.snapshot.error ?? 'Could not prepare this demo. Reload to try again.'}
        </p>
      );
    return inFrame ? null : <p role="status">Preparing demo…</p>;
  }
  return render(runtime);
};
