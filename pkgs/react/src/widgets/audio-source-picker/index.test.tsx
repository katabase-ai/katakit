// @vitest-environment happy-dom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { AudioSourcePicker } from './index';

afterEach(cleanup);

const options = [
  { value: 'microphone', label: 'Microphone', description: 'Speak into your microphone.' },
  { value: 'clip', label: 'Upload clip', description: 'Play a local recording.' },
  { value: 'tab', label: 'Tab audio', description: 'Share a playing browser tab.' },
] as const;

const fixture = () => {
  const onChange = vi.fn();
  const props = { label: 'Audio source', value: 'microphone', options, onChange };
  const view = render(<AudioSourcePicker {...props} />);
  const host = view.container.querySelector('[data-katakit-audio-source-picker]') as HTMLDivElement;
  const shadow = host.shadowRoot!;
  const trigger = shadow.querySelector('[role="combobox"]') as HTMLButtonElement;
  const option = (name: string) =>
    [...shadow.querySelectorAll<HTMLButtonElement>('[role="option"]')].find(
      button => button.getAttribute('aria-label') === name
    )!;
  return { onChange, props, view, host, shadow, trigger, option };
};

test('previews a source without selecting, then changes only on deliberate choice', () => {
  const { onChange, props, view, shadow, trigger, option } = fixture();
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(trigger);
  fireEvent.pointerEnter(option('Upload clip'));
  expect(shadow.querySelector('.description p')?.textContent).toBe('Play a local recording.');
  expect(option('Microphone').getAttribute('aria-selected')).toBe('true');
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.click(option('Upload clip'));
  expect(onChange).toHaveBeenCalledExactlyOnceWith('clip');
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  view.rerender(<AudioSourcePicker {...props} value="clip" />);
  expect(trigger.textContent).toContain('Upload clip');
  expect(shadow.querySelector('style')?.textContent).toContain(':host');
});

test('keyboard preview, Escape, and outside focus do not switch the source', () => {
  const { onChange, trigger, shadow, option, props, view } = fixture();
  trigger.focus();
  fireEvent.keyDown(trigger, { key: 'ArrowDown' });
  fireEvent.keyDown(trigger, { key: 'ArrowDown' });
  expect(shadow.querySelector('.description p')?.textContent).toBe('Play a local recording.');
  expect(trigger.getAttribute('aria-activedescendant')).toBe(option('Upload clip').id);
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.keyDown(trigger, { key: 'Escape' });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(trigger);
  fireEvent.keyDown(trigger, { key: 'End' });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  expect(onChange).toHaveBeenCalledExactlyOnceWith('tab');
  fireEvent.click(trigger);
  fireEvent.focusIn(document.body);
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  view.rerender(<AudioSourcePicker {...props} disabled />);
  expect(trigger.disabled).toBe(true);
});

test('outside pointer dismisses the shadow-root panel; internal focus does not', () => {
  const { trigger, option, onChange } = fixture();
  fireEvent.click(trigger);
  fireEvent.focusIn(option('Tab audio'));
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  fireEvent.pointerDown(document.body);
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(onChange).not.toHaveBeenCalled();
});

test('rejects an empty option list or an unrecognized controlled value', () => {
  expect(() =>
    render(<AudioSourcePicker label="Audio source" options={[]} value="tab" onChange={() => {}} />)
  ).toThrow('at least one option');
  expect(() =>
    render(
      <AudioSourcePicker
        label="Audio source"
        options={options}
        value="unknown"
        onChange={() => {}}
      />
    )
  ).toThrow('must match an option');
});
