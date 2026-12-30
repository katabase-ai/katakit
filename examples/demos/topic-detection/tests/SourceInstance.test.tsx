// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { SourceInstance, type AudioCaptureInstance } from '../src/ui/SourceInstance';

afterEach(cleanup);

const instance = (actions: AudioCaptureInstance['actions']): AudioCaptureInstance => ({
  id: 'shared-tab',
  source: 'tab',
  label: 'Shared tab',
  status: 'Ignored — tab still shared',
  active: true,
  ignored: true,
  actions,
});

test('a source card keeps its accessible status and closes after an action', () => {
  const onResume = vi.fn();
  const view = render(
    <ul>
      <SourceInstance instance={instance([{ label: 'Resume', onClick: onResume }])} />
    </ul>
  );
  const trigger = screen.getByRole('button', { name: /Shared tab, Ignored.*controls/ });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(trigger);
  const card = screen.getByRole('group', { name: 'Shared tab controls' });
  expect(within(card).getByText('Ignored — tab still shared')).toBeTruthy();
  expect(within(card).getByRole('img', { name: 'Not Transcribing' })).toBeTruthy();
  fireEvent.click(within(card).getByRole('button', { name: 'Resume' }));
  expect(onResume).toHaveBeenCalledOnce();
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(trigger);
  view.unmount();
});

test('Escape and outside focus dismiss a card without acting; disabled actions stay inert', () => {
  const remove = vi.fn();
  render(
    <>
      <ul>
        <SourceInstance
          instance={instance([{ label: 'Remove', onClick: remove, disabled: true }])}
        />
      </ul>
      <button type="button">Outside</button>
    </>
  );
  const trigger = screen.getByRole('button', { name: /Shared tab.*controls/ });
  fireEvent.click(trigger);
  const card = screen.getByRole('group', { name: 'Shared tab controls' });
  const action = within(card).getByRole('button', { name: 'Remove' });
  expect((action as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(action);
  expect(remove).not.toHaveBeenCalled();
  fireEvent.keyDown(card, { key: 'Escape' });
  expect(screen.queryByRole('group', { name: 'Shared tab controls' })).toBeNull();
  expect(document.activeElement).toBe(trigger);
  fireEvent.click(trigger);
  fireEvent.focusIn(screen.getByRole('button', { name: 'Outside' }));
  expect(screen.queryByRole('group', { name: 'Shared tab controls' })).toBeNull();
});

test('an instance error remains announced while its card is closed', () => {
  render(
    <ul>
      <SourceInstance instance={{ ...instance([]), error: 'Tab audio unavailable' }} />
    </ul>
  );
  expect(screen.getByRole('alert').textContent).toContain('Tab audio unavailable');
  expect(screen.getByRole('button', { name: /Shared tab.*error.*controls/ })).toBeTruthy();
});
