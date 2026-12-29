// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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
  const trigger = screen.getByRole('combobox', { name: 'Add audio source' });
  const option = (label: string) => screen.getByRole('option', { name: label });
  fireEvent.click(trigger);
  fireEvent.pointerEnter(option('Uploaded clip'));
  expect(owner.state$.value.instances).toHaveLength(0);
  expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
  const chooser = vi.spyOn(input, 'click');
  fireEvent.click(option('Uploaded clip'));
  expect(chooser).toHaveBeenCalledOnce();
  expect(owner.state$.value.instances).toHaveLength(0); // Cancelled chooser.
  fireEvent.change(input, { target: { files: [new File(['a'], 'speech.wav')] } });
  expect(owner.state$.value.instances[0]!.state.input.phase).toBe('ready');
  fireEvent.click(trigger);
  fireEvent.click(option('Microphone'));
  expect(owner.state$.value.instances).toHaveLength(2);
  expect(view.container.querySelectorAll('[data-source-id]')).toHaveLength(2);
  const mic = view.container.querySelector(
    '[data-source-id="' + owner.state$.value.instances[1]!.id + '"]'
  )!;
  fireEvent.click(within(mic as HTMLElement).getByRole('button', { name: /Microphone.*controls/ }));
  const card = within(mic as HTMLElement).getByRole('group', { name: /Microphone.*controls/ });
  expect(within(card).getByText('Ready')).toBeTruthy();
  expect(
    within(card)
      .getAllByRole('button')
      .map(button => button.getAttribute('aria-label'))
  ).toEqual(['Start', 'Remove']);
  fireEvent.click(within(card).getByRole('button', { name: 'Remove' }));
  await vi.waitFor(() => expect(owner.state$.value.instances).toHaveLength(1));
  expect(owner.state$.value.instances[0]!.label).toBe('speech.wav');
  await owner.dispose();
});
