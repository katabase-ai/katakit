// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { Gallery } from './Gallery';
import { galleryDemoDetails } from './galleryDemoDetails';

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

const renderGallery = (demos = [...galleryDemoDetails]) =>
  render(
    <Gallery
      demos={demos}
      activeSection="Meetings"
      renderLink={({ demo, children, current }) => (
        <a href={demo ? `/demos/${demo.id}` : '/'} aria-current={current ? 'page' : undefined}>
          {children}
        </a>
      )}
      renderSectionLink={({ section, children, current }) => (
        <a href={`/sections/${section.toLowerCase()}`} aria-current={current ? 'page' : undefined}>
          {children}
        </a>
      )}
    />
  );

test('section pages list only selected demos and mark their own navigation link current', () => {
  const { container } = renderGallery(
    galleryDemoDetails.filter(demo => demo.id !== 'list-extraction')
  );
  const navigation = screen.getByRole('navigation', { name: 'React demos' });
  expect(
    within(navigation).getByRole('link', { name: 'Meetings' }).getAttribute('aria-current')
  ).toBe('page');
  expect(
    within(navigation).getByRole('link', { name: 'Welcome' }).hasAttribute('aria-current')
  ).toBe(false);
  expect(screen.getByRole('heading', { name: 'Meetings' })).toBeDefined();
  const content = container.querySelector('.gallery-content') as HTMLElement;
  expect(
    within(content)
      .getAllByRole('link')
      .map(link => link.textContent)
  ).toEqual(['Structured notes']);
});

test('disclosures hide only their own children and leave section links and page content accessible', () => {
  renderGallery();
  const navigation = screen.getByRole('navigation', { name: 'React demos' });
  const toggle = within(navigation).getByRole('button', { name: 'Hide Meetings demos' });
  const children = document.getElementById(toggle.getAttribute('aria-controls')!);
  fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(children?.hidden).toBe(true);
  expect(within(navigation).queryByRole('link', { name: 'Structured notes' })).toBeNull();
  expect(within(navigation).getByRole('link', { name: 'Meetings' })).toBeDefined();
  expect(within(navigation).getByRole('link', { name: 'Bingo' })).toBeDefined();
  expect(screen.getByRole('link', { name: 'Structured notes' })).toBeDefined();
  fireEvent.click(within(navigation).getByRole('button', { name: 'Show Meetings demos' }));
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(children?.hidden).toBe(false);
  expect(within(navigation).getByRole('link', { name: 'Structured notes' })).toBeDefined();
});

test('unpublished sections have neither navigation links nor toggles', () => {
  renderGallery(galleryDemoDetails.filter(demo => demo.section === 'Meetings'));
  const navigation = screen.getByRole('navigation', { name: 'React demos' });
  expect(within(navigation).queryByRole('link', { name: 'Games' })).toBeNull();
  expect(within(navigation).queryByRole('button', { name: 'Hide Games demos' })).toBeNull();
});

test('the entire demo navigation collapses without hiding content or the full-width footer', () => {
  const { container } = renderGallery();
  const toggle = screen.getByRole('button', { name: 'Collapse demo navigation' });
  const nav = screen.getByRole('navigation', { name: 'React demos' });
  expect(toggle.getAttribute('aria-controls')).toBe(nav.id);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  toggle.focus();
  fireEvent.click(toggle);
  expect(document.activeElement).toBe(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(nav.hidden).toBe(true);
  expect(screen.queryByRole('navigation', { name: 'React demos' })).toBeNull();
  expect(container.querySelector('.katakit-gallery')?.getAttribute('data-sidebar-collapsed')).toBe(
    'true'
  );
  expect(screen.getByRole('heading', { name: 'Meetings' })).toBeDefined();
  expect(container.querySelector('.gallery-speech-controls')?.parentElement).toBe(
    container.querySelector('.katakit-gallery')
  );
  fireEvent.click(screen.getByRole('button', { name: 'Expand demo navigation' }));
  expect(nav.hidden).toBe(false);
  expect(within(nav).getByRole('link', { name: 'Welcome' })).toBeDefined();
  fireEvent.click(toggle);
  cleanup();
  renderGallery();
  expect(screen.getByRole('button', { name: 'Expand demo navigation' })).toBeDefined();
  expect(screen.queryByRole('navigation', { name: 'React demos' })).toBeNull();
});
