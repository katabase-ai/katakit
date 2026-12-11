import { describe, expect, it } from 'vitest';
import { defaultModel, models } from '../src/transcription/models';

describe('transcription model choices', () => {
  it('defaults to Small and offers only published English streaming Moonshine variants', () => {
    expect(defaultModel).toBe('small');
    expect(Object.keys(models)).toEqual(['tiny', 'small', 'medium']);
  });
});
