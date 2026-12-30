import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { generateSampleCatalogues } from './generate-sample-catalogues.mjs';
import { buildSampleCatalog, excerptMetadata, validateRevision } from './sample-catalog.mjs';

const root = resolve(import.meta.dirname, '..');
const read = path => JSON.parse(readFileSync(resolve(root, 'resources/samples', path)));
const directory = 'revisions/ami-design-kickoff/1';
const kickoff = c => c.samples.find(sample => sample.id === 'ami-design-kickoff');

test('local preparation plans and cue files match the published revision pins', () => {
  const digest = name =>
    hash('sha256', readFileSync(resolve(root, 'resources/samples/preparation', name)));
  for (const plan of ['batch.json', 'icsi.json', 'addresses.json', 'farewell.json']) {
    for (const cut of read(`preparation/${plan}`).cuts) {
      const manifest = read(`revisions/${cut.id}/1/sample.json`);
      if (cut.publishedManifestSha256) {
        assert.equal(cut.publishedManifestSha256, kickoff(read('catalog.json')).manifestSha256);
        continue;
      }
      assert.equal(digest(plan), manifest.recipeSha256, cut.id);
      const pin = manifest.referenceSourceSha256 ?? manifest.referenceSha256;
      if (pin) assert.equal(digest(manifest.cueFile ?? 'speech-cues.txt'), pin, cut.id);
    }
  }
});

test('the public AMI excerpt keeps its reviewed interval and links only its revision', () => {
  const catalog = buildSampleCatalog(read('catalog.json'), root);
  const ami = kickoff(catalog);
  assert.equal(ami.sourceId, 'ami-es2002a');
  assert.deepEqual([ami.sourceStartMs, ami.sourceEndMs, ami.durationMs], [465200, 530800, 65600]);
  assert.equal(ami.artifacts.length, 6);
  for (const file of ami.artifacts) {
    assert(file.url.startsWith('https://katakit-samples.katabase.com/ami-design-kickoff/1/'));
    assert(!file.url.includes('?'));
  }
  assert(!('inputs' in ami));
});

test('a prepared cut keeps its source and timings without exposing delivery links', () => {
  const index = read('catalog.json');
  const { id, sourceId, revision, preparation, titleCue } = index.samples.find(
    s => s.id === 'jfk-moon'
  );
  index.samples = [{ id, sourceId, revision, preparation, titleCue, readiness: 'prepared' }];
  const [moon] = buildSampleCatalog(index, root).samples;
  assert.equal(moon.durationMs, 73200);
  assert.equal(moon.sourceId, 'jfk-rice-1962');
  assert.equal(moon.artifacts, undefined);
  assert.equal(moon.manifestUrl, undefined);
  assert.equal(moon.preparation, undefined);
  index.samples[0].bundle = preparation.bundle;
  assert.throws(() => buildSampleCatalog(index, root), /Unexpected field: bundle/);
});

test('display titles quote one spoken cue and count only identified voices', () => {
  const segments = [
    { id: '1', speaker: 'A', text: 'One phrase,' },
    { id: '2', speaker: 'A', text: 'another phrase.' },
    { id: '3', text: '[Applause]' },
    { id: '4', speaker: 'B', text: 'Yes.' },
  ];
  assert.deepEqual(excerptMetadata(segments, '1'), {
    title: '“One phrase…”',
    titleCue: '1',
    activeSpeakers: 2,
  });
  assert.throws(() => excerptMetadata(segments, '3'), /Missing spoken title cue/);
  assert.throws(() => excerptMetadata(segments, '1', 'One phrase another phrase'), /contiguous/);
  assert.throws(() => excerptMetadata([...segments, { id: '5', text: 'Unknown' }], '1'), /speaker/);
});

test('new source contracts preserve speaker mappings, partial input pins and media kinds', () => {
  const load = id => [
    read(`revisions/${id}/1/prepared.json`),
    read(`revisions/${id}/1/prepared-reference.json`),
  ];
  const [icsi, turns] = load('icsi-action-items');
  assert.equal(
    excerptMetadata(turns.segments, 'I2-1', 'what are our action items?').activeSpeakers,
    3
  );
  turns.segments[0].speaker = 'Z';
  assert.throws(() => validateRevision(icsi, turns), /Unknown speaker/);
  const [speech, cues] = load('michelle-power-of-hope');
  assert.doesNotThrow(() => validateRevision(speech, cues));
  speech.audioOnly = true;
  assert.throws(() => validateRevision(speech, cues), /Media kind mismatch/);
  speech.audioOnly = false;
  speech.indexedRange.speechBytes[1] = speech.indexedRange.sourceBytes + 1;
  assert.throws(() => validateRevision(speech, cues), /Invalid indexed source ranges/);
});

