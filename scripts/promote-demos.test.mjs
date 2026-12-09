import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { promoteDemos, untrackedPromotionFiles, validatePromotion } from './promote-demos.mjs';

const promoteDemo = async (root, name, write) => {
  const [result] = await promoteDemos(root, [name], { write, refreshLockfile: () => {} });
  return result.changes;
};

const setup = t => {
  const root = mkdtempSync(join(tmpdir(), 'katakit-promote-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  put('internal/examples/demos/bingo/package.json', '{"name":"bingo"}');
  put('internal/examples/demos/bingo/src/app.ts', 'new');
  put('examples/demos/bingo/package.json', '{\n  "name": "@katakit/public-demo-bingo"\n}\n');
  put('examples/demos/bingo/src/app.ts', 'old');
  put('examples/demos/bingo/src/obsolete.ts', 'remove');
  return { root, put };
};

test('previews without writing, copies changed files, removes obsolete ones, and is idempotent', async t => {
  const { root, put } = setup(t);
  put('internal/examples/demos/bingo/src/new.ts', 'added');
  put('internal/examples/demos/bingo/dist/ignored.js', 'build output');
  const expected = ['add src/new.ts', 'remove src/obsolete.ts', 'update src/app.ts'];
  assert.deepEqual(await promoteDemo(root, 'bingo'), expected);
  assert.equal(readFileSync(join(root, 'examples/demos/bingo/src/app.ts'), 'utf8'), 'old');
  assert.deepEqual(await promoteDemo(root, 'bingo', true), expected);
  assert.deepEqual(await promoteDemo(root, 'bingo'), []);
  assert.equal(readFileSync(join(root, 'examples/demos/bingo/src/new.ts'), 'utf8'), 'added');
});

test('pins npm latest independently per dependency and resolves each package only once per batch', async t => {
  const { root, put } = setup(t);
  const manifest = {
    dependencies: { '@katakit/core': 'workspace:*', react: '^19.0.0' },
    devDependencies: { '@katakit/transcription': 'workspace:*' },
    optionalDependencies: { '@katakit/core': 'workspace:*' },
    peerDependencies: { '@katakit/react': 'workspace:*' },
  };
  const names = ['bingo', 'other'];
  for (const name of names)
    put(`internal/examples/demos/${name}/package.json`, JSON.stringify(manifest));
  const versions = {
    '@katakit/core': '2.0.0',
    '@katakit/transcription': '1.0.1',
    '@katakit/react': '3.2.0',
  };
  const calls = [];
  const refreshLockfile = t.mock.fn();
  await promoteDemos(root, names, {
    write: true,
    lookup: name => {
      calls.push(name);
      return versions[name];
    },
    refreshLockfile,
  });
  assert.equal(refreshLockfile.mock.callCount(), 1);
  assert.deepEqual(calls, Object.keys(versions));
  for (const name of names) {
    assert.deepEqual(JSON.parse(readFileSync(join(root, `examples/demos/${name}/package.json`))), {
      name: `@katakit/public-demo-${name}`,
      dependencies: { '@katakit/core': '2.0.0', react: '^19.0.0' },
      devDependencies: { '@katakit/transcription': '1.0.1' },
      optionalDependencies: { '@katakit/core': '2.0.0' },
      peerDependencies: { '@katakit/react': '3.2.0' },
    });
  }
});

test('a failed npm lookup leaves every public snapshot unchanged', async t => {
  const { root, put } = setup(t);
  put(
    'internal/examples/demos/other/package.json',
    '{"dependencies":{"@katakit/core":"workspace:*"}}'
  );
  await assert.rejects(
    promoteDemos(root, ['bingo', 'other'], {
      write: true,
      lookup: () => {
        throw new Error('npm unavailable');
      },
    }),
    /npm unavailable/
  );
  assert.equal(readFileSync(join(root, 'examples/demos/bingo/src/app.ts'), 'utf8'), 'old');
});

test('a failed lockfile refresh restores public files so promotion can be retried', async t => {
  const { root, put } = setup(t);
  put('internal/examples/demos/other/package.json', '{"name":"other"}');
  await assert.rejects(
    promoteDemos(root, ['bingo', 'other'], {
      write: true,
      refreshLockfile: () => {
        throw new Error('install failed');
      },
    }),
    /install failed/
  );
  assert.equal(readFileSync(join(root, 'examples/demos/bingo/src/app.ts'), 'utf8'), 'old');
  assert.equal(readFileSync(join(root, 'examples/demos/bingo/src/obsolete.ts'), 'utf8'), 'remove');
  assert.equal(lstatSync(join(root, 'examples/demos/other'), { throwIfNoEntry: false }), undefined);
});

test('rejects unsafe names and symlinks without touching the public copy', async t => {
  const { root } = setup(t);
  await assert.rejects(() => promoteDemo(root, '../bingo', true), /Invalid demo name/);
  symlinkSync('app.ts', join(root, 'internal/examples/demos/bingo/src/link.ts'));
  await assert.rejects(
    () => promoteDemo(root, 'bingo', true),
    /escapes internal\/examples\/shared/
  );
  assert.equal(readFileSync(join(root, 'examples/demos/bingo/src/app.ts'), 'utf8'), 'old');
});

test('inlines approved internal links as regular public files', async t => {
  const { root, put } = setup(t);
  put('internal/examples/shared/app.ts', 'shared source');
  rmSync(join(root, 'internal/examples/demos/bingo/src/app.ts'));
  symlinkSync('../../../shared/app.ts', join(root, 'internal/examples/demos/bingo/src/app.ts'));
  assert.deepEqual(await promoteDemo(root, 'bingo', true), [
    'remove src/obsolete.ts',
    'update src/app.ts',
  ]);
  const publicFile = join(root, 'examples/demos/bingo/src/app.ts');
  assert.equal(readFileSync(publicFile, 'utf8'), 'shared source');
  assert.ok(!lstatSync(publicFile).isSymbolicLink());
  assert.deepEqual(await promoteDemo(root, 'bingo'), []);
});

test('rejects dangling, escaping, chained and directory links before changing public files', async t => {
  const { root, put } = setup(t);
  put('internal/examples/shared/app.ts', 'shared source');
  put('internal/examples/shared/nested/file.ts', 'nested source');
  const link = join(root, 'internal/examples/demos/bingo/src/link.ts');
  for (const [destination, error] of [
    ['../../../shared/missing.ts', /regular file/],
    ['../../../shared/nested', /regular file/],
    ['../../../../../outside.ts', /escapes/],
  ]) {
    symlinkSync(destination, link);
    await assert.rejects(() => promoteDemo(root, 'bingo', true), error);
    rmSync(link);
  }
  symlinkSync('app.ts', join(root, 'internal/examples/shared/alias.ts'));
  symlinkSync('../../../shared/alias.ts', link);
  await assert.rejects(() => promoteDemo(root, 'bingo', true), /regular file/);
  assert.equal(readFileSync(join(root, 'examples/demos/bingo/src/app.ts'), 'utf8'), 'old');
});

test('creates a new public snapshot and excludes generated vendor files', async t => {
  const { root, put } = setup(t);
  rmSync(join(root, 'examples/demos/bingo'), { recursive: true });
  put('internal/examples/demos/bingo/vendor/model.bin', 'generated');
  assert.deepEqual(await promoteDemo(root, 'bingo'), ['add package.json', 'add src/app.ts']);
  assert.deepEqual(await promoteDemo(root, 'bingo', true), ['add package.json', 'add src/app.ts']);
  assert.equal(
    readFileSync(join(root, 'examples/demos/bingo/package.json'), 'utf8'),
    '{\n  "name": "@katakit/public-demo-bingo"\n}\n'
  );
  assert.deepEqual(await promoteDemo(root, 'bingo'), []);
});

test('excludes generated vendor files', async t => {
  const { root, put } = setup(t);
  put('internal/examples/demos/bingo/vendor/model.bin', 'generated');
  assert.deepEqual(await promoteDemo(root, 'bingo'), [
    'remove src/obsolete.ts',
    'update src/app.ts',
  ]);
});

test('rejects a symlinked public file before overwriting any file', async t => {
  const { root } = setup(t);
  rmSync(join(root, 'examples/demos/bingo/src/app.ts'));
  symlinkSync('obsolete.ts', join(root, 'examples/demos/bingo/src/app.ts'));
  await assert.rejects(() => promoteDemo(root, 'bingo', true), /symlink/);
  assert.equal(readFileSync(join(root, 'examples/demos/bingo/src/obsolete.ts'), 'utf8'), 'remove');
});

test('rejects symlinks even inside excluded generated output', async t => {
  const { root } = setup(t);
  mkdirSync(join(root, 'examples/demos/bingo/dist'));
  symlinkSync('src', join(root, 'examples/demos/bingo/dist/linked'));
  assert.deepEqual(await promoteDemo(root, 'bingo'), [
    'remove src/obsolete.ts',
    'update src/app.ts',
  ]);
});

test('detects ignored files that git status would omit from a promotion', t => {
  const { root, put } = setup(t);
  put('.gitignore', '*.secret\n');
  put('internal/examples/demos/bingo/local.secret', 'private');
  put('examples/demos/bingo/local.secret', 'private');
  put('internal/examples/demos/bingo/.env.local', 'private');
  execFileSync('git', ['init', '-q'], { cwd: root });
  execFileSync('git', ['add', '.'], { cwd: root });
  execFileSync(
    'git',
    ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'fixture'],
    { cwd: root }
  );
  assert.deepEqual(untrackedPromotionFiles(root, 'bingo'), [
    'internal/examples/demos/bingo/local.secret',
    'examples/demos/bingo/local.secret',
  ]);
  assert.equal(
    execFileSync('git', ['status', '--porcelain', '--', 'internal/examples/demos/bingo'], {
      cwd: root,
      encoding: 'utf8',
    }).includes('local.secret'),
    false
  );
});

test('refuses an ignored shared source even when the demo link is tracked', t => {
  const { root, put } = setup(t);
  put('.gitignore', '*.secret\n');
  put('internal/examples/shared/private.secret', 'sensitive');
  const link = join(root, 'internal/examples/demos/bingo/src/shared.ts');
  symlinkSync('../../../shared/private.secret', link);
  execFileSync('git', ['init', '-q'], { cwd: root });
  execFileSync('git', ['add', '.'], { cwd: root });
  execFileSync(
    'git',
    ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'fixture'],
    { cwd: root }
  );
  assert.deepEqual(untrackedPromotionFiles(root, 'bingo'), [
    'internal/examples/shared/private.secret',
  ]);
  assert.throws(() => validatePromotion(root, 'bingo'), /not committed to git/);
});

test('a modified tracked shared source is visible to the promotion clean-tree check', t => {
  const { root, put } = setup(t);
  put('internal/examples/shared/app.ts', 'committed');
  execFileSync('git', ['init', '-q'], { cwd: root });
  execFileSync('git', ['add', '.'], { cwd: root });
  execFileSync(
    'git',
    ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'fixture'],
    { cwd: root }
  );
  put('internal/examples/shared/app.ts', 'edited');
  assert.throws(() => validatePromotion(root, 'bingo'), /Commit development and shared changes/);
});
