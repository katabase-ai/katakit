// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { GallerySpeechControls } from './GallerySpeechControls';
import { GalleryModelContext, type GalleryModelConnect } from './galleryModel';
import { galleryUsagePercent } from './GalleryUsageMeter';
import { GalleryUsageProvider, useGalleryUsage } from './GalleryUsageProvider';

afterEach(cleanup);

test.each([
  [100, 0, 'normal'],
  [80, 20, 'normal'],
  [21, 79, 'normal'],
  [20, 80, 'warning'],
  [0.001, 99, 'warning'],
  [0, 100, 'exhausted'],
] as const)(
  'host allowance %s/100 displays %s percent used in the %s phase',
  (remaining, percent, phase) => {
    render(
      <GalleryModelContext value={{ allowance: { remaining, total: 100 } }}>
        <GallerySpeechControls />
      </GalleryModelContext>
    );
    const footer = screen.getByRole('region', { name: 'Operation status' });
    expect(footer.dataset.usagePhase).toBe(phase);
    const progress = screen.getByRole('progressbar', {
      name: 'Demo usage',
    }) as HTMLProgressElement;
    expect(progress.value).toBe(percent);
    expect(screen.getByText(`${percent}%`)).toBeDefined();
    expect(screen.getByText('Usage')).toBeDefined();
    const meter = screen.getByRole('button', {
      name: `${percent}% of available demo usage used. See Settings for details.`,
    });
    fireEvent.focus(meter);
    expect(screen.getByRole('tooltip').textContent).toBe(
      `${percent}% of available demo usage used. See Settings for details.`
    );
    fireEvent.keyDown(meter, {
      key: 'Escape',
    });
    expect(screen.queryByRole('tooltip')).toBeNull();
  }
);

test.each([
  [{ total: 0, incomplete: false }, '0 tokens'],
  [{ total: 1234, incomplete: false }, '1,234 tokens'],
  [{ total: 1234, incomplete: true }, '≥1,234 tokens'],
  [{ total: 0, incomplete: true }, 'Unavailable'],
] as const)('personal-key usage %j shows %s without a budget bar', (tokenUsage, value) => {
  render(
    <GalleryModelContext value={{ tokenUsage }}>
      <GallerySpeechControls />
    </GalleryModelContext>
  );
  expect(screen.getByText('Usage')).toBeDefined();
  expect(screen.getByText(value)).toBeDefined();
  expect(screen.queryByRole('progressbar')).toBeNull();
  fireEvent.focus(screen.getByRole('button', { name: `Usage: ${value} this session` }));
  const tooltip = screen.getByRole('tooltip');
  expect(tooltip.textContent).toContain('resets on reload');
  expect(tooltip.textContent?.includes('Some responses did not report')).toBe(
    tokenUsage.incomplete
  );
});

test.each([
  undefined,
  { remaining: NaN, total: 100 },
  { remaining: 1, total: 0 },
  { remaining: -1, total: 100 },
  { remaining: 101, total: 100 },
  { remaining: 1, total: Infinity },
])('missing or invalid allowance never invents usage: %j', allowance => {
  expect(galleryUsagePercent(allowance)).toBeUndefined();
  render(
    <GalleryModelContext
      value={{ allowance, usageUnavailableReason: 'No host allowance service.' }}
    >
      <GallerySpeechControls />
    </GalleryModelContext>
  );
  expect(screen.queryByRole('progressbar')).toBeNull();
  expect(screen.queryByText('Usage unavailable')).toBeNull();
});

test('both modes expose Settings through the host action', () => {
  const openSettings = vi.fn();
  const view = render(
    <GalleryModelContext value={{ isDeveloperView: false, openSettings }}>
      <GallerySpeechControls />
    </GalleryModelContext>
  );
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  expect(openSettings).toHaveBeenCalledOnce();
  expect(screen.queryByRole('img', { name: /Microphone/ })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Account' })).toBeNull();
  view.rerender(
    <GalleryModelContext value={{ isDeveloperView: true, openSettings }}>
      <GallerySpeechControls />
    </GalleryModelContext>
  );
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  expect(openSettings).toHaveBeenCalledTimes(2);
});

test('guests get a direct host waitlist link and a dismissible tooltip', () => {
  render(
    <GalleryModelContext value={{ account: { waitlistUrl: 'https://example.com/waitlist' } }}>
      <GallerySpeechControls />
    </GalleryModelContext>
  );
  const footer = within(screen.getByRole('region', { name: 'Operation status' }));
  const link = footer.getByRole('link', { name: 'Join the waitlist' });
  expect(link.getAttribute('href')).toBe('https://example.com/waitlist');
  fireEvent.focus(link);
  expect(screen.getByRole('tooltip').textContent).toBe('Join the waitlist');
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('tooltip')).toBeNull();
});

