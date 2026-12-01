import { expect, it } from 'vitest';
import { createPcmChunks } from './pcmChunks';

it('keeps contiguous PCM across buffer boundaries and flushes once', () => {
  const chunks = createPcmChunks(4);
  expect(chunks.push(new Float32Array([1, 2, 3]))).toEqual([]);
  expect(chunks.push(new Float32Array([4, 5, 6, 7, 8, 9]))).toEqual([
    new Float32Array([1, 2, 3, 4]),
    new Float32Array([5, 6, 7, 8]),
  ]);
  expect(chunks.flush()).toEqual(new Float32Array([9]));
  expect(chunks.flush()).toBeUndefined();
});
