import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renderSamples } from './render-samples.mjs';

test('the exported catalogue page matches the gallery snapshot', () => {
  const read = path =>
    readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const catalog = JSON.parse(read('../../gallery/shared/resources/catalog.generated.json'));
  assert.equal(read('../pages/resources/samples.md'), renderSamples(catalog));
});

test('one recording can have independent excerpts and only published files are linked', () => {
  const page = renderSamples({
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
  });
  assert.equal(page.match(/^### Recording$/gm)?.length, 1);
  assert.equal(page.match(/^#### /gm)?.length, 4);
  assert.equal(page.match(/\[Download audio\]/g)?.length, 1);
  assert.match(page, /https:\/\/example.org\/published/);
});
