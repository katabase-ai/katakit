import type { ReactNode } from 'react';

/** Page framing only. The copied app supplies its own input, connection and feature view. */
export const DemoPageWrapper = ({
  title,
  description,
  controls,
  children,
}: {
  title: string;
  description: string;
  controls?: ReactNode;
  children: ReactNode;
}) => (
  <main className="standalone-demo">
    <header className="standalone-demo-header">
      <h1>{title}</h1>
      <p>{description}</p>
      <div className="standalone-demo-controls">{controls}</div>
    </header>
    {children}
  </main>
);
