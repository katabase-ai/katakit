import { afterEach, expect, it, vi } from 'vitest';
import { captureTraceEnabled, traceCapture } from './captureTrace';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('does not log without an explicit opt-in', () => {
  const info = vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.stubGlobal('window', {
    location: { hostname: '127.0.0.1', search: '' },
    sessionStorage: { getItem: () => null },
  });

  expect(captureTraceEnabled()).toBe(false);
  traceCapture('microphone.health', { frames: 5 });
  expect(info).not.toHaveBeenCalled();
});

it('persists an opt-in across gallery navigation without logging on another host', () => {
  const values = new Map<string, string>();
  const window = {
    location: { hostname: '127.0.0.1', search: '?captureTrace=1' },
    sessionStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  };
  vi.stubGlobal('window', window);
  const info = vi.spyOn(console, 'info').mockImplementation(() => {});

  expect(captureTraceEnabled()).toBe(true);
  window.location.search = '';
  traceCapture('microphone.health', { frames: 5 });
  expect(info).toHaveBeenCalledWith(expect.stringContaining('microphone.health'), { frames: 5 });

  window.location.hostname = 'example.com';
  traceCapture('microphone.health', { frames: 6 });
  expect(info).toHaveBeenCalledTimes(1);

  window.location.hostname = '127.0.0.1';
  window.location.search = '?captureTrace=0';
  expect(captureTraceEnabled()).toBe(false);
  window.location.search = '';
  expect(captureTraceEnabled()).toBe(false);
});
