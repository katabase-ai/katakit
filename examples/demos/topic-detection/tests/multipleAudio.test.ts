import { expect, test, vi } from 'vitest';
import type { MicrophoneOptions } from '../src/audio/transcriber';
import { createAudioInput } from '../src/audio/createAudioInput';
import { createMultipleAudioInput } from '../src/audio/createMultipleAudioInput';
import type { prepareMediaCapture } from '../src/audio/mediaCapture';
import { createTopicDemo } from '../src/topic/createTopicDemo';
import { deferred } from './helpers';

const fixture = (runtimeOverride?: ReturnType<typeof createTopicDemo>) => {
  const events: string[] = [];
  const ingestSegment = vi.fn();
  const flush = vi.fn();
  const completeTurnForSource = vi.fn();
  let startup: Promise<void> | undefined;
  const helpers: {
    options: MicrophoneOptions;
    id?: string;
    writes: number;
    drain?: Promise<void>;
    emitTail?: boolean;
  }[] = [];
  const recognizer = vi.fn((options: MicrophoneOptions) => {
    const helper: (typeof helpers)[number] = { options, writes: 0 };
    helpers.push(helper);
    return {
      load: vi.fn(async () => {}),
      start: vi.fn(async (input?: { sourceId?: string }) => {
        helper.id = input?.sourceId;
        await startup;
        options.onState?.({ phase: 'running' });
      }),
      write: vi.fn(() => {
        helper.writes++;
      }),
      stop: vi.fn(async () => {
        events.push(`drain-${helper.id}`);
        await helper.drain;
        if (helper.id && helper.emitTail !== false)
          options.onFinal({ id: 'tail', sourceId: helper.id, text: `Tail ${helper.id}` });
        options.onStop?.();
      }),
      dispose: vi.fn(async () => {
        events.push(`dispose-${helper.id}`);
      }),
    };
  });
  let grant: Promise<void> | undefined;
  let mediaError: Error | undefined;
  const captures: {
    options: Parameters<typeof prepareMediaCapture>[0];
    feed?: (samples: Float32Array, rate: number) => void;
    stop: ReturnType<typeof vi.fn>;
  }[] = [];
  const capture = vi.fn((options: Parameters<typeof prepareMediaCapture>[0]) => {
    const item = {
      options,
      feed: undefined as ((samples: Float32Array, rate: number) => void) | undefined,
      stop: vi.fn(async () => {
        events.push('media-stop');
      }),
    };
    captures.push(item);
    return {
      ready: grant,
      start: vi.fn(async (write: (samples: Float32Array, rate: number) => void) => {
        item.feed = write;
        if (mediaError) throw mediaError;
      }),
      stop: item.stop,
    };
  });
  const runtime =
    runtimeOverride ??
    ({ ingestSegment, flush, completeTurnForSource } as unknown as ReturnType<
      typeof createTopicDemo
    >);
  const owner = createMultipleAudioInput(runtime, (options, _, source) =>
    createAudioInput(options, { microphone: recognizer, browser: recognizer, capture }, source)
  );
  return {
    owner,
    helpers,
    captures,
    ingestSegment,
    flush,
    events,
    delayStartup: (value: Promise<void>) => {
      startup = value;
    },
    delayGrant: (value: Promise<void>) => {
      grant = value;
    },
    failMediaStart: (error: Error) => {
      mediaError = error;
    },
  };
};

test('switching modes after a grant during startup leaves the tab reusable', async () => {
  const f = fixture();
  const startup = deferred<void>();
  f.delayStartup(startup.promise);
  f.owner.add('tab', true);
  await vi.waitFor(() => expect(f.helpers[0]?.id).toBeDefined());
  const id = f.owner.state$.value.instances[0]!.id;
  await f.owner.stopAll();
  startup.resolve();
  expect(f.captures[0]?.options.signal.aborted).toBe(true);
  f.owner.start(id);
  await vi.waitFor(() => expect(f.owner.state$.value.listening).toBe(true));
  expect(f.captures).toHaveLength(2);
  expect(f.owner.state$.value.instances[0]).toMatchObject({ id, shared: true });
  await f.owner.dispose();
});

