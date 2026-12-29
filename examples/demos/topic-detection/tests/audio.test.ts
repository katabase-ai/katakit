import { expect, test, vi } from 'vitest';
import type { MicrophoneOptions } from '../src/audio/transcriber';
import { createAudioInput } from '../src/audio/createAudioInput';
import type { prepareMediaCapture } from '../src/audio/mediaCapture';
import { deferred } from './helpers';

const fixture = () => {
  const events: string[] = [];
  const final = vi.fn();
  const onLevel = vi.fn();
  const helpers: { options: MicrophoneOptions; id?: string; drain?: Promise<void> }[] = [];
  const create = (options: MicrophoneOptions) => {
    const helper: (typeof helpers)[number] = { options };
    helpers.push(helper);
    return {
      load: vi.fn(async () => {}),
      start: vi.fn(async (input?: { sourceId?: string }) => {
        helper.id = input?.sourceId;
        options.onState?.({ phase: 'running' });
      }),
      write: vi.fn(() => events.push('write')),
      stop: vi.fn(async () => {
        events.push('drain');
        await helper.drain;
        if (helper.id) options.onFinal({ id: 'tail', sourceId: helper.id, text: 'Last words' });
        options.onStop?.();
      }),
      dispose: vi.fn(async () => {
        events.push('dispose');
      }),
    };
  };
  const captures: Parameters<typeof prepareMediaCapture>[0][] = [];
  let mediaStart: Promise<void> | undefined;
  let mediaReady: Promise<void> | undefined;
  let feed: (samples: Float32Array, rate: number) => void = () => {};
  const capture = vi.fn((options: Parameters<typeof prepareMediaCapture>[0]) => {
    captures.push(options);
    return {
      ready: mediaReady,
      start: async (write: (pcm: Float32Array, rate: number) => void) => {
        feed = write;
        await mediaStart;
        options.signal.throwIfAborted();
        write(new Float32Array([0.1]), 16000);
      },
      stop: vi.fn(async () => {
        events.push('media-stop');
      }),
    };
  });
  const microphone = vi.fn(create),
    browser = vi.fn(create);
  const input = createAudioInput(
    { onFinal: final, onLevel, onStop: () => events.push('flush') },
    { microphone, browser, capture }
  );
  return {
    input,
    events,
    final,
    onLevel,
    feed: (samples: Float32Array) => feed(samples, 16000),
    helpers,
    captures,
    microphone,
    browser,
    capture,
    delayMedia: (promise: Promise<void>) => {
      mediaStart = promise;
    },
    delayGrant: (promise: Promise<void>) => {
      mediaReady = promise;
    },
  };
};

test.each(['clip', 'tab'] as const)(
  'a second %s replaces the running source after drain',
  async source => {
    const f = fixture();
    await f.input.select(source);
    if (source === 'clip') f.input.setFile(new File(['one'], 'one.wav'));
    f.input.prepare();
    await f.input.start({ sourceId: 'one' });
    const tab = source === 'tab' ? f.input.requestTab() : undefined;
    await tab?.ready;
    await f.input.select(source);
    expect(f.final).toHaveBeenCalledWith(expect.objectContaining({ sourceId: 'one' }));
    if (tab) tab.use();
    else {
      f.input.setFile(new File(['two'], 'two.wav'));
      f.input.prepare();
    }
    expect(f.captures[1]?.file?.name).toBe(source === 'clip' ? 'two.wav' : undefined);
    await f.input.start({ sourceId: 'two' });
    expect(f.helpers).toHaveLength(1);
    expect(f.helpers[0]?.id).toBe('two');
    expect(f.input.state$.value.input.phase).toBe('running');
    await f.input.dispose();
  }
);

test.each(['clip', 'tab'] as const)(
  '%s drives the level indicator from PCM and clears it on stop',
  async source => {
    const f = fixture();
    await f.input.select(source);
    if (source === 'clip') f.input.setFile(new File(['audio'], 'sample.wav'));
    f.input.prepare();
    await f.input.start();
    f.feed(new Float32Array(1600));
    expect(f.input.state$.value.level).toBe(0);
    f.feed(new Float32Array(1600).fill(0.06));
    expect(f.input.state$.value.level).toBeGreaterThan(0.2);
    expect(f.input.state$.value.level).toBeLessThan(1);
    expect(f.final).not.toHaveBeenCalled();
    expect(f.onLevel).toHaveBeenLastCalledWith(f.input.state$.value.level);
    await f.input.stop();
    expect(f.onLevel).toHaveBeenLastCalledWith(0);
    f.feed(new Float32Array(1600).fill(1));
    expect(f.input.state$.value.level).toBe(0);
    await f.input.dispose();
  }
);

