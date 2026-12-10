import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { AudioCaptureControls } from './index';

afterEach(cleanup);

test('presents host wording, state and action without starting capture itself', () => {
  const onToggle = vi.fn();
  const view = render(
    <AudioCaptureControls
      active={false}
      buttonText="Start"
      buttonLabel="Start listening"
      status="Microphone off"
      onToggle={onToggle}
    />
  );
  const root = view.container.firstElementChild!.shadowRoot!;
  const button = root.querySelector<HTMLButtonElement>('.capture-action')!;
  expect(root.querySelector('[data-katakit-source-picker]')).toBeNull();
  expect(button.getAttribute('aria-label')).toBe('Start listening');
  expect(root.querySelector('[role=status]')?.textContent).toBe('Microphone off');
  fireEvent.click(button);
  expect(onToggle).toHaveBeenCalledOnce();
  view.rerender(
    <AudioCaptureControls
      active
      level={0.36}
      buttonText="Pause"
      status="Listening locally"
      disabled
      error="Permission denied"
      onToggle={onToggle}
    />
  );
  expect(button.disabled).toBe(true);
  fireEvent.click(button);
  expect(onToggle).toHaveBeenCalledOnce();
  expect(root.querySelector('[role=alert]')?.textContent).toBe('Permission denied');
  expect(
    root.querySelector('[data-katakit-microphone-indicator]')?.getAttribute('data-recording')
  ).toBe('true');
});

const sources = [
  { value: 'microphone', label: 'Microphone', description: 'Speak into your microphone.' },
  { value: 'clip', label: 'Upload clip', description: 'Play a local recording.' },
  { value: 'tab', label: 'Tab audio', description: 'Share a playing browser tab.' },
] as const;

const picker = (root: ShadowRoot) => {
  const shadow = root.querySelector('[data-katakit-source-picker]')!.shadowRoot!;
  const trigger = shadow.querySelector<HTMLButtonElement>('[role="combobox"]')!;
  const option = (label: string) =>
    [...shadow.querySelectorAll<HTMLButtonElement>('[role="option"]')].find(
      button => button.getAttribute('aria-label') === label
    )!;
  return { shadow, trigger, option };
};

test('single-source mode previews and selects without starting capture', () => {
  const onSourceChange = vi.fn();
  const onToggle = vi.fn();
  const props = {
    mode: 'single-source' as const,
    active: false,
    buttonText: 'Start',
    status: 'Ready',
    sources,
    sourceLabel: 'Audio source',
    value: 'microphone' as (typeof sources)[number]['value'],
    onSourceChange,
    onToggle,
  };
  const view = render(<AudioCaptureControls {...props} />);
  const root = view.container.firstElementChild!.shadowRoot!;
  const { shadow, trigger, option } = picker(root);
  expect(root.querySelector('.capture-action')).not.toBeNull();
  fireEvent.click(trigger);
  fireEvent.pointerEnter(option('Upload clip'));
  expect(shadow.querySelector('.description p')?.textContent).toBe('Play a local recording.');
  expect(option('Microphone').getAttribute('aria-selected')).toBe('true');
  expect(onSourceChange).not.toHaveBeenCalled();
  expect(onToggle).not.toHaveBeenCalled();
  fireEvent.keyDown(trigger, { key: 'Escape' });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(trigger);
  fireEvent.click(option('Upload clip'));
  expect(onSourceChange).toHaveBeenCalledExactlyOnceWith('clip');
  expect(onToggle).not.toHaveBeenCalled();
  view.rerender(<AudioCaptureControls {...props} value="clip" />);
  expect(trigger.textContent).toContain('Upload clip');
  fireEvent.click(trigger);
  fireEvent.click(option('Microphone'));
  expect(onSourceChange).toHaveBeenLastCalledWith('microphone');
  expect(onToggle).not.toHaveBeenCalled();
  fireEvent.click(root.querySelector('.capture-action')!);
  expect(onToggle).toHaveBeenCalledOnce();
});

