import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renderSamplePages } from './render-samples.mjs';

test('the three exported pages match the gallery snapshot and keep entries in their category', () => {
  const read = path =>
    readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const catalog = JSON.parse(read('../../gallery/shared/resources/catalog.generated.json'));
  const pages = renderSamplePages(catalog);
  for (const [filename, content] of Object.entries(pages)) {
    assert.equal(read(`../pages/sample-data/${filename}`), content);
    assert.ok(content.endsWith('\n'));
  }
  for (const [filename, entries] of [
    ['recordings.md', catalog.samples],
    ['video-links.md', catalog.clips],
    ['research-collections.md', catalog.collections],
  ]) {
    for (const entry of entries) {
      for (const [page, content] of Object.entries(pages)) {
        assert.equal(content.includes(entry.description), page === filename);
      }
    }
  }
});

test('one recording can have independent excerpts and only published files are linked', () => {
  const page = renderSamplePages({
    sources: [{ id: 'a', title: 'Recording', sourceUrl: 'https://example.org', credit: 'Speaker' }],
    samples: ['candidate', 'prepared', 'published', 'retired'].map(readiness => ({
      sourceId: 'a',
      id: readiness,
      title: readiness,
      revision: '1',
      description: 'Exchange',
      readiness,
      artifacts: [
        {
          kind: 'audio',
          mimeType: 'audio/mpeg',
          bytes: 1024,
          url: `https://example.org/${readiness}`,
        },
      ],
    })),
    clips: [],
    collections: [],
  })['recordings.md'];
  assert.equal(page.match(/^## Recording$/gm)?.length, 1);
  assert.equal(page.match(/^### /gm)?.length, 4);
  assert.equal(page.match(/\[Download audio\]/g)?.length, 1);
  assert.match(page, /https:\/\/example.org\/published/);
  assert.doesNotMatch(page, /No excerpts are published yet/);
});
