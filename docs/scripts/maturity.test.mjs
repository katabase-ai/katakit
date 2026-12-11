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
  assert.deepEqual(parseMaturity(markdown), {
    markdown,
    documentationMaturity: { level: 'pure vibes' },
  });
});

test('front matter is removed and the allowed documentation levels are retained', () => {
  for (const level of ['pure vibes', 'reviewed', 'carefully edited']) {
    assert.deepEqual(
      parseMaturity(`---\ndocumentationMaturity:\n  level: ${level}\n---\n\n# A page`),
      {
        markdown: '\n# A page',
        documentationMaturity: { level },
      }
    );
  }
});

test('the note is optional and kept as plain text', () => {
  assert.deepEqual(
    parseMaturity(
      '---\ndocumentationMaturity:\n  note: Check the API: details may change.\n  level: reviewed\n---\n# Title'
    ),
    {
      markdown: '# Title',
      documentationMaturity: { level: 'reviewed', note: 'Check the API: details may change.' },
    }
  );
  assert.deepEqual(parseMaturity('---\ntitle: Example\n---\n# Title'), {
    markdown: '# Title',
    documentationMaturity: { level: 'pure vibes' },
  });
});

test('only explicit feature metadata adds a feature rating', () => {
  for (const level of ['experimental', 'beta', 'stable', 'unknown']) {
    assert.deepEqual(
      parseMaturity(
        `---\nfeatureMaturity:\n  level: ${level}\n  note: Limited by the host.\n---\n# Subject`
      ),
      {
        markdown: '# Subject',
        documentationMaturity: { level: 'pure vibes' },
        featureMaturity: { level, note: 'Limited by the host.' },
      }
    );
  }
  assert.deepEqual(
    parseMaturity(
      '---\ndocumentationMaturity:\n  level: reviewed\nfeatureMaturity:\n  level: unknown\n---\n# Subject'
    ),
    {
      markdown: '# Subject',
      documentationMaturity: { level: 'reviewed' },
      featureMaturity: { level: 'unknown' },
    }
  );
});

test('canonical feature pages keep their own assigned levels, not their parent rating', () => {
  const levels = {
    beta: [
      'reference/core.md',
      'reference/core/make-katakit.md',
      'reference/core/plugins.md',
      'reference/core/effects.md',
      'reference/core/reactive-helpers.md',
      'reference/plugins/persistence.md',
      'reference/react/README.md',
      'reference/react/use-katakit.md',
      'reference/react/use-katakit-init.md',
      'reference/react/use-observable.md',
      'reference/react/use-observable-latest.md',
    ],
    experimental: [
      'starters/README.md',
      'starters/react-web.md',
      'starters/chrome-extension.md',
      'starters/electron.md',
      'starters/obsidian.md',
      'reference/react/katakit-dev-tools.md',
      'reference/react/audio-capture-controls.md',
      'reference/react/microphone-indicator.md',
      'reference/react/transcript-turns.md',
      'reference/plugins/transcript-ingestion.md',
      'reference/transcription.md',
    ],
  };
  for (const [level, files] of Object.entries(levels)) {
    for (const file of files) {
      const page = readFileSync(new URL(`../pages/${file}`, import.meta.url), 'utf8');
      assert.equal(parseMaturity(page).featureMaturity?.level, level, file);
    }
  }
  for (const file of ['reference/README.md', 'concepts/runtime.md']) {
    const page = readFileSync(new URL(`../pages/${file}`, import.meta.url), 'utf8');
    assert.equal(parseMaturity(page).featureMaturity, undefined, file);
  }
  const mcp = readFileSync(new URL('../pages/starters/mcp-app.md', import.meta.url), 'utf8');
  assert.deepEqual(parseMaturity(mcp).featureMaturity, {
    level: 'experimental',
    note: 'A real chat host has not yet rendered this card.',
  });
});

test('invalid or incomplete documentation maturity fails rather than silently defaulting', () => {
  for (const yaml of [
    'documentationMaturity:\n  level: stable',
    'documentationMaturity:',
    'documentationMaturity:\n  note: Missing level',
    'documentationMaturity:\n  level: beta',
    'documentationMaturity:\n  level: reviewed\n  level: carefully edited',
    'documentationMaturity:\n  level: reviewed\ndocumentationMaturity:\n  level: carefully edited',
    'documentationMaturity:\n  level: reviewed\n  unsupported: value',
    'documentationMaturity:\n  level: reviewed\n  notes: Old field',
    'documentationMaturity: reviewed',
  ]) {
    assert.throws(() => parseMaturity(`---\n${yaml}\n---\n# Title`));
  }
});

test('malformed feature metadata fails rather than claiming a status', () => {
  for (const yaml of [
    'featureMaturity:',
    'featureMaturity: beta',
    'featureMaturity:\n  kind: feature\n  level: beta',
    'featureMaturity:\n  kind: starter\n  level: beta',
    'featureMaturity:\n  note: Missing level',
    'featureMaturity:\n  level: approved',
    'featureMaturity:\n  level: stable\n  level: beta',
    'featureMaturity:\n  level: beta\n  extra: value',
    'featureMaturity:\n  level: beta\n  notes: Old field',
    'featureMaturity:\n  level: beta\nfeatureMaturity:\n  level: stable',
  ]) {
    assert.throws(() => parseMaturity(`---\n${yaml}\n---\n# Title`), yaml);
  }
});

test('old maturity object names fail rather than silently losing a rating', () => {
  for (const name of ['maturity', 'subjectMaturity']) {
    assert.throws(() => parseMaturity(`---\n${name}:\n  level: reviewed\n---\n# Title`), name);
  }
});