test('only authoritative exhaustion adds a right-aligned alert with a linked waitlist popover', () => {
  const account = { waitlistUrl: 'https://example.com/waitlist' };
  const view = render(
    <GalleryModelContext value={{ account, allowance: { remaining: 0, total: 10 } }}>
      <GallerySpeechControls />
    </GalleryModelContext>
  );
  const footer = within(screen.getByRole('region', { name: 'Operation status' }));
  const waitlist = footer.getByRole('link', { name: 'Join the waitlist' });
  const alert = footer.getByRole('button', { name: 'Demo usage exhausted' });
  expect(waitlist.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(alert.parentElement?.classList.contains('gallery-exhausted-popover')).toBe(true);
  expect(footer.queryByText(/Out of demo usage/)).toBeNull();
  fireEvent.click(alert);
  const panel = screen.getByRole('dialog', { name: 'Demo usage exhausted' });
  expect(panel.textContent).toBe(
    'You are out of demo usage for this session. Join the waitlist for more credits!'
  );
  expect(within(panel).getByRole('link', { name: 'Join the waitlist' }).getAttribute('href')).toBe(
    account.waitlistUrl
  );
  expect(alert.getAttribute('aria-expanded')).toBe('true');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog', { name: 'Demo usage exhausted' })).toBeNull();
  expect(alert.getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(alert);
  expect(waitlist.getAttribute('href')).toBe(account.waitlistUrl);
  fireEvent.click(alert);
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole('dialog', { name: 'Demo usage exhausted' })).toBeNull();
  view.rerender(
    <GalleryModelContext value={{ account, allowance: { remaining: 1, total: 10 } }}>
      <GallerySpeechControls />
    </GalleryModelContext>
  );
  expect(footer.queryByRole('button', { name: 'Demo usage exhausted' })).toBeNull();
  view.rerender(
    <GalleryModelContext value={{ account, allowance: { remaining: 0, total: 0 } }}>
      <GallerySpeechControls />
    </GalleryModelContext>
  );
  expect(footer.queryByRole('button', { name: 'Demo usage exhausted' })).toBeNull();
});

test('signed-in identity shows initials and only the real account action', () => {
  const onOpenAccount = vi.fn();
  render(
    <GalleryModelContext
      value={{
        account: { user: { name: 'Ada Lovelace' }, onOpenAccount },
        allowance: { remaining: 0, total: 100 },
      }}
    >
      <GallerySpeechControls />
    </GalleryModelContext>
  );
  expect(screen.getByRole('region', { name: 'Operation status' }).dataset.guest).toBe('false');
  fireEvent.click(screen.getByRole('button', { name: 'Account: Ada Lovelace' }));
  expect(screen.getByText('AL')).toBeDefined();
  expect(screen.queryByRole('button', { name: 'Create account' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Manage account' }));
  expect(onOpenAccount).toHaveBeenCalledOnce();
});

test('a host without a waitlist destination does not offer fake account access', () => {
  render(
    <GalleryModelContext value={{ allowance: { remaining: 0, total: 10 } }}>
      <GallerySpeechControls />
    </GalleryModelContext>
  );
  expect(screen.queryByRole('button', { name: 'Account' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Join the waitlist' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Demo usage exhausted' }));
  const panel = screen.getByRole('dialog', { name: 'Demo usage exhausted' });
  expect(panel.textContent).toBe('You are out of demo usage for this session. ');
  expect(within(panel).queryByRole('link')).toBeNull();
});

test('shared allowance ignores invalid reports, clears on source abort, and rejects stale updates', () => {
  let usage!: NonNullable<ReturnType<typeof useGalleryUsage>>;
  const Consumer = () => {
    usage = useGalleryUsage()!;
    return null;
  };
  render(
    <GalleryUsageProvider>
      <Consumer />
    </GalleryUsageProvider>
  );
  const source = vi.fn<GalleryModelConnect>();
  const lifetime = new AbortController();
  act(() => usage.reportAllowance(source, lifetime.signal, { remaining: 20, total: 100 }));
  expect(usage.report?.allowance).toEqual({ remaining: 20, total: 100 });
  act(() => usage.reportAllowance(source, lifetime.signal, { remaining: -1, total: 100 }));
  expect(usage.report?.allowance).toBeUndefined();
  act(() => lifetime.abort());
  expect(usage.report).toBeUndefined();
  act(() => usage.reportAllowance(source, lifetime.signal, { remaining: 0, total: 100 }));
  expect(usage.report).toBeUndefined();
});
