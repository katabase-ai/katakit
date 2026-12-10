import { fireEvent, render } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { DeliveryTimeline, deliveryId } from './timeline';
import type { Delivery } from './deliveries';

test('zoom preserves the time under the viewport center; Follow and Fit restore the latest delivery', () => {
  const events: Delivery[] = [0, 1000].map((time, i) => ({
    time,
    messageNumber: i + 1,
    lane: '#1 Bingo.state$',
    stack: '',
    value: i,
  }));
  const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
  const view = render(
    <DeliveryTimeline events={events} originMs={0} onPreview={vi.fn()} onPin={vi.fn()} />
  );
  try {
    const root = view.container.querySelector('[data-katakit-timeline]')!.shadowRoot!;
    const viewport = root.querySelector<HTMLElement>('[aria-label="Scrollable timeline"]')!;
    const follow = root.querySelector<HTMLButtonElement>(
      'button[aria-pressed="true"]:nth-child(2)'
    )!;
    fireEvent.click(root.querySelector('[aria-label="Zoom in"]')!);
    // The plot has 14px padding, so doubling the scale shifts 200 - 14px.
    expect(viewport.scrollLeft).toBeCloseTo(186);
    expect(follow.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(follow);
    expect(viewport.scrollLeft).toBe(372);
    fireEvent.click(
      [...root.querySelectorAll('button')].find(button => button.textContent === 'Fit')!
    );
    expect(viewport.scrollLeft).toBe(0);
    expect(follow.getAttribute('aria-pressed')).toBe('true');
  } finally {
    view.unmount();
    width.mockRestore();
  }
});

test('keeps delivery time zero when old entries leave the retained window', () => {
  const make = (time: number, messageNumber: number): Delivery => ({
    time,
    messageNumber,
    lane: '#1 Bingo.state$',
    stack: '',
    value: messageNumber,
  });
  const first = make(5000, 1);
  const second = make(7000, 2);
  const view = render(
    <DeliveryTimeline
      events={[first, second]}
      originMs={first.time}
      onPreview={vi.fn()}
      onPin={vi.fn()}
    />
  );
  const root = view.container.querySelector('[data-katakit-timeline]')!.shadowRoot!;
  expect(root.querySelector<HTMLButtonElement>('.point[aria-label*="2s"]')).toBeTruthy();
  view.rerender(
    <DeliveryTimeline events={[second]} originMs={first.time} onPreview={vi.fn()} onPin={vi.fn()} />
  );
  expect(root.querySelector<HTMLButtonElement>('.point[aria-label*="2s"]')).toBeTruthy();
  expect(deliveryId(first)).not.toBe(deliveryId(second));
});
