// @vitest-environment happy-dom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { MultipleAudioControls } from '../src/audio/MultipleAudioControls';
import { createMultipleAudioInput } from '../src/audio/createMultipleAudioInput';
import type { createTopicDemo } from '../src/topic/createTopicDemo';

afterEach(cleanup);

test('standalone multi-source picker adds independent idle tiles without a card action', async () => {
  const runtime = { ingestSegment: vi.fn(), flush: vi.fn() } as unknown as ReturnType<
    typeof createTopicDemo
  >;
  const owner = createMultipleAudioInput(runtime);
  const view = render(<MultipleAudioControls owner={owner} />);
  const input = view.container.querySelector<HTMLInputElement>('input[type="file"]')!;
  const checkbox = view.container.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
  fireEvent.click(checkbox);
  expect(checkbox.checked).toBe(false);
  const root = view.container.querySelector('[data-katakit-audio-capture-controls]')!.shadowRoot!;
  const shadow = root.querySelector('[data-katakit-source-picker]')!.shadowRoot!;
  const trigger = shadow.querySelector<HTMLButtonElement>('[role="combobox"]')!;
  const option = (label: string) =>
    [...shadow.querySelectorAll<HTMLButtonElement>('[role="option"]')].find(
      node => node.getAttribute('aria-label') === label
    )!;
  fireEvent.click(trigger);
  fireEvent.pointerEnter(option('Uploaded clip'));
  expect(owner.state$.value.instances).toHaveLength(0);
  expect(shadow.querySelector('.source-action')).toBeNull();
  const chooser = vi.spyOn(input, 'click');
  fireEvent.click(option('Uploaded clip'));
  expect(chooser).toHaveBeenCalledOnce();
  expect(owner.state$.value.instances).toHaveLength(0); // Cancelled chooser.
  fireEvent.change(input, { target: { files: [new File(['a'], 'speech.wav')] } });
  expect(owner.state$.value.instances[0]!.state.input.phase).toBe('ready');
  fireEvent.click(trigger);
  fireEvent.click(option('Microphone'));
  expect(owner.state$.value.instances).toHaveLength(2);
  expect(root.querySelectorAll('.source-instance')).toHaveLength(2);
  const mic = root.querySelector('[data-source-id="' + owner.state$.value.instances[1]!.id + '"]')!;
  fireEvent.click(mic.querySelector('.source-trigger')!);
  expect(mic.querySelector('.source-card-status')?.textContent).toBe('Ready');
  expect(
    [...mic.querySelectorAll('.source-card-action')].map(action =>
      action.getAttribute('aria-label')
    )
  ).toEqual(['Start', 'Remove']);
  fireEvent.click([...mic.querySelectorAll('.source-card-action')][1]!);
  await vi.waitFor(() => expect(owner.state$.value.instances).toHaveLength(1));
  expect(owner.state$.value.instances[0]!.label).toBe('speech.wav');
  await owner.dispose();
});
