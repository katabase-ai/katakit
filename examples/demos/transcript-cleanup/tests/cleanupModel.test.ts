import { describe, expect, test } from 'vitest';
import {
  CleanupError,
  createCleanupRequest,
  readCleanup,
  type CleanupConnection,
} from '../src/cleanupModel';
import { cleanupPresets } from '../src/presets';

const connection: CleanupConnection = {
  model: 'test-model',
  maxBodyBytes: 16384,
  maxOutputTokens: 512,
  requestCompletion: async () => ({}),
};

describe('cleanup instructions and response boundary', () => {
  test.each(Object.keys(cleanupPresets) as (keyof typeof cleanupPresets)[])(
    '%s sends the chosen instructions and the same raw transcript',
    preset => {
      const { body, prompt } = createCleanupRequest('um send it friday', preset, '', connection);
      const request = JSON.parse(body);
      expect(request.messages[0].content).toBe(cleanupPresets[preset].prompt);
      expect(request.messages[1].content).toBe('{"transcript":"um send it friday"}');
      expect(prompt).toBe(cleanupPresets[preset].prompt);
    }
  );
  test('custom prompt is trimmed; empty and oversized inputs are rejected before sending', () => {
    expect(createCleanupRequest('raw', 'Custom', '  Keep my voice  ', connection).prompt).toBe(
      'Keep my voice'
    );
    expect(() => createCleanupRequest('raw', 'Custom', '  ', connection)).toThrow(CleanupError);
    expect(() =>
      createCleanupRequest('raw', 'Message', '', { ...connection, maxBodyBytes: 1 })
    ).toThrow(/too long/);
  });
  test('only a complete nonempty text completion is accepted', () => {
    expect(
      readCleanup({ choices: [{ finish_reason: 'stop', message: { content: ' Result ' } }] })
    ).toBe('Result');
    for (const response of [
      {},
      { choices: [] },
      { choices: [{ finish_reason: 'length', message: { content: 'partial' } }] },
      { choices: [{ finish_reason: 'stop', message: { content: '   ' } }] },
    ])
      expect(() => readCleanup(response)).toThrow(CleanupError);
  });
});
