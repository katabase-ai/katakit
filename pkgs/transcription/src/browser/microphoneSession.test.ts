import { expect, it, vi } from 'vitest';
import { createMicrophoneSession, type createMicrophoneStream } from './index';

type Stream = Awaited<ReturnType<typeof createMicrophoneStream>>;
const stream = (): Stream => ({
  getStream: () => new ReadableStream<Float32Array>(),
  getLevel: () => 0,
  sampleRate: 48_000,
  stop: vi.fn(async () => {}),
});

it('shares an opening request and cancels it without waiting for the permission dialog', async () => {
  const permission = Promise.withResolvers<Stream>();
  const next = stream();
  const open = vi.fn(async () => next).mockReturnValueOnce(permission.promise);
  const session = createMicrophoneSession(open);
  const first = session.enable();
  expect(session.enable()).toBe(first);
  expect(session.opening).toBe(true);
  await session.disable();
  expect(await first).toBeUndefined();
  expect(session.opening).toBe(false);
  expect(await session.enable()).toBe(next);
  const late = stream();
  permission.resolve(late);
  await permission.promise;
  expect(late.stop).toHaveBeenCalledOnce();
  expect(session.current).toBe(next);
  expect(await session.enable()).toBe(next);
  expect(open).toHaveBeenCalledTimes(2);
  await session.disable();
  expect(next.stop).toHaveBeenCalledOnce();
});

it('waits for stop before reopening and lets disable cancel the queued enable', async () => {
  const closing = Promise.withResolvers<void>();
  const first = stream();
  vi.mocked(first.stop).mockReturnValue(closing.promise);
  const open = vi.fn(async () => first);
  const session = createMicrophoneSession(open);
  await session.enable();
  const stopping = session.disable();
  expect(session.current).toBeUndefined();
  const retry = session.enable();
  const again = session.disable();
  expect(await retry).toBeUndefined();
  closing.resolve();
  await Promise.all([stopping, again]);
  expect(open).toHaveBeenCalledOnce();
  expect(first.stop).toHaveBeenCalledOnce();
});

it('propagates permission failures and allows another attempt', async () => {
  const next = stream();
  const denied = new DOMException('Denied', 'NotAllowedError');
  const session = createMicrophoneSession(vi.fn(async () => next).mockRejectedValueOnce(denied));
  await expect(session.enable()).rejects.toBe(denied);
  expect(session.opening).toBe(false);
  expect(await session.enable()).toBe(next);
  await session.disable();
});
