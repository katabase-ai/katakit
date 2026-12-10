import { useCallback, useState, type HTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type ShadowRootHostProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  as?: 'div' | 'span';
  children: ReactNode | ((root: ShadowRoot) => ReactNode);
};

/** Owns the shadow root and portal; callers supply the host attributes and isolated content. */
export const ShadowRootHost = ({ as: Host = 'div', children, ...props }: ShadowRootHostProps) => {
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  const host = useCallback((node: HTMLElement | null) => {
    if (node) setRoot(node.shadowRoot ?? node.attachShadow({ mode: 'open' }));
  }, []);

  return (
    <Host {...props} ref={host}>
      {root && createPortal(typeof children === 'function' ? children(root) : children, root)}
    </Host>
  );
};
