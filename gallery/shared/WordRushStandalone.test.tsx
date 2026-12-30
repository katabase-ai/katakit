// @vitest-environment happy-dom
import { act, fireEvent, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test, vi } from 'vitest';
import { moonshine } from '@katakit/transcription/adapters/moonshine';
import { useMicrophone } from '@katakit/transcription/react';
import { developmentDemoAlias } from '../demoSourceAlias';

vi.mock('@katakit/transcription/adapters/moonshine', { spy: true });
vi.mock('@katakit/transcription/react', async original => ({
  ...(await original<typeof import('@katakit/transcription/react')>()),
  useMicrophone: vi.fn(),
}));

test('cancelling standalone microphone permission leaves the timer untouched and allows a fresh round', async ({
  onTestFinished,
}) => {
  const adapter = moonshine({ arch: 'small' });
  const startup = Promise.withResolvers<void>();
  const session = adapter.create();
  session.start = async () => {
    await startup.promise;
    return { addAudioChunk: vi.fn() };
  };
  adapter.create = () => session;
  vi.mocked(moonshine).mockReturnValue(adapter);
  const permission = Promise.withResolvers<void>();
  const disable = vi.fn();
  vi.mocked(useMicrophone).mockImplementation(() => {
    const [enabled, setEnabled] = useState(false);
    return {
      enabled,
      getStream: undefined,
      sampleRate: undefined,
      getLevel: undefined,
      enable: async () => {
        await permission.promise;
        setEnabled(true);
      },
      disable: () => {
        disable();
        setEnabled(false);
      },
    };
  });
  const container = document.createElement('div');
  container.id = 'root';
  document.body.append(container);
  const root = createRoot(container);
  vi.doMock('react-dom/client', () => ({ createRoot: () => root }));
  if (!developmentDemoAlias.length) {
    vi.stubEnv('VITE_WORD_RUSH_ENDPOINT', '/chat');
    vi.stubEnv('VITE_WORD_RUSH_MODEL', 'test');
  }
  vi.stubEnv('VITE_WORD_RUSH_DECISION_ENDPOINT', '/decisions');
  vi.stubEnv('VITE_WORD_RUSH_DECISION_MODEL', 'test');
  onTestFinished(() => {
    act(() => root.unmount());
    vi.doUnmock('react-dom/client');
    vi.unstubAllEnvs();
    container.remove();
  });
  await act(async () => {
    await import('../../examples/demos/word-rush/src/App');
  });
  const start = () => screen.getByRole('button', { name: 'Start round' });
  const header = () => within(screen.getByRole('banner'));
  const inGameStart = within(screen.getByLabelText('Collected answers')).queryByRole('button', {
    name: 'Start round',
  });
  // Public gallery copies use the previous promoted Word Rush snapshot.
  expect(!!inGameStart).toBe(developmentDemoAlias.length > 0);
  expect(
    start().closest(inGameStart ? '.word-rush-board' : '.standalone-demo-header')
  ).not.toBeNull();
  expect(header().queryByRole('button', { name: 'Start round' })).toBe(
    inGameStart ? null : start()
  );
  expect(within(screen.getByLabelText('Collected answers')).queryByRole('img')).toBeNull();
  expect(Boolean(screen.queryByRole('button', { name: 'Microphone off' }))).toBe(
    Boolean(inGameStart)
  );
  expect(
    Boolean(
      screen.queryByRole('button', { name: 'Microphone off' })?.querySelector('[data-size="small"]')
    )
  ).toBe(Boolean(inGameStart));
  expect(start().hasAttribute('disabled')).toBe(true);
  await act(async () => startup.resolve());
  fireEvent.click(start());
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel setup' }));
  await screen.findByRole('button', { name: 'Start round' });
  await act(async () => permission.resolve());
  expect(disable).toHaveBeenCalledOnce();
  expect(screen.queryByRole('timer')?.textContent ?? null).toBe(inGameStart ? null : '1:00');
  let modelPicker: HTMLElement | null = null;
  if (inGameStart) {
    fireEvent.click(screen.getByRole('button', { name: 'Word rush settings' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Word rush settings' }));
    modelPicker = dialog.queryByLabelText('Transcription model');
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
  }
  expect(modelPicker !== null).toBe(Boolean(inGameStart));
  act(() => session.emitter.emit('segment', { text: 'seal', startMs: 0, endMs: 350 }));
  fireEvent.click(start());
  const end = await screen.findByRole('button', { name: inGameStart ? 'Stop round' : 'End round' });
  expect(
    end.closest(inGameStart ? '.word-rush-live-strip' : '.standalone-demo-header')
  ).not.toBeNull();
  expect(Boolean(end.querySelector('[data-size="small"]'))).toBe(Boolean(inGameStart));
  expect(screen.queryByText('Seal', { selector: '.word-rush-note p' })).toBeNull();
  fireEvent.click(end);
  await screen.findByRole('button', { name: 'Next round' });
  expect(disable).toHaveBeenCalledTimes(2);
});
