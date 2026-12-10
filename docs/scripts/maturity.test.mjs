import assert from 'node:assert/strict';
import { test } from 'node:test';
import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseMaturity } from '../src/maturity.ts';

test('all authored pages have valid maturity metadata', () => {
  const pages = fileURLToPath(new URL('../pages/', import.meta.url));
  for (const file of globSync('**/*.md', { cwd: pages })) {
    assert.doesNotThrow(
      () => parseMaturity(readFileSync(new URL(`../pages/${file}`, import.meta.url), 'utf8')),
      file
    );
  }
});

test('untagged pages show unknown without changing their Markdown', () => {
  const markdown = '# A page\n\n---\n\nContent';
  assert.deepEqual(parseMaturity(markdown), { markdown, maturity: { level: 'unknown' } });
});

test('front matter is removed and the allowed maturity levels are retained', () => {
  for (const level of ['experimental', 'beta', 'approved']) {
    assert.deepEqual(parseMaturity(`---\nmaturity:\n  level: ${level}\n---\n\n# A page`), {
      markdown: '\n# A page',
      maturity: { level },
    });
  }
});

test('notes are optional and kept as plain text', () => {
  assert.deepEqual(
    parseMaturity(
      '---\nmaturity:\n  notes: Check the API: details may change.\n  level: beta\n---\n# Title'
    ),
    {
      markdown: '# Title',
      maturity: { level: 'beta', notes: 'Check the API: details may change.' },
    }
  );
  assert.deepEqual(parseMaturity('---\ntitle: Example\n---\n# Title'), {
    markdown: '# Title',
    maturity: { level: 'unknown' },
  });
});

test('invalid or incomplete maturity values fail rather than silently appearing unknown', () => {
  for (const yaml of [
    'maturity:\n  level: stable',
    'maturity:',
    'maturity:\n  notes: Missing level',
    'maturity:\n  level: beta\n  level: approved',
    'maturity:\n  level: beta\nmaturity:\n  level: approved',
    'maturity:\n  level: beta\n  unsupported: value',
    'maturity: beta',
  ]) {
    assert.throws(() => parseMaturity(`---\n${yaml}\n---\n# Title`));
  }
});
