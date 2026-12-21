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
      ...[
        'galleryCapture',
        'GalleryColorRound',
        'GalleryMicrophoneProvider',
        'comparisonLoader',
      ].map(name => ({
        find: `./${name}`,
        replacement: resolve(import.meta.dirname, `development/${name}.tsx`),
      })),
    ]
  : [];

// Use the package's public exports, with Vite's active conditions, for both the
// host and editable demos. Separate module instances break shared React contexts.
export const developmentKatakitPlugin = developmentDemoAlias.length > 0 && {
  name: 'gallery-workspace-katakit',
  enforce: 'pre' as const,
  async resolveId(
    this: {
      resolve(
        id: string,
        importer: string,
        options: { skipSelf: boolean }
      ): Promise<{ id: string } | null>;
    },
    id: string
  ) {
    const name = /^@katakit\/([^/]+)/.exec(id)?.[1];
    if (!name) return;
    const importer = resolve(import.meta.dirname, '../pkgs', name, 'package.json');
    return (await this.resolve(id, importer, { skipSelf: true }))?.id;
  },
};
