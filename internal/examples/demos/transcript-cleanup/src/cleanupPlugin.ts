import { EventLogPlugin, makeKatakitPlugin, property, type KatakitEvent } from '@katakit/core';
import { map, scan, shareReplay, startWith } from 'rxjs';
import type { CleanupPreset } from './presets';

export type CleanupSegment = {
  id: string;
  sourceId: string;
  text: string;
  startMs?: number;
  endMs?: number;
};
type CleanupFact =
  | { type: 'segmentCaptured'; segment: CleanupSegment }
  | {
      type: 'cleanupAccepted';
      preset: CleanupPreset;
      prompt: string;
      text: string;
      segmentKeys: string[];
    }
  | { type: 'sessionCleared' };
type SegmentCaptured = KatakitEvent<Extract<CleanupFact, { type: 'segmentCaptured' }>>;
type CleanupAccepted = KatakitEvent<Extract<CleanupFact, { type: 'cleanupAccepted' }>>;
type SessionCleared = KatakitEvent<Extract<CleanupFact, { type: 'sessionCleared' }>>;
export type CleanupEvent = KatakitEvent<CleanupFact>;
export type CleanupResult = Pick<CleanupAccepted, 'preset' | 'prompt' | 'text' | 'segmentKeys'>;
export const segmentKey = (segment: CleanupSegment) =>
  JSON.stringify([segment.sourceId, segment.id]);
type Content = { segments: CleanupSegment[]; result?: CleanupResult };
const initial: Content = { segments: [] };
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
export const isSegment = (value: unknown): value is CleanupSegment =>
  isObject(value) &&
  typeof value.id === 'string' &&
  !!value.id &&
  value.id.length <= 200 &&
  typeof value.sourceId === 'string' &&
  !!value.sourceId &&
  value.sourceId.length <= 200 &&
  typeof value.text === 'string' &&
  !!value.text.trim() &&
  value.text.length <= 12000 &&
  (value.startMs === undefined ||
    (typeof value.startMs === 'number' && Number.isFinite(value.startMs))) &&
  (value.endMs === undefined || (typeof value.endMs === 'number' && Number.isFinite(value.endMs)));
const isPreset = (value: unknown): value is CleanupPreset =>
  typeof value === 'string' &&
  ['Clean transcript', 'Message', 'Email', 'Bullet points', 'Custom'].includes(value);

/** Imported histories are a boundary; live in-memory events need no runtime event schema. */
export const readCleanupEvent = (value: unknown, index: number): CleanupEvent => {
  if (!isObject(value) || !isObject(value.meta))
    throw new Error('Cleanup history contains an invalid event.');
  const { meta } = value;
  const timestamp =
    meta.timestamp instanceof Date
      ? meta.timestamp
      : typeof meta.timestamp === 'string' && /^\d{4}-\d\d-\d\dT/.test(meta.timestamp)
        ? new Date(meta.timestamp)
        : new Date(NaN);
  if (meta.seq !== index || Number.isNaN(timestamp.getTime()))
    throw new Error('Cleanup history must be ordered and complete.');
  const record: Record<string, unknown> = { ...value, meta: { seq: index, timestamp } };
  if (record.type === 'segmentCaptured' && isSegment(record.segment))
    return record as SegmentCaptured;
  if (
    record.type === 'cleanupAccepted' &&
    isPreset(record.preset) &&
    typeof record.prompt === 'string' &&
    !!record.prompt.trim() &&
    record.prompt.length <= 2000 &&
    typeof record.text === 'string' &&
    !!record.text.trim() &&
    record.text.length <= 20000 &&
    Array.isArray(record.segmentKeys) &&
    record.segmentKeys.every((id: unknown) => typeof id === 'string')
  )
    return record as CleanupAccepted;
  if (record.type === 'sessionCleared') return record as SessionCleared;
  throw new Error('Cleanup history contains an invalid event.');
};

/** Source and accepted output are facts; the displayed transcript and stale state are derived. */
export const CleanupPlugin = makeKatakitPlugin({
  type: 'TranscriptCleanup',
  configure: (_options: {}) => ({}),
  observables: ({ getObservables }) => ({
    content$: property(
      getObservables(EventLogPlugin).events$.pipe(
        map(event => event as CleanupEvent),
        scan((content: Content, event): Content => {
          switch (event.type) {
            case 'segmentCaptured':
              return content.segments.some(
                segment => segmentKey(segment) === segmentKey(event.segment)
              )
                ? content
                : { ...content, segments: [...content.segments, event.segment] };
            case 'cleanupAccepted':
              return {
                ...content,
                result: {
                  preset: event.preset,
                  prompt: event.prompt,
                  text: event.text,
                  segmentKeys: event.segmentKeys,
                },
              };
            case 'sessionCleared':
              return initial;
          }
        }, initial),
        startWith(initial),
        shareReplay({ bufferSize: 1, refCount: true })
      )
    ),
  }),
  methods: ({ getMethods }) => ({
    record: (event: CleanupFact) => getMethods(EventLogPlugin).emitEvent(event),
  }),
});