test('two clips transcribe independently; removing one drains its tail before releasing it', async () => {
  const f = fixture();
  f.owner.addClip(new File(['a'], 'one.wav'), true);
  f.owner.addClip(new File(['b'], 'two.wav'), true);
  await vi.waitFor(() =>
    expect(f.owner.state$.value.instances.map(item => item.state.input.phase)).toEqual([
      'running',
      'running',
    ])
  );
  const [first, second] = f.owner.state$.value.instances;
  expect(first!.id).not.toBe(second!.id);
  expect(f.helpers.map(helper => helper.id)).toHaveLength(2);
  const drain = deferred<void>();
  f.helpers[0]!.drain = drain.promise;
  f.owner.remove(first!.id);
  await vi.waitFor(() => expect(f.events).toContain(`drain-${f.helpers[0]!.id}`));
  expect(f.owner.state$.value.instances).toHaveLength(2);
  expect(f.owner.state$.value.instances[1]!.state.input.phase).toBe('running');
  expect(f.events).not.toContain(`dispose-${f.helpers[0]!.id}`);
  drain.resolve();
  await vi.waitFor(() => expect(f.owner.state$.value.instances).toHaveLength(1));
  expect(f.ingestSegment).toHaveBeenCalledWith(
    expect.objectContaining({ sourceId: f.helpers[0]!.id })
  );
  expect(f.events.indexOf(`drain-${f.helpers[0]!.id}`)).toBeLessThan(
    f.events.indexOf(`dispose-${f.helpers[0]!.id}`)
  );
  expect(f.owner.state$.value.listening).toBe(true);
  await f.owner.dispose();
});

test('removing an idle tile does not finish another running source’s pending turn', async () => {
  const runtime = createTopicDemo();
  const f = fixture(runtime);
  try {
    f.owner.addClip(new File(['a'], 'idle.wav'), false);
    f.owner.addClip(new File(['b'], 'active.wav'), true);
    await vi.waitFor(() => expect(f.owner.state$.value.listening).toBe(true));
    runtime.ingestSegment({
      sourceId: f.helpers[0]!.id!,
      id: 'words',
      text: 'Keep this turn pending.',
      startMs: 0,
      endMs: 100,
    });
    expect(runtime.state$.get().current?.text).toBe('Keep this turn pending.');
    f.owner.remove(f.owner.state$.value.instances[0]!.id);
    await vi.waitFor(() => expect(f.owner.state$.value.instances).toHaveLength(1));
    expect(runtime.state$.get().current?.text).toBe('Keep this turn pending.');
    expect(runtime.state$.get().completed).toHaveLength(0);
    f.owner.stop(f.owner.state$.value.instances[0]!.id);
    await vi.waitFor(() => expect(runtime.state$.get().completed).toHaveLength(1));
    expect(runtime.state$.get().completed[0]?.text).toContain('Keep this turn pending.');
  } finally {
    await f.owner.dispose();
    runtime.close();
  }
});

test('one recognizer ending a turn or stopping does not finish another live source', async () => {
  const runtime = createTopicDemo();
  const f = fixture(runtime);
  try {
    f.owner.addClip(new File(['a'], 'one.wav'), true);
    f.owner.addClip(new File(['b'], 'two.wav'), true);
    await vi.waitFor(() => expect(f.helpers).toHaveLength(2));
    await vi.waitFor(() => expect(f.owner.state$.value.listening).toBe(true));
    const [first, second] = f.helpers;
    first!.options.onFinal({ sourceId: first!.id!, id: '1', text: 'First.' });
    second!.options.onFinal({ sourceId: second!.id!, id: '1', text: 'Second.' });
    first!.options.onTurnEnd?.(first!.id!);
    expect(runtime.state$.get().completed.map(turn => turn.text)).toEqual(['First.']);
    expect(runtime.state$.get().current?.text).toBe('Second.');
    first!.emitTail = false;
    f.owner.stop(f.owner.state$.value.instances[0]!.id);
    await vi.waitFor(() =>
      expect(f.owner.state$.value.instances[0]!.state.input.phase).toBe('ready')
    );
    expect(runtime.state$.get().current?.text).toBe('Second.');
    second!.options.onTurnEnd?.(second!.id!);
    expect(runtime.state$.get().completed.map(turn => turn.text)).toEqual(['First.', 'Second.']);
  } finally {
    await f.owner.dispose();
    runtime.close();
  }
});