test('reject invalid identities, stale pins and unverified files', () => {
  for (const [mutate, reason] of [
    [c => c.clips.push(c.clips[0]), /Duplicate ID/],
    [c => (c.sources[0].description = ' '), /Missing description/],
    [c => delete c.showDescriptions.SNL, /Missing SNL/],
    [c => (c.samples[0].sourceId = 'missing'), /Unknown source/],
    [c => (c.sources[0].collectionId = 'missing'), /Unknown collection/],
    [c => (c.samples[0].revision = '../'), /match/],
    [c => (kickoff(c).manifestSha256 = '0'.repeat(64)), /Checksum mismatch/],
    [c => (kickoff(c).bundle.bytes = -1), /Invalid byte count/],
    [c => (c.sources[1].clock = 'Another edition'), /Source clock mismatch/],
    [c => c.deferred[0].shortlistIds.push('N1'), /Duplicate shortlist ID/],
    [c => (c.clips[0].sourceUrl = 'http://example.org'), /HTTPS/],
    [c => (c.samples[0].readiness = 'ready'), /Unknown readiness/],
    [c => (c.samples[0].artifacts = []), /Artifacts belong/],
  ]) {
    const index = read('catalog.json');
    mutate(index);
    assert.throws(() => buildSampleCatalog(index, root), reason);
  }
});

test('external quotes are bound to the watch ID and use distinct speaking roles', () => {
  const index = read('catalog.json');
  const clip = index.clips[0];
  const projected = () => buildSampleCatalog(index, root).clips[0];
  assert.equal(projected().activeSpeakers, clip.dialogue.speakers.length);
  assert.equal(projected().dialogue, undefined);
  clip.dialogue.speakers.push(clip.dialogue.speakers[0]);
  assert.throws(projected, /Repeated speaker/);
  delete clip.dialogue.speakers;
  assert.equal(projected().activeSpeakers, undefined);
  clip.dialogue.videoId = index.clips[1].dialogue.videoId;
  assert.throws(projected, /Video evidence mismatch/);
  delete clip.dialogue;
  assert.equal(projected().title, clip.title);
});

test('reject mismatched cuts, missing provenance and invalid media metadata', () => {
  for (const [mutate, reason] of [
    [m => (m.sourceEndMs = m.sourceStartMs), /Invalid cut/],
    [m => (m.credit = ''), /credit/],
    [m => (m.inputs = {}), /Missing source inputs/],
    [m => (m.artifacts['audio.mp3'].durationMs -= 1), /Duration mismatch/],
    [m => (m.artifacts['video.mp4'].streams = []), /Invalid audio/],
    [m => (m.artifacts['reference.txt'].mime = 'audio/mpeg'), /Incorrect MIME/],
    [m => (m.artifacts['audio.mp3'].sha256 = 'bad'), /SHA-256/],
    [(m, r) => (r.sourceStartMs += 1), /Reference mismatch/],
    [(m, r) => (r.segments[0].endMs = 65601), /Invalid cue/],
    [(m, r) => r.segments.push(r.segments[0]), /Duplicate cue/],
  ]) {
    const manifest = read(`${directory}/sample.json`);
    const reference = read(`${directory}/reference.json`);
    mutate(manifest, reference);
    assert.throws(() => validateRevision(manifest, reference), reason);
  }
});

test('check mode reports drift without rewriting and rejects changed transcript bytes', t => {
  const temp = mkdtempSync(resolve(tmpdir(), 'sample-catalog-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  cpSync(resolve(root, 'resources/samples'), resolve(temp, 'resources/samples'), {
    recursive: true,
  });
  const { samples, clips, collections } = read('catalog.json');
  assert.equal(
    generateSampleCatalogues(temp).length,
    4 + samples.length + clips.length + collections.length
  );
  assert.deepEqual(generateSampleCatalogues(temp, true), []);
  const page = 'docs/pages/sample-data/recordings/ami-design-kickoff.md';
  writeFileSync(resolve(temp, page), 'stale');
  assert.deepEqual(generateSampleCatalogues(temp, true), [page]);
  assert.equal(readFileSync(resolve(temp, page), 'utf8'), 'stale');
  const stale = resolve(temp, 'docs/pages/sample-data/recordings/unlisted.md');
  writeFileSync(stale, 'obsolete');
  assert.throws(() => generateSampleCatalogues(temp, true), /Unlisted sample pages/);
  rmSync(stale);
  writeFileSync(resolve(temp, 'resources/samples', directory, 'reference.json'), '{}');
  assert.throws(() => generateSampleCatalogues(temp, true), /Checksum mismatch/);
});

test('publication cannot silently alter prepared cues even with fresh checksums', t => {
  const temp = mkdtempSync(resolve(tmpdir(), 'sample-publication-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const index = read('catalog.json');
  const moon = index.samples.find(s => s.id === 'jfk-moon');
  index.samples = [moon];
  const path = `revisions/${moon.id}/${moon.revision}`;
  const target = resolve(temp, 'resources/samples', path);
  cpSync(resolve(root, 'resources/samples', path), target, { recursive: true });
  const manifest = read(`${path}/sample.json`);
  const reference = read(`${path}/reference.json`);
  reference.segments[0].text = 'Unreviewed change';
  const data = JSON.stringify(reference);
  writeFileSync(resolve(target, 'reference.json'), data);
  Object.assign(manifest.artifacts['reference.json'], {
    sha256: hash('sha256', data),
    bytes: Buffer.byteLength(data),
  });
  const updated = JSON.stringify(manifest);
  writeFileSync(resolve(target, 'sample.json'), updated);
  moon.manifestSha256 = hash('sha256', updated);
  assert.throws(() => buildSampleCatalog(index, temp), /Reference changed/);
});
