import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { promoteDemo } from './promote-demos.mjs';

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

test('previews without writing, copies changed files, removes obsolete ones, and is idempotent', t => {
  const { root, put } = setup(t);
  put('internal/examples/demos/bingo/src/new.ts', 'added');
  put('internal/examples/demos/bingo/dist/ignored.js', 'build output');
  const expected = ['add src/new.ts', 'remove src/obsolete.ts', 'update src/app.ts'];
  assert.deepEqual(promoteDemo(root, 'bingo'), expected);
  assert.equal(readFileSync(join(root, 'examples/demos/bingo/src/app.ts'), 'utf8'), 'old');
  assert.deepEqual(promoteDemo(root, 'bingo', true), expected);
  assert.deepEqual(promoteDemo(root, 'bingo'), []);
  assert.equal(readFileSync(join(root, 'examples/demos/bingo/src/new.ts'), 'utf8'), 'added');
});

test('rejects unsafe names and symlinks without touching the public copy', t => {
  const { root } = setup(t);
  assert.throws(() => promoteDemo(root, '../bingo', true), /Invalid demo name/);
  symlinkSync('app.ts', join(root, 'internal/examples/demos/bingo/src/link.ts'));
  assert.throws(() => promoteDemo(root, 'bingo', true), /symlink/);
  assert.equal(readFileSync(join(root, 'examples/demos/bingo/src/app.ts'), 'utf8'), 'old');
});
