import { beforeEach, expect, test, vi } from 'vitest';

let listener;
let documentOpen;
let utterances;
let capture;
let diagnostics;
let chrome;

const send = message => new Promise(resolve => listener(message, {}, resolve));

beforeEach(async () => {
  vi.resetModules();
  documentOpen = false;
  utterances = [];
  capture = undefined;
  diagnostics = undefined;
  chrome = {
    runtime: {
      onMessage: { addListener: callback => (listener = callback) },
      sendMessage: vi.fn(async message => {
        if (message.type === 'OFFSCREEN_START' || message.type === 'OFFSCREEN_STOP')
          return { ok: true };
      }),
    },
    storage: {
      session: {
        get: vi.fn(async () => ({ utterances, capture })),
        set: vi.fn(async values => {
          if (values.utterances) utterances = values.utterances;
          if (values.capture) capture = values.capture;
          if (values.diagnostics) diagnostics = values.diagnostics;
        }),
        remove: vi.fn(async () => {
          utterances = [];
        }),
      },
    },
    offscreen: {
      hasDocument: vi.fn(async () => documentOpen),
      createDocument: vi.fn(async () => {
        documentOpen = true;
      }),
      closeDocument: vi.fn(async () => {
        documentOpen = false;
      }),
    },
    tabs: { query: vi.fn(async () => [{ id: 1, url: 'https://example.com' }]) },
    tabCapture: { getMediaStreamId: vi.fn(async () => 'tab-stream') },
  };
  vi.stubGlobal('chrome', chrome);
  await import('../public/background.js');
});

test('serializes source-aware utterances, drains storage before Stop, and clears on request', async () => {
  expect(await send({ type: 'START_CAPTURE' })).toEqual({ ok: true });
  expect(chrome.offscreen.createDocument.mock.invocationCallOrder[0]).toBeLessThan(
    chrome.tabCapture.getMediaStreamId.mock.invocationCallOrder[0]
  );
  const source = { id: 'recording', startedAt: new Date(0).toISOString() };
  const captured = text => ({
    source,
    utterance: { id: text, content: { kind: 'text', text }, audio: { audioSourceId: source.id } },
  });
  listener({ type: 'TRANSCRIPT_UTTERANCE', captured: captured('First') });
  listener({ type: 'TRANSCRIPT_UTTERANCE', captured: captured('Second') });
  expect(await send({ type: 'STOP_CAPTURE' })).toEqual({ ok: true });
  expect(utterances).toEqual([captured('First'), captured('Second')]);
  expect(capture).toEqual({ phase: 'idle' });
  expect(documentOpen).toBe(false);
  expect(await send({ type: 'CLEAR_TRANSCRIPT' })).toEqual({ ok: true });
  expect(utterances).toEqual([]);
});

test('replaces an errored document before another capture', async () => {
  documentOpen = true;
  capture = { phase: 'error' };
  expect(await send({ type: 'START_CAPTURE' })).toEqual({ ok: true });
  expect(chrome.offscreen.closeDocument).toHaveBeenCalledOnce();
  expect(chrome.offscreen.createDocument).toHaveBeenCalledOnce();
});

test('persists text-free capture diagnostics for a reopened panel', async () => {
  listener({
    type: 'CAPTURE_DIAGNOSTICS',
    tab: 0.1,
    mic: undefined,
    capturedSeconds: 5,
    forwardedSeconds: 3,
    provisional: 2,
    final: 0,
    ready: true,
  });
  await vi.waitFor(() => expect(diagnostics?.capturedSeconds).toBe(5));
  expect(diagnostics).toEqual({
    tab: 0.1,
    mic: undefined,
    capturedSeconds: 5,
    forwardedSeconds: 3,
    provisional: 2,
    final: 0,
    ready: true,
  });
});
