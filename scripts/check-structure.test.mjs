import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { checkStructure } from './check-structure.mjs';

const fixture = t => {
  const root = mkdtempSync(join(tmpdir(), 'katakit-structure-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const manifest = (path, change) => {
    const file = join(root, path, 'package.json');
    const value = JSON.parse(readFileSync(file, 'utf8'));
    change(value);
    writeFileSync(file, JSON.stringify(value));
  };
  write(
    'pnpm-workspace.yaml',
    "packages:\n  - 'pkgs/*'\n  - 'internal/pkgs/*'\n  - 'internal/examples/demos/*'\n  - 'internal/examples/shared'\n  - 'examples/demos/*'\n  - 'docs'\n  - 'internal/gallery'\n  - 'gallery'\n\nlinkWorkspacePackages: false\n"
  );
  write(
    'pkgs/core/package.json',
    JSON.stringify({
      name: '@katakit/core',
      version: '0.0.0',
      publishConfig: { access: 'public' },
      devDependencies: { '@katakit/docs-export': 'workspace:*' },
    })
  );
  write('pkgs/core/src/index.ts', 'export const value = 1;');
  write(
    'internal/examples/shared/package.json',
    JSON.stringify({
      name: '@katakit/demo-shared',
      private: true,
      dependencies: { '@katakit/core': 'workspace:*' },
    })
  );
  write(
    'internal/pkgs/docs-export/package.json',
    JSON.stringify({ name: '@katakit/docs-export', private: true })
  );
  write('internal/site-ui/styles.css', "@import './components.css';");
  write('internal/site-ui/components.css', '.site-button { display: block; }');
  for (const [path, name] of [
    ['internal/examples/demos/bingo', '@katakit/demo-bingo'],
    [
      'internal/examples/demos/side-by-side-transcription',
      '@katakit/demo-side-by-side-transcription',
    ],
    ['examples/demos/bingo', '@katakit/public-demo-bingo'],
    ['internal/examples/demos/transcript-cleanup', '@katakit/demo-transcript-cleanup'],
    ['examples/demos/transcript-cleanup', '@katakit/public-demo-transcript-cleanup'],
    [
      'examples/demos/side-by-side-transcription',
      '@katakit/public-demo-side-by-side-transcription',
    ],
    ['internal/gallery', '@katakit/gallery-dev'],
    ['gallery', '@katakit/gallery'],
    ['examples/starters/react-web', '@katakit/react-starter'],
  ]) {
    write(
      `${path}/package.json`,
      JSON.stringify({
        name,
        private: true,
        scripts: { build: 'vite build' },
        dependencies: { '@katakit/core': path.startsWith('internal/') ? 'workspace:*' : '0.0.0' },
      })
    );
    write(`${path}/README.md`, '# Example');
    write(`${path}/LICENSE`, 'fixture license');
    write(`${path}/src/main.ts`, 'export const value = 1;');
  }
  write('internal/gallery/shared/view.ts', "import '../../examples/demos/bingo/src/main';");
  write(
    'internal/gallery/shared/cleanup-view.ts',
    "import '../../examples/demos/transcript-cleanup/src/CleanupDemo';"
  );
  write(
    'examples/demos/transcript-cleanup/src/CleanupDemo.tsx',
    'export const CleanupDemo = () => null;'
  );
  write(
    'internal/gallery/shared/comparison.ts',
    "import '../../examples/demos/side-by-side-transcription/src/main';"
  );
  write('internal/gallery/shared/style.css', "@import '../../site-ui/components.css';");
  return { root, write, manifest };
};
const rejects = (t, mutate, expected) => {
  const setup = fixture(t);
  mutate(setup);
  assert.ok(
    checkStructure(setup.root).some(problem => expected.test(problem)),
    `Expected ${expected}`
  );
};

test('public libraries, private tools, CSS assets, composed gallery, and independent examples pass', t => {
  const { root } = fixture(t);
  assert.deepEqual(checkStructure(root), []);
});
test('private packages cannot live under pkgs', t =>
  rejects(
    t,
    ({ manifest }) =>
      manifest('pkgs/core', value => {
        value.private = true;
      }),
    /pkgs\/ requires/
  ));
test('an editable demo using shared files must provide their dependencies', t =>
  rejects(
    t,
    ({ manifest, root, write }) => {
      write('internal/examples/shared/view.ts', 'export const value = 1;');
      symlinkSync(
        '../../../shared/view.ts',
        join(root, 'internal/examples/demos/bingo/src/view.ts')
      );
      manifest('internal/examples/shared', shared => {
        shared.dependencies.react = '^19.0.0';
      });
    },
    /must declare react to use inlined shared files/
  ));
test('an editable demo without shared files need not declare their dependencies', t => {
  const { root, manifest } = fixture(t);
  manifest('internal/examples/shared', shared => {
    shared.dependencies.react = '^19.0.0';
  });
  assert.deepEqual(checkStructure(root), []);
});
test('demos must not depend on the shared package itself', t =>
  rejects(
    t,
    ({ manifest }) =>
      manifest('internal/examples/demos/bingo', demo => {
        demo.dependencies['@katakit/demo-shared'] = 'workspace:*';
      }),
    /@katakit\/demo-shared cannot depend on a private workspace package/
  ));
test('internal build tools must stay private', t =>
  rejects(
    t,
    ({ manifest }) =>
      manifest('internal/pkgs/docs-export', value => {
        delete value.private;
      }),
    /tool packages must declare private/
  ));
test('published runtime dependencies cannot include private tools', t =>
  rejects(
    t,
    ({ manifest }) =>
      manifest('pkgs/core', value => {
        value.dependencies = { '@katakit/docs-export': 'workspace:*' };
      }),
    /cannot distribute a private tool/
  ));
test('published source cannot reach into internal assets', t =>
  rejects(
    t,
    ({ write }) =>
      write('pkgs/core/src/index.ts', "import '../../../internal/site-ui/styles.css';"),
    /escapes its library directory/
  ));
test('published source cannot import private package entry points', t =>
  rejects(
    t,
    ({ write }) => write('pkgs/core/src/index.ts', "import '@katakit/docs-export/private';"),
    /cannot import private workspace package/
  ));
test('feature demos cannot import a sibling example', t =>
  rejects(
    t,
    ({ write }) =>
      write('examples/demos/bingo/src/main.ts', "import '../../../../gallery/shared/view';"),
    /escapes its demo directory/
  ));
test('literal template-string imports cannot escape an example', t =>
  rejects(
    t,
    ({ write }) =>
      write(
        'internal/examples/demos/bingo/src/main.ts',
        'void import(`../../../../gallery/shared/view`);'
      ),
    /escapes its demo directory/
  ));
test('editable demos reject registry pins for Katakit packages', t =>
  rejects(
    t,
    ({ manifest }) =>
      manifest('internal/examples/demos/bingo', value => {
        value.dependencies['@katakit/core'] = '0.0.0';
      }),
    /must use workspace:\*/
  ));
test('public demo manifests reject workspace protocols', t =>
  rejects(
    t,
    ({ manifest }) =>
      manifest('examples/demos/bingo', value => {
        value.dependencies['@katakit/core'] = 'workspace:*';
      }),
    /must use an installable registry version/
  ));
test('examples cannot add private workspace dependencies with ordinary versions', t =>
  rejects(
    t,
    ({ manifest }) =>
      manifest('gallery', value => {
        value.dependencies['@katakit/docs-export'] = '0.0.0';
      }),
    /cannot depend on a private workspace package/
  ));
test('gallery composition does not allow arbitrary repository imports', t =>
  rejects(
    t,
    ({ write }) => write('gallery/shared/view.ts', "import '../../pkgs/core/src/index';"),
    /escapes its gallery directory/
  ));
test('the public gallery cannot reach editable demos', t =>
  rejects(
    t,
    ({ write }) =>
      write(
        'gallery/shared/view.ts',
        "import '../../internal/examples/demos/side-by-side-transcription/src/main';"
      ),
    /escapes its gallery directory/
  ));
test('the public gallery must not import editable cleanup sources directly', t =>
  rejects(
    t,
    ({ write }) =>
      write(
        'gallery/shared/cleanup-view.ts',
        "import '../../internal/examples/demos/transcript-cleanup/src/CleanupDemo';"
      ),
    /escapes its gallery directory/
  ));
test('the editable gallery cannot import comparison files outside the demo source', t =>
  rejects(
    t,
    ({ write }) =>
      write(
        'internal/gallery/shared/view.ts',
        "import '../../examples/demos/side-by-side-transcription/tests/helper';"
      ),
    /escapes its gallery directory/
  ));
test('the public gallery cannot reach a separately promoted demo', t =>
  rejects(
    t,
    ({ write }) => write('gallery/shared/view.ts', "import '../../examples/demos/bingo/src/main';"),
    /escapes its gallery directory/
  ));
test('the editable gallery requires workspace libraries', t =>
  rejects(
    t,
    ({ manifest }) =>
      manifest('internal/gallery', value => {
        value.dependencies['@katakit/core'] = '0.1.0';
      }),
    /must use workspace:\*/
  ));
test('the comparison demo cannot borrow the original transcription demo at runtime', t =>
  rejects(
    t,
    ({ write }) =>
      write(
        'internal/examples/demos/side-by-side-transcription/src/main.ts',
        "import '../../transcription/src/main';"
      ),
    /escapes its demo directory/
  ));
test('development demos cannot import public snapshots', t =>
  rejects(
    t,
    ({ write }) =>
      write(
        'internal/examples/demos/bingo/src/main.ts',
        "import '../../../../../examples/demos/bingo/src/main';"
      ),
    /escapes its demo directory/
  ));
test('transcript cleanup does not inherit the gallery composition exception', t =>
  rejects(
    t,
    ({ write }) =>
      write(
        'internal/examples/demos/transcript-cleanup/src/CleanupDemo.tsx',
        "import '../../../../../gallery/shared/GalleryDemo';"
      ),
    /escapes its demo directory/
  ));
test('public demos cannot import development demos', t =>
  rejects(
    t,
    ({ write }) =>
      write(
        'examples/demos/bingo/src/main.ts',
        "import '../../../../internal/examples/demos/bingo/src/main';"
      ),
    /escapes its demo directory/
  ));
test('gallery copies still require registry dependency versions', t =>
  rejects(
    t,
    ({ manifest }) =>
      manifest('gallery', value => {
        value.dependencies['@katakit/core'] = 'workspace:*';
      }),
    /must use an installable registry version/
  ));
test('CSS assets cannot acquire a package manifest or React source', t => {
  const { root, write } = fixture(t);
  write('internal/site-ui/package.json', '{"private":true}');
  write('internal/site-ui/Button.tsx', 'export const Button = () => <button />;');
  const problems = checkStructure(root);
  assert.ok(problems.some(problem => problem.includes('manifests belong directly')));
  assert.ok(problems.some(problem => problem.includes('Button.tsx: internal/site-ui is CSS-only')));
});
test('shared CSS cannot import files elsewhere in the repository', t =>
  rejects(
    t,
    ({ write }) =>
      write('internal/site-ui/styles.css', "@import '../../gallery/shared/style.css';"),
    /shared CSS imports must stay inside/
  ));
test('other private tools cannot create manifests outside internal/pkgs', t =>
  rejects(
    t,
    ({ write }) => write('internal/loose-tool/package.json', '{"private":true}'),
    /manifests belong directly/
  ));
test('starters and plain assets cannot become workspace packages', t =>
  rejects(
    t,
    ({ write }) =>
      write('pnpm-workspace.yaml', "packages:\n  - 'pkgs/*'\n  - 'examples/*'\n  - 'internal/*'\n"),
    /starters and plain assets stay outside/
  ));
test('old root example directories are rejected', t =>
  rejects(t, ({ write }) => write('templates/old/package.json', '{}'), /examples belong under/));
test('symlinks in example sources are rejected', { skip: process.platform === 'win32' }, t =>
  rejects(
    t,
    ({ root }) => symlinkSync('main.ts', join(root, 'examples/demos/bingo/src/linked.ts')),
    /must be regular files, not symlinks/
  )
);
test(
  'editable demos may link regular shared files, while public demos may not',
  { skip: process.platform === 'win32' },
  t => {
    const { root, write } = fixture(t);
    write('internal/examples/shared/ui.ts', 'export const shared = 1;');
    symlinkSync('../../../shared/ui.ts', join(root, 'internal/examples/demos/bingo/src/ui.ts'));
    assert.deepEqual(checkStructure(root), []);
    symlinkSync('main.ts', join(root, 'examples/demos/bingo/src/link.ts'));
    assert.ok(checkStructure(root).some(problem => /must be regular files/.test(problem)));
  }
);
test(
  'editable demo links cannot escape the internal shared directory',
  { skip: process.platform === 'win32' },
  t =>
    rejects(
      t,
      ({ root }) => symlinkSync('main.ts', join(root, 'internal/examples/demos/bingo/src/link.ts')),
      /escapes internal\/examples\/shared/
    )
);
