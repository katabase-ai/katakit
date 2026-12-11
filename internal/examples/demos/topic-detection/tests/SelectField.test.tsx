// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { SelectField } from '../src/ui/SelectField';

afterEach(cleanup);
const options = [
  { value: 'microphone', label: 'Microphone', description: 'Speak into your microphone.' },
  { value: 'tab', label: 'Tab audio', description: 'Share a playing browser tab.' },
  { value: 'clip', label: 'Uploaded clip', description: 'Play a local recording.' },
];
const fixture = (startOnSelect = true) => {
  const change = vi.fn();
  const props = {
    label: 'Choose audio source',
    value: null as string | null,
    options,
    onChange: change,
    startOnSelect,
  };
  const view = render(<SelectField {...props} />);
  const trigger = screen.getByRole('combobox', { name: 'Choose audio source' });
  return { change, trigger, view, props };
};

test('initial prompt, passive preview and direct click activation', () => {
  const { trigger, change, view, props } = fixture();
  expect(trigger.textContent).toContain('Choose audio source');
  fireEvent.click(trigger);
  expect(screen.getAllByRole('option').map(option => option.getAttribute('aria-label'))).toEqual([
    'Microphone',
    'Tab audio',
    'Uploaded clip',
  ]);
  const clip = screen.getByRole('option', { name: 'Uploaded clip' });
  fireEvent.pointerEnter(clip);
  expect(screen.getByText('Play a local recording.', { selector: 'p' })).toBeTruthy();
  expect(change).not.toHaveBeenCalled();
  expect(screen.getByRole('option', { name: 'Microphone' }).getAttribute('aria-selected')).toBe(
    'false'
  );
  expect(screen.queryByRole('button', { name: 'Upload file' })).toBeNull();
  fireEvent.click(clip);
  expect(change).toHaveBeenCalledExactlyOnceWith('clip', { start: true });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(trigger.textContent).toContain('Choose audio source'); // Host has not committed a value yet.
  view.rerender(<SelectField {...props} value="clip" />);
  expect(trigger.textContent).toContain('Uploaded clip');
});

test('keyboard navigation is passive until Enter; Escape and outside clicks dismiss', () => {
  const { trigger, change, view, props } = fixture();
  trigger.focus();
  fireEvent.keyDown(trigger, { key: 'ArrowDown' });
  fireEvent.keyDown(trigger, { key: 'End' });
  expect(change).not.toHaveBeenCalled();
  fireEvent.keyDown(trigger, { key: 'Escape' });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(trigger);
  fireEvent.pointerDown(document.body);
  expect(change).not.toHaveBeenCalled();
  fireEvent.click(trigger);
  fireEvent.keyDown(trigger, { key: 'End' });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  expect(change).toHaveBeenCalledExactlyOnceWith('clip', { start: true });
  view.rerender(<SelectField {...props} disabled />);
  expect(trigger.hasAttribute('disabled')).toBe(true);
});

test('manual mode requests selection without capture and ignores repeated selection', () => {
  const { trigger, change, view, props } = fixture(false);
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('option', { name: 'Microphone' }));
  expect(change).toHaveBeenCalledExactlyOnceWith('microphone', { start: false });
  view.rerender(<SelectField {...props} value="microphone" />);
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('option', { name: 'Microphone' }));
  expect(change).toHaveBeenCalledOnce();
});
