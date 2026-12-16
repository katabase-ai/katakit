import type { moonshine } from '@katakit/transcription/adapters/moonshine';

export type ModelId = Parameters<typeof moonshine>[0]['arch'];
export const models = {
  tiny: 'Moonshine Tiny Streaming',
  small: 'Moonshine Small Streaming',
  medium: 'Moonshine Medium Streaming',
} satisfies Record<ModelId, string>;
export const defaultModel: ModelId = 'small';
