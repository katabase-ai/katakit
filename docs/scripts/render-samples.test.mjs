import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renderSamplePages } from './render-samples.mjs';
import { buildNav } from './generate-nav.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const catalog = JSON.parse(read('../../internal/gallery/shared/resources/catalog.generated.json'));
const pages = renderSamplePages(catalog);
const reviewed = '---\ndocumentationMaturity:\n  level: reviewed\n---\n\n';

test('authored and generated sample data pages carry Reviewed documentation status', () => {
  for (const name of ['README.md', 'using-samples.md', ...Object.keys(pages)]) {
    assert(read(`../pages/sample-data/${name}`).startsWith(`${reviewed}# `), name);
  }
});

test('each source introduction precedes the audio note and table', () => {
  for (const source of catalog.sources) {
    const excerpts = catalog.samples.filter(
      s => s.sourceId === source.id && s.readiness === 'published'
    );
    if (!excerpts.length) continue;
    const note = excerpts.every(s => s.audioOnly) ? 'Audio only.\n\n' : '';
    assert(
      pages['recordings.md'].includes(
        `## ${source.title}\n\n${source.description}\n\n${note}| Excerpt`
      )
    );
  }
  for (const [show, description] of Object.entries(catalog.showDescriptions)) {
    assert(pages['video-links.md'].includes(`## ${show}\n\n${description}\n\n| Video`));
  }
});

test('index links and detail backlinks cover every entry without expanding the sidebar', () => {
  for (const [filename, content] of Object.entries(pages)) {
    assert.equal(read(`../pages/sample-data/${filename}`), content);
  }
  const section = buildNav().find(item => item.slug === 'sample-data');
  assert.equal(section.children.length, 4);
  for (const [directory, entries] of [
    ['recordings', catalog.samples],
    ['video-links', catalog.clips],
    ['research-collections', catalog.collections],
  ]) {
    const index = pages[`${directory}.md`];
    assert(!section.children.find(item => item.slug === `sample-data/${directory}`).children);
    assert(!index.includes('?download=1'));
    for (const entry of entries) {
      if (entry.readiness && entry.readiness !== 'published') continue;
      const path = `${directory}/${entry.id}.md`;
      assert(
        index
          .split('\n')
          .some(line => line.startsWith('|') && line.includes(`[${entry.title}](${path})`))
      );
      assert(!index.includes(entry.description));
      const detail = pages[path];
      assert(detail.startsWith(`${reviewed}# ${entry.title}\n`));
      assert(detail.includes(`](../${directory}.md)`));
      assert(detail.includes(entry.description));
      if (entry.sourceUrl) assert(detail.includes(`](${entry.sourceUrl})`));
      if (directory === 'video-links') {
        assert(index.includes(`## ${entry.show}`));
        assert(index.includes(entry.focus));
        assert(detail.includes(entry.publisherTitle));
        assert(detail.includes(`Active speakers: ${entry.activeSpeakers}`));
        assert(!detail.includes('?download=1'));
      }
      if (entry.readiness === 'published') {
        assert(index.includes('Active speakers'));
        assert(detail.includes(`Active speakers: ${entry.activeSpeakers}`));
        assert(detail.includes(entry.credit));
        assert(detail.includes(entry.review));
        assert(detail.includes(entry.manifestUrl));
        for (const file of entry.artifacts) {
          assert(detail.includes(`](${file.url}?download=1)`));
        }
      }
    }
  }
  assert(pages['recordings.md'].includes('<a id="whose-price-is-25"></a>'));
  assert(pages['video-links.md'].includes('<a id="snl--more-cowbell"></a>'));
  assert(pages['video-links.md'].includes('<a id="friends--pivot"></a>'));
  assert.doesNotMatch(
    Object.values(pages).join('\n'),
    /under consideration|review pending|Night of the Living Dead|Animal Crackers/i
  );
});

test('ICSI links to both audio-only details', () => {
  const collection = pages['research-collections/icsi.md'];
  for (const sample of catalog.samples) {
    if (sample.readiness !== 'published') continue;
    const detail = pages[`recordings/${sample.id}.md`];
    if (sample.sourceId === 'icsi-bmr001') {
      assert(collection.includes(`](../recordings/${sample.id}.md)`));
      assert.equal(sample.activeSpeakers, 3);
    }
    if (sample.audioOnly) {
      assert(!detail.includes('video.mp4'));
      assert.equal(detail.includes('[Play audio]'), sample.readiness === 'published');
    }
  }
});

test('only published recordings appear in indexes and collections; withdrawn links survive', () => {
  const sample = catalog.samples.find(item => item.id === 'ami-design-kickoff');
  const states = ['candidate', 'prepared', 'published', 'retired'];
  const rendered = renderSamplePages({
    ...catalog,
    samples: states.map(readiness => ({ ...sample, id: readiness, title: readiness, readiness })),
  });
  assert.equal(rendered['recordings.md'].match(/^## AMI design meeting/gm)?.length, 1);
  for (const status of states) {
    const detail = rendered[`recordings/${status}.md`];
    for (const index of ['recordings.md', 'research-collections/ami.md']) {
      assert.equal(rendered[index].includes(`recordings/${status}.md`), status === 'published');
    }
    if (status === 'retired') assert(detail.includes('withdrawn'));
    if (status === 'prepared' || status === 'candidate') assert.equal(detail, undefined);
    assert.equal(!!detail?.includes('[Play audio]'), status === 'published');
    assert.equal(!!detail?.includes('[Play video]'), status === 'published');
  }
});
