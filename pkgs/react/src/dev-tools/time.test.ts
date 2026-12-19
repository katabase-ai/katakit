import { expect, test } from 'vitest';
import { splitLane } from './time';

test('keeps an unqualified lane name intact', () => {
  expect(splitLane('status')).toEqual({ group: '', name: 'status' });
  expect(splitLane('')).toEqual({ group: '', name: '' });
});

test('splits qualified lane names at the last dot', () => {
  expect(splitLane('#1 plugin.status')).toEqual({ group: '#1 plugin', name: 'status' });
  expect(splitLane('#1 plugin.nested.status')).toEqual({
    group: '#1 plugin.nested',
    name: 'status',
  });
});
