import { useState } from 'react';
import { GalleryDemoHeader } from '../GalleryDemoHeader';
import './resources.css';

type Entry = { id: string; title: string; description: string };
type Link = Entry & { sourceUrl: string };
type VideoLink = Link & {
  show: string;
  publisher: string;
  publisherTitle: string;
  activeSpeakers?: number;
};
type Sample = Entry & {
  revision: string;
  sourceId: string;
  readiness: 'candidate' | 'prepared' | 'published' | 'retired';
  durationMs?: number;
  activeSpeakers?: number;
  language?: string;
  credit?: string;
  review?: string;
  manifestUrl?: string;
  artifacts?: readonly {
    kind: 'audio' | 'video' | 'transcript' | 'captions' | 'bundle';
    url: string;
    bytes: number;
    mimeType: string;
  }[];
};

/** Validated by the catalogue generator before the host imports its local snapshot. */
export type ResourceCatalog = {
  schemaVersion: 1;
  sources: readonly {
    id: string;
    title: string;
    sourceUrl: string;
    credit: string;
    collectionId?: string;
  }[];
  samples: readonly Sample[];
  clips: readonly VideoLink[];
  collections: readonly Link[];
};

/** Select a destination only. The demo owns consent and starting recognition. */
export type SampleDestinations = {
  compatibleDemos: (sample: Sample) => readonly { id: string; title: string }[];
  onSelect: (demoId: string, sampleId: string) => void;
};

const Clip = ({ clip }: { clip: VideoLink }) => {
  const [feedback, setFeedback] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(clip.sourceUrl);
      setFeedback('Link copied.');
    } catch {
      setFeedback('Copy the address from the watch link instead.');
    }
  };
  return (
    <article>
      <h2>
        {clip.show} — {clip.title}
      </h2>
      <p className="resource-meta">
        Active speakers: {clip.activeSpeakers ?? 'Unknown'} · {clip.publisherTitle}
      </p>
      <p>{clip.description}</p>
      <div className="resource-actions">
        <a href={clip.sourceUrl} target="_blank" rel="noreferrer">
          Watch at source
        </a>
        <button className="site-button site-button--border" type="button" onClick={copy}>
          Copy link
        </button>
        <span role="status">{feedback}</span>
      </div>
    </article>
  );
};

// Removing a playing media element alone can leave it audible after navigation.
const previewRef = (media: HTMLMediaElement | null) => {
  if (media) return () => media.pause();
};

const Excerpt = ({
  sample,
  destinations,
  previewing,
  toggle,
}: {
  sample: Sample;
  destinations?: SampleDestinations;
  previewing: boolean;
  toggle: () => void;
}) => {
  const files = sample.readiness === 'published' ? (sample.artifacts ?? []) : [];
  const audio = files.find(file => file.kind === 'audio');
  const video = files.find(file => file.kind === 'video');
  const captions = files.find(file => file.kind === 'captions');
  const demos = (audio || video) && destinations ? destinations.compatibleDemos(sample) : [];
  return (
    <section>
      <h3>{sample.title}</h3>
      <p className="resource-meta">
        {sample.readiness} · Revision {sample.revision}
        {sample.durationMs !== undefined && ` · ${sample.durationMs / 1000} s`}
        {sample.activeSpeakers !== undefined && ` · Active speakers: ${sample.activeSpeakers}`}
      </p>
      <p>{sample.description}</p>
      {(audio || video) && (
        <div className="resource-actions">
          <button type="button" className="site-button" onClick={toggle} aria-expanded={previewing}>
            {previewing ? 'Close preview' : 'Preview'}
          </button>
          {demos.map(demo => (
            <button
              key={demo.id}
              type="button"
              className="site-button site-button--blue"
              onClick={() => destinations?.onSelect(demo.id, sample.id)}
            >
              Use in {demo.title}
            </button>
          ))}
        </div>
      )}
      {previewing && (video || audio) && (
        <>
          <p>Preview plays the recording without starting recognition.</p>
          {video ? (
            <video ref={previewRef} controls crossOrigin="anonymous" src={video.url}>
              {captions && (
                <track kind="captions" src={captions.url} srcLang={sample.language} default />
              )}
            </video>
          ) : (
            <audio ref={previewRef} controls crossOrigin="anonymous" src={audio?.url} />
          )}
        </>
      )}
      {files.length > 0 && (
        <div className="resource-actions">
          {files.map(file => (
            <a key={file.url} href={`${file.url}?download=1`} download>
              Download {file.kind} ({file.mimeType}, {file.bytes.toLocaleString('en-US')} bytes)
            </a>
          ))}
        </div>
      )}
      {files.length > 0 && sample.manifestUrl && (
        <p className="resource-meta">
          {sample.credit} {sample.review}{' '}
          <a href={sample.manifestUrl}>File details and provenance</a>
        </p>
      )}
    </section>
  );
};

