// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { SelectField } from '../src/ui/SelectField';

afterEach(cleanup);
const options = [
  { value: 'microphone', label: 'Microphone', description: 'Speak into your microphone.' },
  { value: 'clip', label: 'Upload clip', description: 'Play a local recording.' },
  { value: 'tab', label: 'Tab audio', description: 'Share a playing browser tab.' },
];
const fixture = () => {
  const change = vi.fn();
  const props = { label: 'Audio source', value: 'microphone', options, onChange: change };
  const view = render(<SelectField {...props} />);
  const trigger = screen.getByRole('combobox', { name: 'Audio source' });
  return { change, trigger, view, props };
};

test('hover previews without selecting; clicking switches the single source and closes the card', () => {
  const { trigger, change, view, props } = fixture();
  fireEvent.click(trigger);
  const clip = screen.getByRole('option', { name: /Upload clip/ });
  fireEvent.pointerEnter(clip);
  expect(screen.getByText('Play a local recording.', { selector: 'p' })).toBeTruthy();
  expect(change).not.toHaveBeenCalled();
  expect(screen.getByRole('option', { name: /Microphone/ }).getAttribute('aria-selected')).toBe(
    'true'
  );
  fireEvent.click(clip);
  expect(change).toHaveBeenCalledExactlyOnceWith('clip');
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  view.rerender(<SelectField {...props} value="clip" />);
  expect(trigger.textContent).toContain('Upload clip');
});

test('keyboard previews, commits on Enter, and Escape/outside focus dismiss without changing the source', () => {
  const { trigger, change, view, props } = fixture();
  trigger.focus();
  fireEvent.keyDown(trigger, { key: 'ArrowDown' });
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  fireEvent.keyDown(trigger, { key: 'ArrowDown' });
  expect(screen.getByText('Play a local recording.', { selector: 'p' })).toBeTruthy();
  expect(change).not.toHaveBeenCalled();
  fireEvent.keyDown(trigger, { key: 'Escape' });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(trigger);
  fireEvent.keyDown(trigger, { key: 'End' });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  expect(change).toHaveBeenCalledExactlyOnceWith('tab');
  fireEvent.click(trigger);
  fireEvent.pointerDown(document.body);
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  view.rerender(<SelectField {...props} disabled />);
  expect(trigger.hasAttribute('disabled')).toBe(true);
});

test('only a selected card can invoke its host-wired action', () => {
  const { trigger, change, view, props } = fixture();
  const action = vi.fn();
  const renderAction = (source: string, selected: boolean) =>
    source === 'microphone' ? null : (
      <button type="button" disabled={!selected} onClick={action}>
        {source === 'clip' ? 'Upload file' : 'Choose tab'}
      </button>
    );
  view.rerender(<SelectField {...props} renderAction={renderAction} />);
  fireEvent.click(trigger);
  fireEvent.pointerEnter(screen.getByRole('option', { name: 'Upload clip' }));
  expect(screen.getByRole('button', { name: 'Upload file' }).hasAttribute('disabled')).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Upload file' }));
  expect(action).not.toHaveBeenCalled();
  expect(change).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('option', { name: 'Upload clip' }));
  view.rerender(<SelectField {...props} value="clip" renderAction={renderAction} />);
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('button', { name: 'Upload file' }));
  expect(action).toHaveBeenCalledOnce();
});
