import { cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { AudioCaptureControls, type AudioCaptureInstance } from './index';
import { audioCaptureControlsStyles } from './styles';

afterEach(cleanup);
afterEach(() => vi.unstubAllGlobals());

test('capture button colors do not override source picker or instance buttons', () => {
  expect(audioCaptureControlsStyles).toContain('.capture-action {');
  expect(audioCaptureControlsStyles).not.toMatch(/(^|\n)button\s*[{,:]/);
  expect(audioCaptureControlsStyles).toContain('.source-card-action {');
});

test('presents host wording, state and action without starting capture itself', () => {
  const onToggle = vi.fn();
  const view = render(
    <AudioCaptureControls
      active={false}
      buttonText="Start"
      buttonLabel="Start listening"
      onToggle={onToggle}
    />
  );
  const root = view.container.firstElementChild!.shadowRoot!;
  expect(root.querySelector('link[rel="stylesheet"]')?.getAttribute('href')).toBe('data:text/css,');
  const button = root.querySelector<HTMLButtonElement>('.capture-action')!;
  expect(root.querySelector('[data-katakit-source-picker]')).toBeNull();
  expect(button.getAttribute('aria-label')).toBe('Start listening');
  expect(button.hasAttribute('aria-describedby')).toBe(false);
  expect(button.textContent).toBe('Start');
  fireEvent.click(button);
  expect(onToggle).toHaveBeenCalledOnce();
  view.rerender(
    <AudioCaptureControls
      active
      level={0.36}
      buttonText="Pause"
      status="Listening"
      disabled
      error="Permission denied"
      onToggle={onToggle}
    />
  );
  expect(button.textContent).toBe('Pause');
  expect(root.getElementById(button.getAttribute('aria-describedby')!)?.textContent).toBe(
    'Listening'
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

test('single-source starts with a prompt; option click requests host capture in the same gesture', () => {
  const onSourceChange = vi.fn();
  const onToggle = vi.fn();
  const props = {
    mode: 'single-source' as const,
    active: false,
    buttonText: 'Start',
    status: 'Ready',
    sources,
    sourceLabel: 'Choose audio source',
    value: null as (typeof sources)[number]['value'] | null,
    onSourceChange,
    onToggle,
  };
  const view = render(<AudioCaptureControls {...props} />);
  const root = view.container.firstElementChild!.shadowRoot!;
  const { shadow, trigger, option } = picker(root);
  expect(root.querySelector<HTMLButtonElement>('.capture-action')?.disabled).toBe(true);
  expect(trigger.textContent).toContain('Choose audio source');
  fireEvent.click(trigger);
  fireEvent.pointerEnter(option('Upload clip'));
  expect(shadow.querySelector('.description p')?.textContent).toBe('Play a local recording.');
  expect(option('Microphone').getAttribute('aria-selected')).toBe('false');
  expect(onSourceChange).not.toHaveBeenCalled();
  expect(onToggle).not.toHaveBeenCalled();
  fireEvent.keyDown(trigger, { key: 'Escape' });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(trigger);
  // Assistive technology can dispatch a click without hover or focus first.
  fireEvent.click(option('Upload clip'));
  expect(onSourceChange).toHaveBeenCalledExactlyOnceWith('clip', { start: true });
  expect(shadow.querySelector('.source-action')).toBeNull();
  expect(onToggle).not.toHaveBeenCalled();
  view.rerender(<AudioCaptureControls {...props} value="clip" />);
  expect(root.querySelector<HTMLButtonElement>('.capture-action')?.disabled).toBe(false);
  expect(trigger.textContent).toContain('Upload clip');
  fireEvent.click(trigger);
  fireEvent.pointerEnter(option('Microphone'));
  fireEvent.click(option('Microphone'));
  expect(onSourceChange).toHaveBeenLastCalledWith('microphone', { start: true });
  expect(onToggle).not.toHaveBeenCalled();
  fireEvent.click(root.querySelector('.capture-action')!);
  expect(onToggle).toHaveBeenCalledOnce();
});

test('single-source manual mode selects without starting; Enter activates the previewed option', () => {
  const change = vi.fn();
  const toggle = vi.fn();
  const props = {
    mode: 'single-source' as const,
    startOnSelect: false,
    active: false,
    buttonText: 'Start',
    status: 'Ready',
    sources,
    sourceLabel: 'Choose audio source',
    value: null as (typeof sources)[number]['value'] | null,
    onSourceChange: change,
    onToggle: toggle,
  };
  const view = render(<AudioCaptureControls {...props} />);
  const root = view.container.firstElementChild!.shadowRoot!;
  const { shadow, trigger, option } = picker(root);
  fireEvent.click(trigger);
  fireEvent.pointerEnter(option('Upload clip'));
  expect(change).not.toHaveBeenCalled();
  expect(shadow.querySelector('.source-action')).toBeNull();
  fireEvent.click(option('Upload clip'));
  expect(change).toHaveBeenCalledExactlyOnceWith('clip', { start: false });
  expect(toggle).not.toHaveBeenCalled();
  view.rerender(<AudioCaptureControls {...props} value="clip" />);
  fireEvent.click(trigger);
  fireEvent.click(option('Upload clip'));
  expect(change).toHaveBeenCalledOnce();
  fireEvent.click(trigger);
  fireEvent.keyDown(trigger, { key: 'End' });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  expect(change).toHaveBeenLastCalledWith('tab', { start: false });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(root.querySelector('.capture-action')!);
  expect(toggle).toHaveBeenCalledOnce();
});

test('a disabled single-source option cannot request capture', () => {
  const onSourceChange = vi.fn();
  const share = vi.fn();
  const view = render(
    <AudioCaptureControls
      mode="single-source"
      active={false}
      buttonText="Start"
      status="Ready"
      sources={[
        sources[0],
        { ...sources[2], action: { label: 'Choose tab', onClick: share, disabled: true } },
      ]}
      sourceLabel="Choose audio source"
      value="microphone"
      onSourceChange={onSourceChange}
      onToggle={() => {}}
    />
  );
  const root = view.container.firstElementChild!.shadowRoot!;
  const { shadow, trigger, option } = picker(root);
  fireEvent.click(trigger);
  fireEvent.pointerEnter(option('Tab audio'));
  fireEvent.click(option('Tab audio'));
  expect(option('Tab audio').disabled).toBe(true);
  expect(shadow.querySelector('.source-action')).toBeNull();
  expect(onSourceChange).not.toHaveBeenCalled();
  expect(share).not.toHaveBeenCalled();
  expect(option('Microphone').getAttribute('aria-selected')).toBe('true');
});

test('keyboard activation cannot bypass a disabled single-source option', () => {
  const onSourceChange = vi.fn();
  const view = render(
    <AudioCaptureControls
      mode="single-source"
      active={false}
      buttonText="Start"
      status="Ready"
      sources={[
        sources[0],
        { ...sources[2], action: { label: 'Choose tab', onClick: vi.fn(), disabled: true } },
      ]}
      sourceLabel="Choose audio source"
      value="microphone"
      onSourceChange={onSourceChange}
      onToggle={() => {}}
    />
  );
  const root = view.container.firstElementChild!.shadowRoot!;
  const { trigger, option } = picker(root);
  fireEvent.click(trigger);
  fireEvent.keyDown(trigger, { key: 'End' });
  expect(trigger.getAttribute('aria-activedescendant')).toBe(option('Tab audio').id);
  fireEvent.keyDown(trigger, { key: 'Enter' });
  expect(onSourceChange).not.toHaveBeenCalled();
  expect(option('Microphone').getAttribute('aria-selected')).toBe('true');
});

test('add-source preview is passive and option clicks can add independent instances of the same type', () => {
  const onAddSource = vi.fn();
  const props = {
    mode: 'multiple-sources' as const,
    sources,
    sourceLabel: 'Add audio source',
    onAddSource,
    instances: [] as {
      id: string;
      source: 'clip' | 'tab';
      label: string;
      status: string;
      active: boolean;
      actions: { label: string; onClick: () => void }[];
    }[],
  };
  const view = render(<AudioCaptureControls {...props} />);
  const root = view.container.firstElementChild!.shadowRoot!;
  const { shadow, trigger, option } = picker(root);
  expect(root.querySelector('.capture-action')).toBeNull();
  expect(
    root.querySelector('.empty-indicator [data-recording]')?.getAttribute('data-recording')
  ).toBe('false');
  expect(root.querySelector('.empty-indicator')?.getAttribute('aria-label')).toBe(
    'No audio sources added'
  );
  const emptyIcon = root.querySelector<HTMLElement>(
    '.empty-indicator [data-katakit-microphone-indicator]'
  )!;
  expect(emptyIcon.shadowRoot?.querySelector('svg path:last-child')?.getAttribute('d')).toContain(
    'M2 2l20 20'
  );
  expect(trigger.textContent).toContain('Add audio source');
  const list = root.querySelector('.source-list')!;
  expect(root.querySelector('.multi-controls')?.firstElementChild).toBe(list);
  fireEvent.click(trigger);
  fireEvent.pointerEnter(option('Upload clip'));
  expect(shadow.querySelector('.description p')?.textContent).toBe('Play a local recording.');
  expect(shadow.querySelector('.source-action')).toBeNull();
  expect(option('Upload clip').getAttribute('aria-selected')).toBe('false');
  expect(option('Microphone').getAttribute('aria-selected')).toBe('false');
  expect(onAddSource).not.toHaveBeenCalled();
  fireEvent.click(option('Upload clip'));
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(onAddSource).toHaveBeenCalledExactlyOnceWith('clip', { start: true });
  fireEvent.click(trigger);
  fireEvent.click(option('Upload clip'));
  expect(onAddSource).toHaveBeenCalledTimes(2);
  view.rerender(
    <AudioCaptureControls
      {...props}
      instances={[
        {
          id: 'clip-1',
          source: 'clip',
          label: 'Speech.wav',
          status: 'Playing',
          active: true,
          actions: [{ label: 'Pause', onClick: vi.fn() }],
        },
        {
          id: 'clip-2',
          source: 'clip',
          label: 'More.wav',
          status: 'Paused',
          active: false,
          actions: [{ label: 'Play', onClick: vi.fn() }],
        },
      ]}
    />
  );
  expect(root.querySelectorAll('.source-instance')).toHaveLength(2);
  expect(root.querySelector('.empty-indicator')).toBeNull();
  expect(root.querySelector('.source-list')).toBe(list);
  expect(
    root
      .querySelector('.source-list')
      ?.nextElementSibling?.hasAttribute('data-katakit-source-picker')
  ).toBe(true);
  expect(root.querySelector('[data-source-id="clip-1"] .source-trigger')?.textContent).toBe('');
  expect(root.querySelector('[data-source-id="clip-2"] .source-trigger')?.textContent).toBe('');
  expect(
    root.querySelector('[data-source-id="clip-1"] [data-recording]')?.getAttribute('data-recording')
  ).toBe('true');
  expect(
    root.querySelector('[data-source-id="clip-2"] [data-recording]')?.getAttribute('data-recording')
  ).toBe('false');
  fireEvent.click(trigger);
  fireEvent.click(option('Tab audio'));
  expect(onAddSource).toHaveBeenLastCalledWith('tab', { start: true });
  view.rerender(<AudioCaptureControls {...props} instances={[]} />);
  expect(root.querySelector('.source-list')).toBe(list);
  expect(root.querySelector('.empty-indicator')).not.toBeNull();
  expect(picker(root).trigger).toBe(trigger);
  view.rerender(
    <AudioCaptureControls
      {...props}
      instances={[
        {
          id: 'clip-3',
          source: 'clip',
          label: 'Again.wav',
          status: 'Ready',
          active: false,
          actions: [{ label: 'Play', onClick: vi.fn() }],
        },
      ]}
    />
  );
  expect(root.querySelector('.source-list')).toBe(list);
  expect(root.querySelector('.source-instance')).not.toBeNull();
  expect(picker(root).trigger).toBe(trigger);
});

test('manual add delegates idle state, keyboard activation and cancellation to the host', () => {
  const onAddSource = vi.fn();
  const props = {
    mode: 'multiple-sources' as const,
    sources,
    sourceLabel: 'Add audio source',
    startOnAdd: false,
    instances: [] as {
      id: string;
      source: 'tab';
      label: string;
      status: string;
      active: boolean;
      actions: { label: string; onClick: () => void }[];
    }[],
    onAddSource,
  };
  const view = render(<AudioCaptureControls {...props} />);
  const root = view.container.firstElementChild!.shadowRoot!;
  const { trigger, option } = picker(root);
  fireEvent.click(trigger);
  fireEvent.keyDown(trigger, { key: 'End' });
  expect(trigger.getAttribute('aria-activedescendant')).toBe(option('Tab audio').id);
  fireEvent.keyDown(trigger, { key: 'Enter' });
  expect(onAddSource).toHaveBeenCalledExactlyOnceWith('tab', { start: false });
  expect(root.querySelector('.empty-indicator')).not.toBeNull();
  view.rerender(
    <AudioCaptureControls
      {...props}
      instances={[
        {
          id: 'tab-1',
          source: 'tab',
          label: 'Tab 1',
          status: 'Not shared yet',
          active: false,
          actions: [
            { label: 'Start', onClick: vi.fn() },
            { label: 'Remove', onClick: vi.fn() },
          ],
        },
      ]}
    />
  );
  fireEvent.click(root.querySelector('.source-trigger')!);
  expect(root.querySelector('.source-card-status')?.textContent).toBe('Not shared yet');
  expect(
    [...root.querySelectorAll('.source-card-action')].map(button =>
      button.getAttribute('aria-label')
    )
  ).toEqual(['Start', 'Remove']);
  // The host may leave its idle tile untouched when the Start picker is cancelled.
  expect(root.querySelectorAll('.source-instance')).toHaveLength(1);
});

test('disabled add options cannot be activated by click or keyboard', () => {
  const onAddSource = vi.fn();
  const view = render(
    <AudioCaptureControls
      mode="multiple-sources"
      sources={[sources[0], { ...sources[2], disabled: true }]}
      sourceLabel="Add audio source"
      instances={[]}
      onAddSource={onAddSource}
    />
  );
  const root = view.container.firstElementChild!.shadowRoot!;
  const { trigger, option } = picker(root);
  fireEvent.click(trigger);
  fireEvent.pointerEnter(option('Tab audio'));
  fireEvent.click(option('Tab audio'));
  fireEvent.keyDown(trigger, { key: 'End' });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  expect(option('Tab audio').disabled).toBe(true);
  expect(onAddSource).not.toHaveBeenCalled();
});

test('a cancelled chooser preserves existing instances and a manual tab can retry independently', () => {
  const requestPicker = vi.fn(() => false);
  const remove = vi.fn();
  const Harness = () => {
    const [instances, setInstances] = useState<AudioCaptureInstance<'clip' | 'tab'>[]>([
      {
        id: 'clip-1',
        source: 'clip' as const,
        label: 'First clip',
        status: 'Playing',
        active: true,
        actions: [{ label: 'Remove', onClick: remove }],
      },
    ]);
    return (
      <AudioCaptureControls
        mode="multiple-sources"
        sources={sources}
        sourceLabel="Add audio source"
        startOnAdd={false}
        instances={instances}
        onAddSource={(source, { start }) => {
          if (source === 'clip' && !requestPicker()) return;
          if (source === 'tab' && !start)
            setInstances(current => [
              ...current,
              {
                id: 'tab-1',
                source: 'tab' as const,
                label: 'Tab',
                status: 'Not shared yet',
                active: false,
                actions: [
                  {
                    label: 'Start',
                    onClick: () => {
                      if (requestPicker())
                        setInstances(items =>
                          items.map(item =>
                            item.id === 'tab-1'
                              ? { ...item, status: 'Transcribing', active: true }
                              : item
                          )
                        );
                    },
                  },
                  { label: 'Remove', onClick: remove },
                ],
              },
            ]);
        }}
      />
    );
  };
  const view = render(<Harness />);
  const root = view.container.firstElementChild!.shadowRoot!;
  const { trigger, option } = picker(root);
  fireEvent.click(trigger);
  fireEvent.click(option('Upload clip'));
  expect(root.querySelectorAll('.source-instance')).toHaveLength(1);
  expect(root.querySelector('[data-source-id="clip-1"]')).not.toBeNull();
  fireEvent.click(trigger);
  fireEvent.click(option('Tab audio'));
  expect(root.querySelectorAll('.source-instance')).toHaveLength(2);
  const tab = root.querySelector('[data-source-id="tab-1"]')!;
  fireEvent.click(tab.querySelector('.source-trigger')!);
  fireEvent.click(tab.querySelector('.source-card-action')!);
  expect(requestPicker).toHaveBeenCalledTimes(2);
  expect(tab.querySelector('.source-trigger')?.getAttribute('aria-label')).toContain(
    'Not shared yet'
  );
  expect(root.querySelector('[data-source-id="clip-1"]')).not.toBeNull();
  fireEvent.click(tab.querySelector('.source-trigger')!);
  expect(
    [...tab.querySelectorAll('.source-card-action')].map(button =>
      button.getAttribute('aria-label')
    )
  ).toEqual(['Start', 'Remove']);
  expect(remove).not.toHaveBeenCalled();
});

test('each instance has independent controls; ignored tabs stay shared until Remove', () => {
  const ignore = vi.fn();
  const resume = vi.fn();
  const remove = vi.fn();
  const pause = vi.fn();
  const options = sources;
  const tab = {
    id: 'tab-1',
    source: 'tab',
    label: 'Shared tab',
    status: 'Transcribing',
    active: true,
    level: 0.7,
    actions: [
      { label: 'Ignore', onClick: ignore },
      { label: 'Remove', onClick: remove, destructive: true },
    ],
  };
  const file = {
    id: 'clip-1',
    source: 'clip',
    label: 'Speech.wav',
    status: 'Playing',
    active: true,
    level: 0.3,
    actions: [
      { label: 'Pause', onClick: pause },
      { label: 'Remove', onClick: remove },
    ],
  };
  const props = {
    mode: 'multiple-sources' as const,
    sources: options,
    sourceLabel: 'Add audio source',
    onAddSource: vi.fn(),
    instances: [tab, file],
  };
  const view = render(<AudioCaptureControls {...props} />);
  const root = view.container.firstElementChild!.shadowRoot!;
  const tabTile = root.querySelector('[data-source-id="tab-1"]')!;
  const fileTile = root.querySelector('[data-source-id="clip-1"]')!;
  expect(tabTile.querySelector('[data-recording]')?.getAttribute('data-recording')).toBe('true');
  expect(fileTile.querySelector('[data-recording]')?.getAttribute('data-recording')).toBe('true');
  const tabTrigger = tabTile.querySelector<HTMLButtonElement>('.source-trigger')!;
  fireEvent.click(tabTrigger);
  const tabCard = tabTile.querySelector<HTMLElement>('.source-card')!;
  expect(tabTrigger.getAttribute('aria-controls')).toBe(tabCard.id);
  expect(tabCard.querySelector('.source-card-name')?.textContent).toBe('Shared tab');
  expect(tabCard.querySelector('.source-card-status')).toBeNull();
  expect(tabCard.querySelector('.source-activity')?.getAttribute('aria-label')).toBe(
    'Transcribing'
  );
  expect(tabCard.querySelector('.source-activity')?.getAttribute('data-transcribing')).toBe('true');
  expect(
    [...tabCard.querySelectorAll('.source-card-action')].map(button =>
      button.getAttribute('aria-label')
    )
  ).toEqual(['Ignore', 'Remove']);
  expect(tabCard.querySelector('.source-card-action')?.textContent).toBe('');
  expect(
    [...tabCard.querySelectorAll('.source-action-tooltip')].map(node => node.textContent)
  ).toEqual(['Ignore', 'Remove']);
  expect(tabCard.querySelector('.source-card-action svg path')).not.toBeNull();
  fireEvent.click(tabCard.querySelector<HTMLButtonElement>('.source-card-action')!);
  expect(ignore).toHaveBeenCalledOnce();
  expect(remove).not.toHaveBeenCalled();
  expect(pause).not.toHaveBeenCalled();
  view.rerender(
    <AudioCaptureControls
      {...props}
      instances={[
        {
          ...tab,
          status: 'Ignored — tab still shared',
          ignored: true,
          actions: [
            { label: 'Resume', onClick: resume },
            { label: 'Remove', onClick: remove },
          ],
        },
        file,
      ]}
    />
  );
  expect(tabTrigger.getAttribute('aria-label')).toContain('Ignored — tab still shared');
  expect(tabTile.querySelector('[data-recording]')?.getAttribute('data-recording')).toBe('false');
  expect(fileTile.querySelector('[data-recording]')?.getAttribute('data-recording')).toBe('true');
  fireEvent.click(tabTrigger);
  expect(tabTile.querySelector('.source-activity')?.getAttribute('aria-label')).toBe(
    'Not Transcribing'
  );
  expect(tabTile.querySelector('.source-card-status')?.textContent).toBe(
    'Ignored — tab still shared'
  );
  fireEvent.click(tabTile.querySelector<HTMLButtonElement>('.source-card-action')!);
  expect(resume).toHaveBeenCalledOnce();
  fireEvent.click(fileTile.querySelector('.source-trigger')!);
  fireEvent.click(fileTile.querySelector('.source-card-action')!);
  expect(pause).toHaveBeenCalledOnce();
  fireEvent.click(tabTrigger);
  fireEvent.click([...tabTile.querySelectorAll<HTMLButtonElement>('.source-card-action')][1]!);
  expect(remove).toHaveBeenCalledOnce();
  expect(resume).toHaveBeenCalledOnce();
});

test('source cards use native buttons, Escape dismissal and per-action disabling', () => {
  const disabledAction = vi.fn();
  const remove = vi.fn();
  const options = [sources[2]];
  const props = {
    mode: 'multiple-sources' as const,
    sources: options,
    sourceLabel: 'Add audio source',
    onAddSource: vi.fn(),
    instances: [
      {
        id: 'tab-1',
        source: 'tab',
        label: 'Shared tab',
        status: 'Ignored — still shared',
        active: false,
        ignored: true,
        actions: [
          { label: 'Resume', onClick: disabledAction, disabled: true },
          { label: 'Remove', onClick: remove },
        ],
      },
    ],
  };
  const view = render(<AudioCaptureControls {...props} />);
  const root = view.container.firstElementChild!.shadowRoot!;
  const trigger = root.querySelector<HTMLButtonElement>('.source-trigger')!;
  expect(trigger.getAttribute('aria-label')).toContain('Ignored — still shared');
  fireEvent.click(trigger);
  const card = root.querySelector<HTMLElement>('[role="group"]')!;
  expect(card.getAttribute('aria-label')).toBe('Shared tab controls');
  expect(card.querySelector('.source-card-status')?.textContent).toBe('Ignored — still shared');
  expect(card.querySelector('.source-activity')?.getAttribute('aria-label')).toBe(
    'Not Transcribing'
  );
  const items = card.querySelectorAll<HTMLButtonElement>('.source-card-action');
  expect(items[0]!.disabled).toBe(true);
  expect(items[0]!.getAttribute('aria-label')).toBe('Resume');
  expect(items[1]!.getAttribute('aria-label')).toBe('Remove');
  fireEvent.click(items[0]!);
  expect(disabledAction).not.toHaveBeenCalled();
  items[1]!.focus();
  expect(root.activeElement).toBe(items[1]);
  fireEvent.keyDown(items[1]!, { key: 'Escape' });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(root.activeElement).toBe(trigger);
  fireEvent.click(trigger);
  fireEvent.pointerDown(document.body);
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  view.rerender(<AudioCaptureControls {...props} disabled />);
  expect(trigger.disabled).toBe(true);
  expect(picker(root).trigger.disabled).toBe(true);
});

test('instance errors remain visible when their card is closed', () => {
  const options = [sources[2]];
  const instance = {
    id: 'tab-1',
    source: 'tab',
    label: 'Shared tab',
    status: 'Disconnected',
    active: false,
    error: 'Tab sharing ended',
    actions: [{ label: 'Remove', onClick: () => {} }],
  };
  const view = render(
    <AudioCaptureControls
      mode="multiple-sources"
      sources={options}
      sourceLabel="Add audio source"
      onAddSource={() => {}}
      instances={[instance]}
    />
  );
  const root = view.container.firstElementChild!.shadowRoot!;
  const trigger = root.querySelector<HTMLButtonElement>('.source-trigger')!;
  expect(trigger.querySelector('.source-error-marker')?.textContent).toBe('!');
  expect(trigger.getAttribute('aria-label')).toContain('error');
  expect(root.querySelector('[role="alert"]')?.textContent).toContain('Tab sharing ended');
  fireEvent.click(trigger);
  expect(root.querySelector('.source-card .source-error')?.textContent).toBe('Tab sharing ended');
  expect(root.querySelectorAll('[role="alert"]')).toHaveLength(1);
  view.rerender(
    <AudioCaptureControls
      mode="multiple-sources"
      sources={options}
      sourceLabel="Add audio source"
      onAddSource={() => {}}
      instances={[{ ...instance, error: undefined }]}
    />
  );
  expect(trigger.querySelector('.source-error-marker')).toBeNull();
  expect(root.querySelector('[role="alert"]')).toBeNull();
});

test('host transcription state can differ from audio activity and custom actions keep their labels', () => {
  const view = render(
    <AudioCaptureControls
      mode="multiple-sources"
      sourceLabel="Add audio source"
      onAddSource={() => {}}
      sources={[sources[0]]}
      instances={[
        {
          id: 'mic-1',
          source: 'microphone',
          label: 'Desk mic',
          status: 'Listening',
          active: true,
          transcribing: false,
          actions: [{ label: 'Mute input', icon: 'mic-off', onClick: () => {} }],
        },
      ]}
    />
  );
  const root = view.container.firstElementChild!.shadowRoot!;
  fireEvent.click(root.querySelector('.source-trigger')!);
  const card = root.querySelector('.source-card')!;
  expect(card.querySelector('.source-activity')?.getAttribute('aria-label')).toBe(
    'Not Transcribing'
  );
  expect(card.querySelector('.source-activity-tooltip')?.textContent).toBe('Not Transcribing');
  expect(card.querySelector('.source-card-action')?.getAttribute('aria-label')).toBe('Mute input');
  expect(card.querySelector('.source-action-tooltip')?.textContent).toBe('Mute input');
  expect(card.querySelector('.source-card-action')?.textContent).toBe('');
  expect(card.querySelector('.source-card-action svg path')).not.toBeNull();
  view.rerender(
    <AudioCaptureControls
      mode="multiple-sources"
      sourceLabel="Add audio source"
      onAddSource={() => {}}
      sources={[sources[0]]}
      instances={[
        {
          id: 'mic-1',
          source: 'microphone',
          label: 'Desk mic',
          status: 'Transcribing',
          active: true,
          transcribing: false,
          actions: [{ label: 'Mute input', icon: 'mic-off', onClick: () => {} }],
        },
      ]}
    />
  );
  expect(card.querySelector('.source-card-status')?.textContent).toBe('Transcribing');
  expect(card.querySelector('.source-activity')?.getAttribute('aria-label')).toBe(
    'Not Transcribing'
  );
});

test('instance card stays within the viewport beside icon-only indicators', () => {
  const view = render(
    <AudioCaptureControls
      mode="multiple-sources"
      sourceLabel="Add source"
      onAddSource={() => {}}
      sources={[sources[0]]}
      instances={[
        {
          id: 'mic-1',
          source: 'microphone',
          label: 'Mic',
          status: 'Ready',
          active: false,
          actions: [{ label: 'Start', onClick: () => {} }],
        },
      ]}
    />
  );
  const root = view.container.firstElementChild!.shadowRoot!;
  const tile = root.querySelector<HTMLElement>('.source-instance')!;
  const trigger = tile.querySelector<HTMLButtonElement>('.source-trigger')!;
  vi.stubGlobal('innerWidth', 320);
  vi.spyOn(tile, 'getBoundingClientRect').mockReturnValue({
    left: 16,
    top: 100,
    bottom: 152,
    width: 100,
  } as DOMRect);
  vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({ left: 16, width: 52 } as DOMRect);
  fireEvent.click(trigger);
  const card = tile.querySelector<HTMLElement>('.source-card')!;
  vi.spyOn(card, 'getBoundingClientRect').mockReturnValue({ height: 100, width: 180 } as DOMRect);
  fireEvent(window, new Event('resize'));
  expect(card.style.left).toBe('0px');
  expect(card.style.getPropertyValue('--caret-left')).toBe('26px');

  vi.spyOn(tile, 'getBoundingClientRect').mockReturnValue({
    left: 260,
    top: 100,
    bottom: 152,
    width: 70,
  } as DOMRect);
  vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({ left: 260, width: 52 } as DOMRect);
  fireEvent(window, new Event('resize'));
  expect(card.style.left).toBe('-136px');
  expect(card.style.getPropertyValue('--caret-left')).toBe('162px');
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

test('keyboard previews and outside dismissal are passive; Enter requests capture', () => {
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
  expect(onSourceChange).not.toHaveBeenCalled();
  fireEvent.keyDown(trigger, { key: 'Enter' });
  expect(onSourceChange).toHaveBeenCalledExactlyOnceWith('tab', { start: true });
  expect(shadow.querySelector('.source-action')).toBeNull();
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
        mode="multiple-sources"
        sources={[sources[0]]}
        sourceLabel="Add audio source"
        onAddSource={() => {}}
        instances={[
          {
            id: 'mic-1',
            source: 'unknown',
            label: 'Microphone',
            status: 'Ready',
            active: false,
            actions: [],
          },
        ]}
      />
    )
  ).toThrow('must match an add-source option');
  expect(() =>
    render(
      <AudioCaptureControls
        mode="multiple-sources"
        sources={[sources[1]]}
        sourceLabel="Add audio source"
        onAddSource={() => {}}
        instances={[
          {
            id: 'same',
            source: 'clip',
            label: 'One.wav',
            status: 'Playing',
            active: true,
            actions: [],
          },
          {
            id: 'same',
            source: 'clip',
            label: 'Two.wav',
            status: 'Paused',
            active: false,
            actions: [],
          },
        ]}
      />
    )
  ).toThrow('instance IDs must be unique');
});
