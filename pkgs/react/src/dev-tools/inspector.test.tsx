import { act, render } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import type { Delivery } from './deliveries';
import { Inspector } from './inspector';

afterEach(() => vi.unstubAllGlobals());

test('Strict Mode fetches each inspected stack once, keeps the current selection, and aborts on unmount', async () => {
  let resolveFirstMap!: (response: Response) => void;
  const sourceMap = (source: string) =>
    Response.json({ version: 3, names: [], sources: [`../${source}`], mappings: 'AAAA' });
  const fetchFile = vi.fn((url: string | URL, _options?: RequestInit): Promise<Response> => {
    const path = String(url);
    if (path.endsWith('/a.js.map'))
      return new Promise(resolve => {
        resolveFirstMap = resolve;
      });
    if (path.endsWith('/b.js.map')) return Promise.resolve(sourceMap('b-original.ts'));
    return Promise.resolve(new Response('', { headers: { SourceMap: `${path}.map` } }));
  });
  vi.stubGlobal('fetch', fetchFile);
  const delivery = (file: string): Delivery => ({
    lane: '#1 Sample.value$',
    messageNumber: file === 'a' ? 1 : 2,
    time: 1,
    value: file,
    stack: `at deliver (${window.location.origin}/${file}.js:1:1)`,
  });
  const first = delivery('a');
  const second = delivery('b');
  const props = { pinned: false, release: vi.fn(), origin: 0 };
  const view = render(
    <StrictMode>
      <Inspector {...props} event={first} />
    </StrictMode>
  );
  try {
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchFile.mock.calls.filter(([url]) => String(url).endsWith('/a.js'))).toHaveLength(1);
    const signal = fetchFile.mock.calls[0]?.[1]?.signal;
    expect(signal?.aborted).toBe(false);

    view.rerender(
      <StrictMode>
        <Inspector {...props} event={second} />
      </StrictMode>
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(view.getByText('b-original.ts:1')).toBeTruthy();
    resolveFirstMap(sourceMap('a-original.ts'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(view.getByText('b-original.ts:1')).toBeTruthy();
    expect(view.queryByText('a-original.ts:1')).toBeNull();

    view.rerender(
      <StrictMode>
        <Inspector {...props} event={first} />
      </StrictMode>
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(view.getByText('a-original.ts:1')).toBeTruthy();
    expect(fetchFile.mock.calls.filter(([url]) => String(url).endsWith('/a.js'))).toHaveLength(1);

    view.unmount();
    expect(signal?.aborted).toBe(true);
  } finally {
    view.unmount();
  }
});
