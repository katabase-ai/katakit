// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { GalleryCaptureControls } from './GalleryCaptureControls';
import { GalleryTermsContext } from './GalleryTermsContext';
import { GalleryConsentProvider, type GalleryTermsAcceptance } from './GalleryConsentProvider';
import { GalleryEventsContext } from './galleryEvents';
import { GalleryDemo } from './GalleryDemo';
import { GallerySpeechProvider } from './GallerySpeechProvider';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

const createSink = () => ({ ingestSegment: vi.fn(), updateProvisional: vi.fn(), close: vi.fn() });

test.each([false, true])(
  'single source: automatic start %s only accepts at activation',
  async automatic => {
    const events: string[] = [];
    const close = vi.fn(async () => {});
    vi.stubGlobal(
      'AudioContext',
      class {
        resume = async () => {};
        close = close;
      }
    );
    vi.stubGlobal('navigator', {
      mediaDevices: {
        getDisplayMedia: () => {
          events.push('chooser');
          return new Promise<MediaStream>(() => {});
        },
      },
    });
    render(
      <GalleryConsentProvider
        onAccept={acceptance => {
          events.push(acceptance.buttonLabel);
        }}
      >
        <GalleryTermsContext value="/terms">
          <GallerySpeechProvider>
            <GalleryDemo
              create={createSink}
              render={() => (
                <GalleryCaptureControls mode="single-source" startOnSelect={automatic} />
              )}
            />
          </GallerySpeechProvider>
        </GalleryTermsContext>
      </GalleryConsentProvider>
    );
    fireEvent.click(await screen.findByText('Microphone', { selector: 'summary' }));
    const option = screen.getByRole('button', { name: 'Tab audio' });
    fireEvent.focus(option);
    fireEvent.pointerEnter(option);
    expect(events).toEqual([]);
    const descriptions = option
      .getAttribute('aria-describedby')!
      .split(' ')
      .map(id => document.getElementById(id)?.textContent);
    expect(descriptions[0]).toBe(
      "Transcribe speech from another browser tab. You'll need to choose the tab and confirm “Share with audio”."
    );
    expect(descriptions[1]).toBe(
      automatic ? 'By continuing, you agree to our Terms of Service.' : undefined
    );
    expect(screen.getByText(/Share with audio/, { selector: 'p' })).toBeDefined();
    fireEvent.click(option);
    expect(events).toEqual(automatic ? ['Tab audio', 'chooser'] : []);
    if (!automatic) {
      fireEvent.click(screen.getByRole('button', { name: 'Start listening' }));
    }
    expect(events).toEqual([automatic ? 'Tab audio' : 'Start', 'chooser']);
    expect(screen.queryByRole('link', { name: 'Terms of Service' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await screen.findByRole('button', { name: 'Start listening' });
    expect(close).toHaveBeenCalledOnce();
  }
);

test.each([false, true])(
  'multi-source: automatic add %s and per-source actions share consent',
  automatic => {
    const events: string[] = [];
    render(
      <GalleryConsentProvider
        onAccept={({ buttonLabel }) => {
          events.push(buttonLabel);
        }}
      >
        <GalleryTermsContext value="/terms">
          <GalleryCaptureControls
            mode="multiple-sources"
            startOnAdd={automatic}
            onAdd={(source, start) => events.push(`${source}:${start}`)}
            instances={[
              {
                id: '1',
                label: 'Clip',
                actions: [
                  { kind: 'start', label: 'Play', onClick: () => events.push('play') },
                  { kind: 'pause', label: 'Pause', onClick: vi.fn() },
                  { kind: 'remove', label: 'Remove', onClick: vi.fn() },
                  { kind: 'cancel', label: 'Cancel', onClick: vi.fn() },
                ],
              },
            ]}
          />
        </GalleryTermsContext>
      </GalleryConsentProvider>
    );
    for (const name of ['Pause', 'Remove', 'Cancel'])
      fireEvent.click(screen.getByRole('button', { name }));
    fireEvent.click(screen.getByText('Add audio source'));
    expect(screen.getByText(/Transcribe your voice/, { selector: 'p' })).toBeDefined();
    const tab = screen.getByRole('button', { name: 'Tab audio' });
    fireEvent.pointerEnter(tab);
    expect(screen.getByText(/Share with audio/, { selector: 'p' })).toBeDefined();
    fireEvent.keyDown(tab, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Uploaded clip' }));
    expect(screen.getByText(/The file stays on your device/, { selector: 'p' })).toBeDefined();
    expect(events).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Uploaded clip' }));
    expect(events).toEqual(automatic ? ['Uploaded clip', 'clip:true'] : ['clip:false']);
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(events).toEqual(
      automatic ? ['Uploaded clip', 'clip:true', 'play'] : ['clip:false', 'Play', 'play']
    );
  }
);

const Harness = ({
  disabled = false,
  onClick = vi.fn(),
  onAccept,
  acceptanceKey,
}: {
  disabled?: boolean;
  onClick?: () => void;
  onAccept?: (acceptance: GalleryTermsAcceptance) => void | Promise<void>;
  acceptanceKey?: string;
}) => (
  <GalleryConsentProvider onAccept={onAccept} acceptanceKey={acceptanceKey}>
    <GalleryTermsContext value="https://example.com/terms">
      <GalleryCaptureControls action={{ label: 'Play', disabled, onClick }} />
      <GalleryCaptureControls action={{ label: 'Start', onClick }} />
    </GalleryTermsContext>
  </GalleryConsentProvider>
);

test('a primary action describes consent and links to the host Terms in a separate tab', () => {
  const onClick = vi.fn();
  render(<Harness onClick={onClick} />);
  const play = screen.getByRole('button', { name: 'Play' });
  const notice = document.getElementById(play.getAttribute('aria-describedby')!)!;
  expect(notice.textContent).toBe('By continuing, you agree to our Terms of Service.');
  const link = notice.querySelector('a')!;
  expect(link.getAttribute('href')).toBe('https://example.com/terms');
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  fireEvent.click(link);
  expect(onClick).not.toHaveBeenCalled();
  expect(screen.getAllByRole('link', { name: 'Terms of Service' })).toHaveLength(2);
  fireEvent.click(play);
  expect(onClick).toHaveBeenCalledOnce();
  expect(screen.queryByRole('link', { name: 'Terms of Service' })).toBeNull();
  expect(play.getAttribute('aria-describedby')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  expect(onClick).toHaveBeenCalledTimes(2);
});

test('acceptance survives a route remount and reload, but a fresh tab session shows the notice', () => {
  const first = render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  first.unmount();
  const reloaded = render(<Harness />);
  expect(screen.queryByRole('link', { name: 'Terms of Service' })).toBeNull();
  reloaded.unmount();
  // A separate browser tab session starts without the previous tab's storage.
  window.sessionStorage.clear();
  render(<Harness />);
  expect(screen.getAllByRole('link', { name: 'Terms of Service' })).toHaveLength(2);
});

test('a disabled primary action does not accept the notice', () => {
  const onClick = vi.fn();
  const view = render(<Harness disabled onClick={onClick} />);
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  expect(onClick).not.toHaveBeenCalled();
  expect(screen.getAllByRole('link', { name: 'Terms of Service' })).toHaveLength(2);
  view.unmount();
  render(<Harness />);
  expect(screen.getAllByRole('link', { name: 'Terms of Service' })).toHaveLength(2);
});

test('blocked storage still remembers acceptance across controls until the provider unmounts', () => {
  vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
    throw new Error('Storage is blocked');
  });
  const onClick = vi.fn();
  const view = render(<Harness onClick={onClick} />);
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  expect(onClick).toHaveBeenCalledOnce();
  expect(screen.queryByRole('link', { name: 'Terms of Service' })).toBeNull();
  view.rerender(<Harness onClick={onClick} />);
  expect(screen.queryByRole('link', { name: 'Terms of Service' })).toBeNull();
  view.unmount();
  render(<Harness />);
  expect(screen.getAllByRole('link', { name: 'Terms of Service' })).toHaveLength(2);
});

test('a storage write failure does not interrupt the action or restore the notice', () => {
  const storage = window.sessionStorage;
  vi.spyOn(storage, 'setItem').mockImplementation(() => {
    throw new Error('Storage is full');
  });
  const onClick = vi.fn();
  render(<Harness onClick={onClick} />);
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  expect(onClick).toHaveBeenCalledOnce();
  expect(screen.queryByRole('link', { name: 'Terms of Service' })).toBeNull();
});

test('secondary actions and hosts without Terms do not present a consent notice', () => {
  const view = render(
    <GalleryConsentProvider>
      <GalleryTermsContext value="/terms">
        <GalleryCaptureControls
          action={{ label: 'Cancel setup', secondary: true, onClick: vi.fn() }}
        />
      </GalleryTermsContext>
    </GalleryConsentProvider>
  );
  expect(screen.queryByRole('link', { name: 'Terms of Service' })).toBeNull();
  expect(
    screen.getByRole('button', { name: 'Cancel setup' }).getAttribute('aria-describedby')
  ).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel setup' }));
  view.rerender(<Harness />);
  expect(screen.getAllByRole('link', { name: 'Terms of Service' })).toHaveLength(2);
  view.rerender(<GalleryCaptureControls action={{ label: 'Play', onClick: vi.fn() }} />);
  expect(screen.queryByRole('link', { name: 'Terms of Service' })).toBeNull();
});

test('reports the noticed first click exactly once and never invents a click on restoration', () => {
  const onAccept = vi.fn();
  const report = vi.fn();
  const view = render(
    <GalleryEventsContext value={{ report, setActiveDemo: vi.fn() }}>
      <Harness onAccept={onAccept} acceptanceKey="terms-v1" />
    </GalleryEventsContext>
  );
  fireEvent.click(screen.getAllByRole('link', { name: 'Terms of Service' })[0]!);
  expect(onAccept).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  expect(report.mock.calls).toEqual([
    [{ type: 'captureStartClicked' }],
    [{ type: 'captureStartClicked' }],
  ]);
  expect(onAccept).toHaveBeenCalledExactlyOnceWith({
    buttonLabel: 'Play',
    termsUrl: 'https://example.com/terms',
    noticeText: 'By continuing, you agree to our Terms of Service.',
  });
  view.unmount();
  render(<Harness onAccept={onAccept} acceptanceKey="terms-v1" />);
  expect(screen.queryByRole('link', { name: 'Terms of Service' })).toBeNull();
  expect(onAccept).toHaveBeenCalledOnce();
});

test('legacy flags and another policy revision cannot hide a new notice', () => {
  window.sessionStorage.setItem('katakit-demo-terms-accepted', 'true');
  window.sessionStorage.setItem('katakit-demo-terms-accepted:terms-v1', 'true');
  const onAccept = vi.fn();
  render(<Harness onAccept={onAccept} acceptanceKey="terms-v2" />);
  expect(screen.getAllByRole('link', { name: 'Terms of Service' })).toHaveLength(2);
  expect(onAccept).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  expect(onAccept).toHaveBeenCalledOnce();
});

test.each(['pending', 'throws', 'rejects'])(
  'a host callback that %s cannot block the action',
  async failure => {
    const onClick = vi.fn();
    const onAccept = vi.fn(() => {
      if (failure === 'throws') throw new Error('Recording unavailable');
      if (failure === 'rejects') return Promise.reject(new Error('Recording unavailable'));
      return new Promise<void>(() => {});
    });
    render(<Harness onClick={onClick} onAccept={onAccept} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(onAccept).toHaveBeenCalledOnce();
    expect(screen.queryByRole('link', { name: 'Terms of Service' })).toBeNull();
    await Promise.resolve();
  }
);
