// @vitest-environment happy-dom
import { act, render } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { expect, test, vi } from 'vitest';
import { moonshine } from '@katakit/transcription/adapters/moonshine';
import { useMicrophone } from '@katakit/transcription/react';
import { createGallerySpeech } from '../shared/createGallerySpeech';
import { createGalleryCapture } from './galleryCapture';

vi.mock('@katakit/transcription/adapters/moonshine', { spy: true });
vi.mock('@katakit/transcription/react', async original => ({
  ...(await original<typeof import('@katakit/transcription/react')>()),
  useMicrophone: vi.fn(),
}));

test('preload keeps capture off; pause and navigation route streaming segments to the current lease', async () => {
  const adapter = moonshine({ arch: 'small' });
  adapter.start = vi.fn();
  adapter.stop = vi.fn();
  vi.mocked(moonshine).mockReturnValue(adapter);
  const microphone = {
    enabled: false,
    stream: undefined,
    sampleRate: undefined,
    getLevel: undefined,
    enable: vi.fn(async () => {}),
    disable: vi.fn(),
  };
  vi.mocked(useMicrophone).mockReturnValue(microphone);
  let owner!: ReturnType<typeof createGallerySpeech>;
  const Host = () => {
    const [engine, renderEngine] = useState<ReactNode>(null);
    [owner] = useState(() =>
      createGallerySpeech({
        createTranscriber: options => createGalleryCapture(options, renderEngine),
      })
    );
    return engine;
  };
  const view = render(<Host />);
  const sink = () => ({ ingestSegment: vi.fn(), updateProvisional: vi.fn(), close: vi.fn() });
  const first = sink();
  const lease = owner.attach(() => first);
  await lease.ready;
  let loaded!: ReturnType<typeof owner.load>;
  await act(async () => {
    loaded = owner.load();
  });
  act(() => adapter.emitter.emit('loading', { loaded: 1, total: 1 }));
  await loaded;
  expect(microphone.enable).not.toHaveBeenCalled();
  await act(() => owner.start());
  const segment = { text: 'first', startMs: 200, endMs: 500 };
  act(() => adapter.emitter.emit('segment', segment));
  expect(first.ingestSegment).toHaveBeenCalledWith({
    ...segment,
    id: expect.any(String),
    sourceId: expect.any(String),
  });
  await act(() => lease.release());
  expect(microphone.disable).toHaveBeenCalledOnce();
  const second = sink();
  await owner.attach(() => second).ready;
  act(() => adapter.emitter.emit('segment', segment));
  expect(second.ingestSegment).not.toHaveBeenCalled();
  await act(() => owner.start());
  act(() => adapter.emitter.emit('provisionalSegment', { text: 'second draft' }));
  expect(second.updateProvisional).toHaveBeenCalledWith('second draft');
  expect(adapter.start).toHaveBeenCalledOnce();
  await act(() => owner.dispose());
  expect(adapter.stop).toHaveBeenCalledOnce();
  view.unmount();
});
