// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { GalleryPublicSettings } from './GalleryPublicSettings';
import { GallerySpeechProvider } from './GallerySpeechProvider';
import { GalleryModelContext } from './galleryModel';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

test('an unknown saved model falls back to Small and the new default survives a reload', async () => {
  localStorage.setItem('katakit.gallery.transcriptionModel', 'retired');
  const settings = (
    <GallerySpeechProvider>
      <GalleryPublicSettings />
    </GallerySpeechProvider>
  );
  const picker = () =>
    screen.getByRole<HTMLSelectElement>('combobox', { name: 'Default transcription model' });
  const view = render(settings);
  expect(screen.getAllByRole('heading').map(heading => heading.textContent)).toEqual([
    'Settings',
    'Katabase',
    'Usage',
    'Default transcription model',
  ]);
  expect(picker().value).toBe('moonshine-small');
  await act(async () => fireEvent.change(picker(), { target: { value: 'vosk' } }));
  view.unmount();
  render(settings);
  expect(picker().value).toBe('vosk');
});

test('the waitlist uses the host destination without offering signup or sign-in', () => {
  render(
    <GalleryModelContext value={{ account: { waitlistUrl: 'https://example.com/waitlist' } }}>
      <GalleryPublicSettings
        privacyUrl="https://katabase.com/privacy"
        termsUrl="https://example.com/terms"
      />
    </GalleryModelContext>
  );
  expect(screen.getByRole('heading', { name: 'Katabase' })).toBeDefined();
  expect(screen.getByText('See how people use your application.')).toBeDefined();
  expect(screen.queryByText(/access to developer tools/i)).toBeNull();
  expect(screen.getByRole('link', { name: 'Join the waitlist' }).getAttribute('href')).toBe(
    'https://example.com/waitlist'
  );
  expect(screen.queryByRole('button', { name: 'Create an account' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
  expect(screen.queryByText(/Already have an account/)).toBeNull();
  expect(screen.queryByLabelText('API key')).toBeNull();
  expect(screen.queryByRole('navigation', { name: 'Operation views' })).toBeNull();
  const usage = within(screen.getByRole('region', { name: 'Usage' }));
  const privacy = usage.getByRole('link', { name: 'Privacy Policy' });
  expect(privacy.getAttribute('href')).toBe('https://katabase.com/privacy');
  expect(privacy.getAttribute('rel')).toBe('noopener noreferrer');
  const terms = usage.getByRole('link', { name: 'Terms of Service' });
  expect(terms.getAttribute('href')).toBe('https://example.com/terms');
  expect(terms.getAttribute('target')).toBe('_blank');
  expect(terms.getAttribute('rel')).toBe('noopener noreferrer');
});

test('a host without a waitlist destination does not offer fake registration or sign-in', () => {
  render(<GalleryPublicSettings />);
  expect(screen.queryByRole('link', { name: 'Join the waitlist' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Create an account' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
  expect(screen.queryByText(/Signed in as/)).toBeNull();
  expect(screen.queryByRole('link', { name: 'Privacy Policy' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Terms of Service' })).toBeNull();
});

test('signed-in users see account management instead of signup', () => {
  const onOpenAccount = vi.fn();
  const view = render(
    <GalleryModelContext value={{ account: { user: { name: 'Ada Lovelace' }, onOpenAccount } }}>
      <GalleryPublicSettings />
    </GalleryModelContext>
  );
  expect(screen.getByText('Ada Lovelace')).toBeDefined();
  expect(screen.queryByRole('button', { name: 'Create an account' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Manage account' }));
  expect(onOpenAccount).toHaveBeenCalledOnce();
  view.rerender(
    <GalleryModelContext value={{ account: { user: { name: 'Ada Lovelace' } } }}>
      <GalleryPublicSettings />
    </GalleryModelContext>
  );
  fireEvent.click(screen.getByRole('button', { name: 'Manage account' }));
  expect(screen.getByText('Account settings aren’t available here yet.')).toBeDefined();
});

test('allowance summary follows host updates and explains missing data', () => {
  const view = render(
    <GalleryModelContext value={{ allowance: { remaining: 4, total: 5 } }}>
      <GalleryPublicSettings />
    </GalleryModelContext>
  );
  expect(screen.getByText('20% used')).toBeDefined();
  expect(screen.queryByText(/free usage limit/)).toBeNull();
  expect(screen.queryByRole('button', { name: /See Settings/ })).toBeNull();
  view.rerender(
    <GalleryModelContext value={{ allowance: { remaining: 0.98, total: 5 } }}>
      <GalleryPublicSettings />
    </GalleryModelContext>
  );
  expect(
    (screen.getByRole('progressbar', { name: 'Demo usage' }) as HTMLProgressElement).value
  ).toBe(80);
  expect(screen.getByText('0.98 of 5 credits remaining')).toBeDefined();
  expect(screen.getByText('You’re close to your free usage limit.')).toBeDefined();
  view.rerender(
    <GalleryModelContext value={{ allowance: { remaining: 0, total: 5 } }}>
      <GalleryPublicSettings />
    </GalleryModelContext>
  );
  expect(screen.getByText('100% used')).toBeDefined();
  expect(screen.getByText('You’ve reached your free usage limit.')).toBeDefined();
  view.rerender(
    <GalleryModelContext value={{ usageUnavailableReason: 'This host has no allowance service.' }}>
      <GalleryPublicSettings />
    </GalleryModelContext>
  );
  expect(screen.queryByRole('progressbar')).toBeNull();
  expect(screen.getByText('This host has no allowance service.')).toBeDefined();
  expect(screen.queryByText(/free usage limit/)).toBeNull();
  view.rerender(
    <GalleryModelContext value={{ tokenUsage: { total: 500, incomplete: false } }}>
      <GalleryPublicSettings />
    </GalleryModelContext>
  );
  expect(screen.getByText('500 tokens this session')).toBeDefined();
  expect(screen.queryByRole('progressbar')).toBeNull();
});
