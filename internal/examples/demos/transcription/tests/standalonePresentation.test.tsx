// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { StandaloneCapture, DemoPageWrapper } from '../src/ui/DemoPageWrapper';

afterEach(cleanup);

test('a game-owned action can render under the standalone title', () => {
  const view = render(
    <DemoPageWrapper title="Game" description="Speak to play.">
      <section>
        <StandaloneCapture>
          <button type="button">Play</button>
        </StandaloneCapture>
        <p>Game board</p>
      </section>
    </DemoPageWrapper>
  );
  expect(view.getByRole('banner').querySelector('button')?.textContent).toBe('Play');
  expect(view.getByText('Game board')).toBeTruthy();
  act(() => view.unmount());
});
