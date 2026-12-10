import { cleanup, render } from '@testing-library/react';
import { createPortal } from 'react-dom';
import { afterEach, expect, test } from 'vitest';
import { ShadowRootHost } from './shadow-root-host';

afterEach(cleanup);

test('preserves the host and root while updating isolated content', () => {
  const view = render(
    <ShadowRootHost as="span" role="img" aria-label="Indicator" style={{ color: 'red' }}>
      <style>{':host { display: inline-grid; }'}</style>
      <span>inactive</span>
    </ShadowRootHost>
  );
  const host = view.container.firstElementChild as HTMLSpanElement;
  const root = host.shadowRoot!;
  expect(host.tagName).toBe('SPAN');
  expect(host.getAttribute('aria-label')).toBe('Indicator');
  expect(host.style.color).toBe('red');
  expect(root.querySelector('style')?.textContent).toContain('inline-grid');
  expect(root.textContent).toContain('inactive');
  expect(host.querySelector('style, span')).toBeNull();

  view.rerender(
    <ShadowRootHost as="span" role="img" aria-label="Indicator">
      <span>active</span>
    </ShadowRootHost>
  );
  expect(host.shadowRoot).toBe(root);
  expect(root.textContent).toBe('active');
  view.unmount();
  expect(view.container.firstElementChild).toBeNull();
});

test('exposes the root to callers that also need its owner document', () => {
  const view = render(
    <ShadowRootHost data-katakit-devtools="">
      {root => (
        <>
          {createPortal(
            <link rel="stylesheet" data-test-font="" href="data:text/css,body%7B%7D" />,
            root.ownerDocument.head
          )}
          <aside>Panel</aside>
        </>
      )}
    </ShadowRootHost>
  );
  const host = view.container.firstElementChild as HTMLDivElement;
  expect(host.tagName).toBe('DIV');
  expect(host.shadowRoot?.querySelector('aside')?.textContent).toBe('Panel');
  expect(host.querySelector('aside')).toBeNull();
  expect(document.head.querySelector('[data-test-font]')).not.toBeNull();
  view.unmount();
  expect(document.head.querySelector('[data-test-font]')).toBeNull();
});
