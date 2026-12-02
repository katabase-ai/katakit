// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { createWordRushDemo } from '../src/createWordRushDemo';
import { WordRushHostedView } from '../src/WordRushDemo';
import { DemoPageWrapper } from '../src/ui/DemoPageWrapper';
import { useWordRushRound } from '../src/useWordRushRound';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('the host renders one live game action in its header without a portal', async () => {
  const runtime = createWordRushDemo();
  const admissions: (() => void)[] = [];
  const connect = vi.fn(
    () =>
      new Promise<{
        model: string;
        maxBodyBytes: number;
        maxOutputTokens: number;
        requestCompletion: () => Promise<unknown>;
        decisions: {
          model: string;
          maxQuestions: number;
          requestDecision: () => Promise<unknown>;
        };
      }>(resolve => {
        admissions.push(() =>
          resolve({
            model: 'test',
            maxBodyBytes: 16384,
            maxOutputTokens: 1024,
            requestCompletion: async () => ({}),
            decisions: { model: 'test', maxQuestions: 16, requestDecision: async () => ({}) },
          })
        );
      })
  );
  const stopListening = vi.fn(async () => {});
  const Page = () => {
    const round = useWordRushRound({
      runtime,
      connect,
      listening: true,
      isListening: () => true,
      stopListening,
    });
    return (
      <DemoPageWrapper
        title="Word rush"
        description="Speak to play."
        controls={
          <button
            type="button"
            disabled={round.action.disabled}
            aria-disabled={round.action['aria-disabled']}
            onClick={round.action.onClick}
          >
            {round.action.label}
          </button>
        }
      >
        <WordRushHostedView
          runtime={runtime}
          connect={connect}
          round={round}
          showIntroduction={false}
        />
      </DemoPageWrapper>
    );
  };
  const view = render(<Page />);
  const header = within(view.getByRole('banner'));
  expect(view.getAllByRole('button', { name: 'Start round' })).toHaveLength(1);
  fireEvent.click(header.getByRole('button', { name: 'Start round' }));
  expect(header.getByRole('button', { name: 'Cancel setup' })).toBeTruthy();
  fireEvent.click(header.getByRole('button', { name: 'Cancel setup' }));
  await act(async () => {});
  expect(header.getByRole('button', { name: 'Start round' })).toBeTruthy();
  expect(stopListening).toHaveBeenCalledTimes(1);
  fireEvent.click(header.getByRole('button', { name: 'Start round' }));
  await act(async () => admissions[1]());
  expect(header.getByRole('button', { name: 'End round' })).toBeTruthy();
  fireEvent.click(header.getByRole('button', { name: 'End round' }));
  await act(async () => {});
  expect(stopListening).toHaveBeenCalledTimes(2);
  expect(header.getByRole('button', { name: 'Next round' })).toBeTruthy();
  expect(connect).toHaveBeenCalledTimes(2);
  fireEvent.click(view.getByRole('button', { name: 'Game settings' }));
  fireEvent.change(view.getByLabelText('Round length'), { target: { value: 'unlimited' } });
  fireEvent.click(view.getByRole('button', { name: 'Apply' }));
  expect(view.getByText(/All categories · Unlimited/)).toBeTruthy();
  fireEvent.click(header.getByRole('button', { name: 'Start round' }));
  await act(async () => {});
  expect(header.getByRole('button', { name: 'End round' })).toBeTruthy();
  expect(runtime.state$.value.seconds).toBeNull();
  fireEvent.click(header.getByRole('button', { name: 'End round' }));
  await act(async () => {});
  expect(stopListening).toHaveBeenCalledTimes(3);
  view.unmount();
  runtime.close();
});
