import { describe, expect, it } from 'vitest';
import { defaultModel, transcriptionModels } from '../src/ui/TranscriptionModel';
import { moonshine } from '@katakit/transcription/adapters/moonshine';
import { vosk } from '@katakit/transcription/adapters/vosk';

describe('transcription model choices', () => {
  it('defaults to Moonshine Small and maps each selection to its own adapter', () => {
    expect(defaultModel.id).toBe('moonshine-small');
    expect(
      Object.fromEntries(transcriptionModels.map(model => [model.id, model.adapter().key]))
    ).toEqual({
      'moonshine-tiny': moonshine({ arch: 'tiny' }).key,
      'moonshine-small': moonshine({ arch: 'small' }).key,
      'moonshine-medium': moonshine({ arch: 'medium' }).key,
      vosk: vosk().key,
    });
  });
});
