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

test('untagged pages default to pure vibes without changing their Markdown', () => {
  const markdown = '# A page\n\n---\n\nContent';
  assert.deepEqual(parseMaturity(markdown), { markdown, maturity: { level: 'pure vibes' } });
});

test('front matter is removed and the allowed maturity levels are retained', () => {
  for (const level of ['pure vibes', 'reviewed', 'carefully edited']) {
    assert.deepEqual(parseMaturity(`---\nmaturity:\n  level: ${level}\n---\n\n# A page`), {
      markdown: '\n# A page',
      maturity: { level },
    });
  }
});

test('notes are optional and kept as plain text', () => {
  assert.deepEqual(
    parseMaturity(
      '---\nmaturity:\n  notes: Check the API: details may change.\n  level: reviewed\n---\n# Title'
    ),
    {
      markdown: '# Title',
      maturity: { level: 'reviewed', notes: 'Check the API: details may change.' },
    }
  );
  assert.deepEqual(parseMaturity('---\ntitle: Example\n---\n# Title'), {
    markdown: '# Title',
    maturity: { level: 'pure vibes' },
  });
});

test('only explicit subject metadata adds a separate feature or starter rating', () => {
  for (const kind of ['feature', 'starter']) {
    for (const level of ['experimental', 'beta', 'stable', 'unknown']) {
      assert.deepEqual(
        parseMaturity(
          `---\nsubjectMaturity:\n  kind: ${kind}\n  level: ${level}\n  notes: Limited by the host.\n---\n# Subject`
        ),
        {
          markdown: '# Subject',
          maturity: { level: 'pure vibes' },
          subjectMaturity: { kind, level, notes: 'Limited by the host.' },
        }
      );
    }
  }
  assert.deepEqual(
    parseMaturity(
      '---\nmaturity:\n  level: reviewed\nsubjectMaturity:\n  kind: feature\n  level: unknown\n---\n# Subject'
    ),
    {
      markdown: '# Subject',
      maturity: { level: 'reviewed' },
      subjectMaturity: { kind: 'feature', level: 'unknown' },
    }
  );
});

test('invalid or incomplete maturity values fail rather than silently defaulting', () => {
  for (const yaml of [
    'maturity:\n  level: stable',
    'maturity:',
    'maturity:\n  notes: Missing level',
    'maturity:\n  level: beta',
    'maturity:\n  level: reviewed\n  level: carefully edited',
    'maturity:\n  level: reviewed\nmaturity:\n  level: carefully edited',
    'maturity:\n  level: reviewed\n  unsupported: value',
    'maturity: reviewed',
  ]) {
    assert.throws(() => parseMaturity(`---\n${yaml}\n---\n# Title`));
  }
});

test('malformed subject metadata fails rather than claiming a status', () => {
  for (const yaml of [
    'subjectMaturity:',
    'subjectMaturity: beta',
    'subjectMaturity:\n  level: beta',
    'subjectMaturity:\n  kind: feature',
    'subjectMaturity:\n  kind: type\n  level: unknown',
    'subjectMaturity:\n  kind: starter\n  level: approved',
    'subjectMaturity:\n  kind: starter\n  level: stable\n  kind: feature',
    'subjectMaturity:\n  kind: feature\n  level: beta\n  extra: value',
    'subjectMaturity:\n  kind: feature\n  level: beta\nsubjectMaturity:\n  kind: starter\n  level: beta',
  ]) {
    assert.throws(() => parseMaturity(`---\n${yaml}\n---\n# Title`), yaml);
  }
});