test('source selection is inert; explicit preparation precedes recognition, stop drains before disposal', async () => {
  const f = fixture();
  await f.input.select('tab');
  expect(f.capture).not.toHaveBeenCalled();
  expect(f.browser).not.toHaveBeenCalled();
  f.input.prepare();
  expect(f.capture).toHaveBeenCalledOnce();
  expect(f.browser).not.toHaveBeenCalled();
  await f.input.start({ sourceId: 'tab' });
  expect(f.input.captureWhileHidden()).toBe(true);
  const drain = deferred<void>();
  f.helpers[0]!.drain = drain.promise;
  const disposal = f.input.dispose();
  await vi.waitFor(() => expect(f.events).toContain('drain'));
  expect(f.events).not.toContain('dispose');
  drain.resolve();
  await disposal;
  expect(f.final).toHaveBeenCalledWith({ id: 'tail', sourceId: 'tab', text: 'Last words' });
  expect(f.events.indexOf('media-stop')).toBeLessThan(f.events.indexOf('drain'));
  expect(f.events.indexOf('drain')).toBeLessThan(f.events.indexOf('dispose'));
});

test('switching an active source waits for its final words and releases it before the next starts', async () => {
  const f = fixture();
  await f.input.start({ sourceId: 'mic-1' });
  const drain = deferred<void>();
  f.helpers[0]!.drain = drain.promise;
  const switching = f.input.select('clip');
  await vi.waitFor(() => expect(f.events).toContain('drain'));
  expect(f.input.state$.value.source).toBe('microphone');
  expect(f.capture).not.toHaveBeenCalled();
  expect(f.browser).not.toHaveBeenCalled();
  drain.resolve();
  await switching;
  expect(f.final).toHaveBeenCalledWith({ id: 'tail', sourceId: 'mic-1', text: 'Last words' });
  expect(f.events.indexOf('drain')).toBeLessThan(f.events.indexOf('dispose'));
  expect(f.input.state$.value.source).toBe('clip');
  expect(f.browser).not.toHaveBeenCalled();
  await f.input.dispose();
});

test('pending tab grant is acquired before the previous capture drains and used only afterward', async () => {
  const f = fixture();
  await f.input.start({ sourceId: 'mic' });
  const drain = deferred<void>();
  f.helpers[0]!.drain = drain.promise;
  const grant = deferred<void>();
  f.delayGrant(grant.promise);
  const tab = f.input.requestTab();
  expect(f.capture).toHaveBeenCalledOnce();
  expect(f.input.state$.value.source).toBe('microphone');
  expect(f.events).not.toContain('drain');
  f.captures[0]!.onProgress(30, 60);
  expect(f.input.state$.value.position).toBe(0);
  grant.resolve();
  await tab.ready;
  const switching = f.input.select('tab');
  await vi.waitFor(() => expect(f.events).toContain('drain'));
  expect(f.input.state$.value.source).toBe('microphone');
  drain.resolve();
  await switching;
  tab.use();
  await f.input.start({ sourceId: 'tab' });
  expect(f.capture).toHaveBeenCalledOnce();
  expect(f.final).toHaveBeenCalledWith({ id: 'tail', sourceId: 'mic', text: 'Last words' });
  expect(f.input.state$.value.source).toBe('tab');
  expect(f.input.state$.value.input.phase).toBe('running');
  await f.input.dispose();
});

test('cancelled tab chooser releases its grant without stopping the old capture', async () => {
  const f = fixture();
  await f.input.start({ sourceId: 'mic' });
  const grant = deferred<void>();
  f.delayGrant(grant.promise);
  const tab = f.input.requestTab();
  await tab.release();
  await expect(tab.ready).rejects.toBeDefined();
  expect(f.captures[0]!.signal.aborted).toBe(true);
  expect(f.events).toContain('media-stop');
  expect(f.events).not.toContain('drain');
  expect(f.input.state$.value.source).toBe('microphone');
  expect(f.input.state$.value.input.phase).toBe('running');
  grant.resolve();
  expect(() => tab.use()).toThrow('Tab sharing is no longer available.');
  await f.input.dispose();
});

