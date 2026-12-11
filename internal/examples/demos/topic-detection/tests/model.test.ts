import { expect, test } from 'vitest';
import { parseTopicCompletion } from '../src/topic/model';
import { completion } from './helpers';

test.each([
  {},
  { choices: [] },
  { choices: [{ finish_reason: 'length', message: { content: '{"topic":"Partial"}' } }] },
  { choices: [{ finish_reason: 'stop', message: { content: 'not JSON' } }] },
  completion(''),
  completion('one two three four five six seven eight'),
  { choices: [{ finish_reason: 'stop', message: { content: '{"topic":"Valid", "extra":true}' } }] },
])('rejects malformed or incomplete model output: %j', value => {
  expect(() => parseTopicCompletion(value)).toThrow(/The model/);
});

test('unknown is an explicit valid result, and titles are normalized before recording', () => {
  expect(parseTopicCompletion(completion(null))).toBeNull();
  expect(parseTopicCompletion(completion('  Planning a pilot  '))).toBe('Planning a pilot');
});
