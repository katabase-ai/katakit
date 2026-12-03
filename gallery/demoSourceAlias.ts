import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/** In this checkout, serve editable demos; copied galleries have only public snapshots. */
export const developmentDemoAlias = existsSync(
  resolve(import.meta.dirname, '../internal/examples/demos')
)
  ? [
      {
        find: /^\.\.\/\.\.\/examples\/demos\//,
        replacement: `${resolve(import.meta.dirname, '../internal/examples/demos')}/`,
      },
    ]
  : [];