test('card actions require selected source and are separate from selection and capture', () => {
  const upload = vi.fn();
  const share = vi.fn();
  const change = vi.fn();
  const toggle = vi.fn();
  const options = [
    sources[0],
    { ...sources[1], action: { label: 'Upload file', onClick: upload } },
    { ...sources[2], action: { label: 'Choose tab', onClick: share } },
  ];
  const props = {
    mode: 'single-source' as const,
    active: false,
    buttonText: 'Start',
    status: 'Ready',
    sources: options,
    sourceLabel: 'Audio source',
    value: 'microphone' as (typeof sources)[number]['value'],
    onSourceChange: change,
    onToggle: toggle,
  };
  const view = render(<AudioCaptureControls {...props} />);
  const root = view.container.firstElementChild!.shadowRoot!;
  const { shadow, trigger, option } = picker(root);
  fireEvent.click(trigger);
  fireEvent.pointerEnter(option('Upload clip'));
  const cardAction = () => shadow.querySelector<HTMLButtonElement>('.source-action')!;
  expect(cardAction().textContent).toBe('Upload file');
  expect(cardAction().disabled).toBe(true);
  fireEvent.click(cardAction());
  expect(upload).not.toHaveBeenCalled();
  fireEvent.click(option('Upload clip'));
  expect(change).toHaveBeenCalledExactlyOnceWith('clip');
  expect(upload).not.toHaveBeenCalled();
  view.rerender(<AudioCaptureControls {...props} value="clip" />);
  fireEvent.click(trigger);
  expect(cardAction().disabled).toBe(false);
  fireEvent.click(cardAction());
  expect(upload).toHaveBeenCalledOnce();
  expect(toggle).not.toHaveBeenCalled();
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(trigger);
  fireEvent.pointerEnter(option('Tab audio'));
  expect(cardAction().textContent).toBe('Choose tab');
  expect(cardAction().disabled).toBe(true);
  fireEvent.click(option('Tab audio'));
  view.rerender(<AudioCaptureControls {...props} value="tab" disabled />);
  fireEvent.click(trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  view.rerender(<AudioCaptureControls {...props} value="tab" />);
  fireEvent.click(trigger);
  fireEvent.click(cardAction());
  expect(share).toHaveBeenCalledOnce();
});

test('multiple-sources mode toggles selections independently and leaves the menu open', () => {
  const onSourcesChange = vi.fn();
  const onToggle = vi.fn();
  const props = {
    mode: 'multiple-sources' as const,
    active: false,
    buttonText: 'Start',
    status: 'Choose sources',
    sources,
    sourceLabel: 'Audio sources',
    values: [] as (typeof sources)[number]['value'][],
    onSourcesChange,
    onToggle,
  };
  const view = render(<AudioCaptureControls {...props} />);
  const root = view.container.firstElementChild!.shadowRoot!;
  const { shadow, trigger, option } = picker(root);
  const action = root.querySelector<HTMLButtonElement>('.capture-action')!;
  expect(action.disabled).toBe(true);
  fireEvent.click(trigger);
  expect(shadow.querySelector('[role="listbox"]')?.getAttribute('aria-multiselectable')).toBe(
    'true'
  );
  fireEvent.click(option('Upload clip'));
  expect(onSourcesChange).toHaveBeenLastCalledWith(['clip']);
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  view.rerender(<AudioCaptureControls {...props} values={['clip']} />);
  expect(action.disabled).toBe(false);
  expect(option('Upload clip').getAttribute('aria-selected')).toBe('true');
  fireEvent.click(option('Tab audio'));
  expect(onSourcesChange).toHaveBeenLastCalledWith(['clip', 'tab']);
  view.rerender(<AudioCaptureControls {...props} values={['clip', 'tab']} />);
  expect(trigger.textContent).toContain('2 sources selected');
  fireEvent.keyDown(trigger, { key: 'Home' });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  expect(onSourcesChange).toHaveBeenLastCalledWith(['clip', 'tab', 'microphone']);
  fireEvent.click(option('Upload clip'));
  expect(onSourcesChange).toHaveBeenLastCalledWith(['tab']);
  expect(onToggle).not.toHaveBeenCalled();
  view.rerender(<AudioCaptureControls {...props} active values={[]} />);
  expect(action.disabled).toBe(false);
});

test('disabled source modes prevent both selection and action', () => {
  const onSourceChange = vi.fn();
  const onToggle = vi.fn();
  const view = render(
    <AudioCaptureControls
      mode="single-source"
      active={false}
      buttonText="Start"
      status="Busy"
      sources={sources}
      sourceLabel="Audio source"
      value="clip"
      onSourceChange={onSourceChange}
      onToggle={onToggle}
      disabled
    />
  );
  const root = view.container.firstElementChild!.shadowRoot!;
  const { trigger } = picker(root);
  expect(trigger.disabled).toBe(true);
  expect(root.querySelector<HTMLButtonElement>('.capture-action')?.disabled).toBe(true);
  fireEvent.click(trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(onSourceChange).not.toHaveBeenCalled();
  expect(onToggle).not.toHaveBeenCalled();
});

test('keyboard previews and outside dismissal do not change the selected source', () => {
  const onSourceChange = vi.fn();
  const view = render(
    <AudioCaptureControls
      mode="single-source"
      active={false}
      buttonText="Start"
      status="Ready"
      sources={sources}
      sourceLabel="Audio source"
      value="microphone"
      onSourceChange={onSourceChange}
      onToggle={() => {}}
    />
  );
  const root = view.container.firstElementChild!.shadowRoot!;
  const { trigger, shadow, option } = picker(root);
  fireEvent.keyDown(trigger, { key: 'ArrowDown' });
  fireEvent.keyDown(trigger, { key: 'ArrowDown' });
  expect(trigger.getAttribute('aria-activedescendant')).toBe(option('Upload clip').id);
  expect(shadow.querySelector('.description p')?.textContent).toBe('Play a local recording.');
  fireEvent.pointerDown(document.body);
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(onSourceChange).not.toHaveBeenCalled();
  fireEvent.click(trigger);
  fireEvent.keyDown(trigger, { key: 'End' });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  expect(onSourceChange).toHaveBeenCalledExactlyOnceWith('tab');
});

test('source modes reject invalid option lists and controlled selections', () => {
  const common = { active: false, buttonText: 'Start', status: 'Ready', onToggle: () => {} };
  expect(() =>
    render(
      <AudioCaptureControls
        {...common}
        mode="single-source"
        sources={[]}
        sourceLabel="Audio source"
        value="clip"
        onSourceChange={() => {}}
      />
    )
  ).toThrow('at least one source');
  expect(() =>
    render(
      <AudioCaptureControls
        {...common}
        mode="multiple-sources"
        sources={sources}
        sourceLabel="Audio sources"
        values={['unknown']}
        onSourcesChange={() => {}}
      />
    )
  ).toThrow('must match options');
  expect(() =>
    render(
      <AudioCaptureControls
        {...common}
        mode="multiple-sources"
        sources={sources}
        sourceLabel="Audio sources"
        values={['clip', 'clip']}
        onSourcesChange={() => {}}
      />
    )
  ).toThrow('must be unique');
});