test('disposing with a pending tab request releases it and drains the old source', async () => {
  const f = fixture();
  await f.input.start({ sourceId: 'mic' });
  const grant = deferred<void>();
  f.delayGrant(grant.promise);
  const tab = f.input.requestTab();
  const disposal = f.input.dispose();
  await disposal;
  await expect(tab.ready).rejects.toBeDefined();
  expect(f.captures[0]!.signal.aborted).toBe(true);
  expect(f.events.indexOf('media-stop')).toBeLessThan(f.events.indexOf('drain'));
  expect(f.events.indexOf('drain')).toBeLessThan(f.events.indexOf('dispose'));
  expect(() => tab.use()).toThrow('Tab sharing is no longer available.');
  grant.resolve();
});

test('cancelling the sharing dialog finishes without waiting for permission or starting a model', async () => {
  const f = fixture();
  const permission = deferred<void>();
  f.delayGrant(permission.promise);
  await f.input.select('tab');
  f.input.prepare();
  const start = f.input.start();
  await f.input.stop();
  await start;
  expect(f.browser.mock.results[0]!.value.start).not.toHaveBeenCalled();
  expect(f.input.state$.value.input.phase).toBe('ready');
  permission.resolve();
  await f.input.dispose();
});

test('clip pause/resume retains its position, completion stops, and a different source has distinct admission', async () => {
  const f = fixture();
  await f.input.select('clip');
  const file = new File(['audio'], 'sample.wav');
  f.input.setFile(file);
  f.input.prepare();
  await f.input.start({ sourceId: 'clip-1' });
  f.captures[0]!.onProgress(12, 30);
  await f.input.stop();
  f.input.prepare();
  expect(f.captures[1]!.file).toBe(file);
  expect(f.captures[1]!.position).toBe(12);
  await f.input.start({ sourceId: 'clip-2' });
  f.captures[1]!.onEnded();
  await vi.waitFor(() => expect(f.input.state$.value.input.phase).toBe('ready'));
  expect(f.input.state$.value.finished).toBe(true);
  await f.input.select('microphone');
  expect(f.input.captureWhileHidden()).toBe(false);
  await f.input.start({ sourceId: 'mic' });
  const count = f.final.mock.calls.length;
  f.helpers[0]!.options.onFinal({ sourceId: 'clip-2', id: 'late', text: 'Late words' });
  expect(f.final).toHaveBeenCalledTimes(count);
  await f.input.dispose();
});

test('cancelled tab setup cannot start capture after a late grant, and retry remains usable', async () => {
  const f = fixture();
  const permission = deferred<void>();
  f.delayMedia(permission.promise);
  await f.input.select('tab');
  f.input.prepare();
  const start = f.input.start();
  const stop = f.input.stop();
  expect(f.captures[0]!.signal.aborted).toBe(true);
  permission.resolve();
  await Promise.all([start, stop]);
  expect(f.input.state$.value.input.phase).toBe('ready');
  expect(f.events).not.toContain('write');
  f.input.prepare();
  await f.input.start();
  expect(f.input.state$.value.input.phase).toBe('running');
  await f.input.dispose();
});

test('a missing-audio error retains prior accepted content and can be retried', async () => {
  const f = fixture();
  await f.input.start({ sourceId: 'mic' });
  await f.input.select('tab');
  const count = f.final.mock.calls.length;
  f.delayMedia(Promise.reject(new Error('No audio was shared.')));
  f.input.prepare();
  await f.input.start();
  expect(f.input.state$.value.input.error?.message).toContain('No audio');
  expect(f.final.mock.calls.length).toBeGreaterThanOrEqual(count);
  expect(f.events).not.toContain('write');
  await f.input.dispose();
});

test('blocked local clip playback reports an error rather than appearing cancelled', async () => {
  const f = fixture();
  await f.input.select('clip');
  f.input.setFile(new File(['audio'], 'sample.wav'));
  f.delayMedia(Promise.reject(new DOMException('Playback was blocked', 'NotAllowedError')));
  f.input.prepare();
  await f.input.start();
  expect(f.input.state$.value.input.error?.message).toContain('Playback was blocked');
  await f.input.dispose();
});
