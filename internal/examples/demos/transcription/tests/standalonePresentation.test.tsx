// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { DemoPageWrapper } from '../src/ui/DemoPageWrapper';

afterEach(cleanup);

test('the host can render its action under the standalone title', () => {
  const view = render(
    <DemoPageWrapper
      title="Game"
      description="Speak to play."
      controls={<button type="button">Play</button>}
    >
      <section>
        <p>Game board</p>
      </section>
    </DemoPageWrapper>
  );
  expect(view.getByRole('banner').querySelector('button')?.textContent).toBe('Play');
  expect(view.getByText('Game board')).toBeTruthy();
  act(() => view.unmount());
});