test('cancelled auto-start tab picker adds nothing and leaves another source running', async () => {
  const f = fixture();
  f.owner.addClip(new File(['a'], 'one.wav'), true);
  await vi.waitFor(() => expect(f.owner.state$.value.listening).toBe(true));
  let deny!: (cause: unknown) => void;
  const permission = new Promise<void>((_resolve, reject) => {
    deny = reject;
  });
  f.delayGrant(permission);
  f.owner.add('tab', true);
  expect(f.captures).toHaveLength(2);
  expect(f.owner.state$.value.instances).toHaveLength(1);
  deny(new DOMException('Cancelled', 'NotAllowedError'));
  await vi.waitFor(() => expect(f.captures[1]!.stop).toHaveBeenCalled());
  expect(f.owner.state$.value.instances).toHaveLength(1);
  expect(f.owner.state$.value.listening).toBe(true);
  await f.owner.dispose();
});

test('manual tab is retryable after picker cancellation; Ignore gates new PCM without closing sharing', async () => {
  const f = fixture();
  f.owner.add('tab', false);
  const id = f.owner.state$.value.instances[0]!.id;
  expect(f.captures).toHaveLength(0);
  let deny!: (cause: unknown) => void;
  const permission = new Promise<void>((_resolve, reject) => {
    deny = reject;
  });
  f.delayGrant(permission);
  f.owner.start(id);
  expect(f.captures).toHaveLength(1);
  expect(f.owner.state$.value.instances[0]!.requesting).toBe(true);
  deny(new DOMException('Cancelled', 'NotAllowedError'));
  await vi.waitFor(() => expect(f.owner.state$.value.instances[0]!.requesting).toBe(false));
  expect(f.owner.state$.value.instances[0]!.shared).toBe(false);
  f.delayGrant(Promise.resolve());
  f.owner.start(id);
  await vi.waitFor(() =>
    expect(f.owner.state$.value.instances[0]!.state.input.phase).toBe('running')
  );
  expect(f.owner.state$.value.instances[0]!.shared).toBe(true);
  const capture = f.captures[1]!;
  capture.feed?.(new Float32Array([0.2]), 16000);
  expect(f.helpers[0]!.writes).toBe(1);
  f.owner.ignore(id);
  capture.feed?.(new Float32Array([0.2]), 16000);
  expect(f.helpers[0]!.writes).toBe(1);
  expect(capture.stop).not.toHaveBeenCalled();
  f.owner.ignore(id);
  capture.feed?.(new Float32Array([0.2]), 16000);
  expect(f.helpers[0]!.writes).toBe(2);
  f.owner.remove(id);
  await vi.waitFor(() => expect(f.owner.state$.value.instances).toHaveLength(0));
  expect(capture.stop).toHaveBeenCalled();
  await f.owner.dispose();
});

test('switching modes cancels a pending tab grant before it can create a tile', async () => {
  const f = fixture();
  const permission = deferred<void>();
  f.delayGrant(permission.promise);
  f.owner.add('tab', true);
  await f.owner.stopAll();
  expect(f.captures[0]!.options.signal.aborted).toBe(true);
  permission.resolve();
  await vi.waitFor(() => expect(f.captures[0]!.stop).toHaveBeenCalled());
  expect(f.owner.state$.value.instances).toHaveLength(0);
  await f.owner.dispose();
});

test('failed tab startup does not leave a stale shared grant on its tile', async () => {
  const f = fixture();
  f.delayGrant(Promise.resolve());
  f.failMediaStart(new Error('Audio worklet failed'));
  f.owner.add('tab', false);
  const id = f.owner.state$.value.instances[0]!.id;
  f.owner.start(id);
  await vi.waitFor(() =>
    expect(f.owner.state$.value.instances[0]!.state.input.phase).toBe('error')
  );
  await vi.waitFor(() => expect(f.owner.state$.value.instances[0]!.shared).toBe(false));
  expect(f.owner.state$.value.instances[0]!.id).toBe(id);
  expect(f.captures[0]!.stop).toHaveBeenCalled();
  await f.owner.dispose();
});
