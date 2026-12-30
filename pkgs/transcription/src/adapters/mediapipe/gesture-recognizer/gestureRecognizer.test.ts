import { expose, proxy } from 'comlink';
import { afterEach, expect, it, vi } from 'vitest';
import { gestureRecognizer } from './gestureRecognizer';

afterEach(() => vi.doUnmock('./gestureRecognizer.worker?worker&inline'));

const setup = () => {
  const { port1, port2 } = new MessageChannel();
  const terminate = vi.fn(() => {
    port1.close();
    port2.close();
  });
  vi.doMock('./gestureRecognizer.worker?worker&inline', () => ({
    default: class {
      constructor() {
        return Object.assign(port1, { terminate });
      }
    },
  }));
  const load = vi.fn();
  expose({ load }, port2);
  const controller = new AbortController();
  const session = gestureRecognizer().create();
  return { load, session, controller, terminate };
};

it('transfers frames and emits each gesture result before submission completes', async () => {
  const hand = { timestampMs: 42, gestures: [[{ categoryName: 'Victory', score: 0.9 }]] };
  const empty = { timestampMs: 64, gestures: [] };
  const { load, session, controller, terminate } = setup();
  const recognize = vi.fn().mockReturnValueOnce(hand).mockReturnValueOnce(empty);
  load.mockResolvedValue(proxy(recognize));
  const result = vi.fn();
  session.emitter.on('result', result);
  const started = await session.start(controller.signal);

  for (const expected of [hand, empty]) {
    // Node has no VideoFrame. An ArrayBuffer exercises the same transferable path.
    const frame = Object.assign(new ArrayBuffer(8), { close: vi.fn() });
    await started.addVideoFrame(frame as unknown as VideoFrame);
    expect(frame.byteLength).toBe(0);
    expect(result).toHaveBeenLastCalledWith(expected);
  }
  controller.abort();
  expect(result).toHaveBeenCalledTimes(2);
  expect(terminate).toHaveBeenCalledOnce();
});

it('cancels a pending download and releases the worker', async () => {
  const loading = Promise.withResolvers<void>();
  const { load, session, controller, terminate } = setup();
  load.mockImplementation(() => {
    loading.resolve();
    return new Promise(() => {});
  });
  const pending = session.start(controller.signal);
  await loading.promise;
  controller.abort();
  await expect(pending).rejects.toBe(controller.signal.reason);
  expect(terminate).toHaveBeenCalledOnce();
});

it('rejects startup and releases the worker when the model fails to load', async () => {
  const { load, session, controller, terminate } = setup();
  load.mockRejectedValue(new Error('Model unavailable'));
  await expect(session.start(controller.signal)).rejects.toThrow('Model unavailable');
  controller.abort();
  expect(terminate).toHaveBeenCalledOnce();
});

it('aborts in-flight recognition and releases a frame submitted after cancellation', async () => {
  const processing = Promise.withResolvers<void>();
  const { load, session, controller, terminate } = setup();
  load.mockResolvedValue(
    proxy(() => {
      processing.resolve();
      return new Promise(() => {});
    })
  );
  const result = vi.fn();
  session.emitter.on('result', result);
  const started = await session.start(controller.signal);
  const frame = Object.assign(new ArrayBuffer(8), { close: vi.fn() });
  const pending = started.addVideoFrame(frame as unknown as VideoFrame);
  await processing.promise;
  controller.abort();
  await expect(pending).rejects.toBe(controller.signal.reason);
  const late = { close: vi.fn() };
  await expect(started.addVideoFrame(late as unknown as VideoFrame)).rejects.toBe(
    controller.signal.reason
  );
  expect(late.close).toHaveBeenCalledOnce();
  expect(result).not.toHaveBeenCalled();
  expect(terminate).toHaveBeenCalledOnce();
});