const views = ['Recordings', 'Video links', 'Research collections'] as const;
const introductions = {
  Recordings:
    'Choose a short passage from a speech or conversation. Only published excerpts offer playback and downloads. Preview plays the recording without starting recognition.',
  'Video links':
    "Explore familiar conversations on official publisher channels. These links open the publisher's player; Katakit does not supply copies or transcripts, and the links cannot be used directly as demo audio input.",
  'Research collections':
    'Find larger datasets for testing across speakers and conversations. Compare language, real or role-played meetings, available audio, video and text, and access or reuse terms before downloading.',
};

export const GalleryResources = ({
  catalog,
  destinations,
}: {
  catalog: ResourceCatalog;
  destinations?: SampleDestinations;
}) => {
  const [view, setView] = useState<(typeof views)[number]>('Recordings');
  const [collection, setCollection] = useState<Link>();
  const [preview, setPreview] = useState<string>();
  const sources = catalog.sources.filter(
    source =>
      (!collection || source.collectionId === collection.id) &&
      catalog.samples.some(sample => sample.sourceId === source.id)
  );
  return (
    <GalleryDemoHeader
      demo={{
        title: 'Sample data',
        description:
          'Find speech and conversations to try with Katakit or use in your own application.',
      }}
    >
      <div className="gallery-resources">
        <div role="group" aria-label="Sample data type" className="resource-views">
          {views.map(label => (
            <button
              key={label}
              type="button"
              aria-pressed={view === label}
              onClick={() => {
                setPreview(undefined);
                setCollection(undefined);
                setView(label);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <p>{introductions[view]}</p>
        {view === 'Recordings' && (
          <>
            {collection && (
              <div className="resource-actions">
                {collection.title}
                <button
                  className="site-button"
                  type="button"
                  onClick={() => setCollection(undefined)}
                >
                  Show all excerpts
                </button>
              </div>
            )}
            {sources.map(source => (
              <article key={source.id}>
                <h2>{source.title}</h2>
                <p className="resource-meta">
                  {source.credit}{' '}
                  <a href={source.sourceUrl} target="_blank" rel="noreferrer">
                    View original
                  </a>
                </p>
                {catalog.samples
                  .filter(sample => sample.sourceId === source.id)
                  .map(sample => (
                    <Excerpt
                      key={sample.id}
                      sample={sample}
                      destinations={destinations}
                      previewing={preview === sample.id}
                      toggle={() => setPreview(preview === sample.id ? undefined : sample.id)}
                    />
                  ))}
              </article>
            ))}
          </>
        )}
        {view === 'Video links' && catalog.clips.map(clip => <Clip key={clip.id} clip={clip} />)}
        {view === 'Research collections' &&
          catalog.collections.map(entry => (
            <article key={entry.id}>
              <h2>{entry.title}</h2>
              <p>{entry.description}</p>
              <div className="resource-actions">
                <a href={entry.sourceUrl} target="_blank" rel="noreferrer">
                  Visit dataset
                </a>
                {sources.some(source => source.collectionId === entry.id) && (
                  <button
                    className="site-button"
                    type="button"
                    onClick={() => {
                      setCollection(entry);
                      setView('Recordings');
                    }}
                  >
                    View selected excerpts
                  </button>
                )}
              </div>
            </article>
          ))}
      </div>
    </GalleryDemoHeader>
  );
};
