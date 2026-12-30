import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { generateSampleCatalogues } from './generate-sample-catalogues.mjs';
import { buildSampleCatalog, excerptMetadata, validateRevision } from './sample-catalog.mjs';

import { verifySampleMetadata } from './verify-sample-metadata.mjs';

const root = resolve(import.meta.dirname, '..');
const read = path => JSON.parse(readFileSync(resolve(root, 'resources/samples', path)));

const kickoff = c => c.samples.find(sample => sample.id === 'ami-design-kickoff');

test('preparation plans identify the same sources, cuts and archived A2 pins', () => {
  const { samples } = read('catalog.json');
  for (const plan of ['batch.json', 'icsi.json', 'addresses.json', 'farewell.json']) {
    for (const cut of read(`preparation/${plan}`).cuts) {
      const sample = samples.find(s => s.id === cut.id);
      assert.equal(sample.sourceId, cut.sourceId);
      if (cut.publishedManifestSha256) {
        assert.equal(sample.manifestSha256, cut.publishedManifestSha256);
        assert.equal(sample.bundle.sha256, cut.publishedBundleSha256);
      } else {
        assert.equal(sample.sourceStartMs, cut.sourceStartMs);
        assert.equal(sample.sourceEndMs, cut.sourceEndMs);
      }
    }
  }
});

test('the public AMI excerpt keeps its reviewed interval and links only its revision', () => {
  const catalog = buildSampleCatalog(read('catalog.json'));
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

test('unpublished entries cannot expose file pins', () => {
  const index = read('catalog.json');
  const { id, sourceId, revision, title, description, bundle } = kickoff(index);
  index.samples = [{ id, sourceId, revision, title, description, readiness: 'prepared' }];
  const [sample] = buildSampleCatalog(index).samples;
  assert.equal(sample.manifestUrl, undefined);
  assert.equal(sample.artifacts, undefined);
  index.samples[0].bundle = bundle;
  assert.throws(() => buildSampleCatalog(index), /Unexpected field: bundle/);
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

test('reject invalid identities, stale pins and unverified files', () => {
  for (const [mutate, reason] of [
    [c => c.clips.push(c.clips[0]), /Duplicate ID/],
    [c => (c.sources[0].description = ' '), /Missing description/],
    [c => delete c.showDescriptions.SNL, /Missing SNL/],
    [c => (c.samples[0].sourceId = 'missing'), /Unknown source/],
    [c => (c.sources[0].collectionId = 'missing'), /Unknown collection/],
    [c => (c.samples[0].revision = '../'), /match/],
    [c => (kickoff(c).manifestSha256 = 'bad'), /SHA-256/],
    [c => (kickoff(c).bundle.bytes = -1), /Invalid byte count/],
    [c => (kickoff(c).activeSpeakers = 0), /speaker count/],
    [c => (kickoff(c).sourceEndMs = 0), /Invalid cut/],
    [c => delete kickoff(c).files['reference.json'], /Missing reference/],
    [c => (kickoff(c).files['audio.mp3'].sha256 = 'bad'), /SHA-256/],
    [c => (kickoff(c).files['audio.mp3'].streams = []), /Unexpected field/],
    [c => (kickoff(c).files['extra.mp3'] = {}), /Unexpected field/],
    [c => c.deferred[0].shortlistIds.push('N1'), /Duplicate shortlist ID/],
    [c => (c.clips[0].sourceUrl = 'http://example.org'), /HTTPS/],
    [c => (c.samples[0].readiness = 'ready'), /Unknown readiness/],
    [c => (c.samples[0].artifacts = []), /Unexpected field/],
  ]) {
    const index = read('catalog.json');
    mutate(index);
    assert.throws(() => buildSampleCatalog(index), reason);
  }
});

test('external quotes are bound to the watch ID and use distinct speaking roles', () => {
  const index = read('catalog.json');
  const clip = index.clips[0];
  const projected = () => buildSampleCatalog(index).clips[0];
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

// Minimal synthetic hosted data with a different editorial and immutable title.
const fixture = () => {
  const index = read('catalog.json');
  const pin = data => ({ bytes: Buffer.byteLength(data), sha256: hash('sha256', data) });
  const sample = kickoff(index);
  index.samples = [sample];
  const source = index.sources.find(item => item.id === sample.sourceId);
  const baseUrl = `https://katakit-samples.katabase.com/${sample.id}/1/`;
  const bounds = { sourceId: source.id, sourceStartMs: 500, sourceEndMs: 1500 };
  const reference = {
    ...bounds,
    alignment: 'Manual',
    review: 'Checked',
    segments: [
      { id: '1', text: 'Hello.', startMs: 0, endMs: 400, speaker: 'A' },
      { id: '2', text: '[Applause]', startMs: 400, endMs: 980 },
    ],
  };
  const file = mime => ({ ...pin(mime), mime });
  const manifest = {
    ...bounds,
    id: sample.id,
    revision: '1',
    readiness: 'published',
    baseUrl,
    title: 'A greeting',
    description: sample.description,
    credit: source.recording.credit,
    language: 'en',
    review: reference.review,
    clock: source.clock,
    sourcePage: source.sourceUrl,
    license: 'CC BY',
    licenseEvidence: source.recording.licenseEvidence,
    encoding: 'mono',
    encoder: 'test',
    scriptSha256: hash('sha256', readFileSync(resolve(root, 'scripts/prepare-ami-a2.py'))),
    inputs: { mix: { url: 'https://example.org/input', sha256: pin('input').sha256 } },
    speakers: { A: 'alice' },
    artifacts: {
      'audio.mp3': {
        ...file('audio/mpeg'),
        durationMs: 1000,
        streams: [{ codec_name: 'mp3', sample_rate: 16000, channels: 1 }],
      },
      'captions.vtt': file('text/vtt'),
      'reference.txt': file('text/plain'),
      'reference.json': { ...pin(JSON.stringify(reference)), mime: 'application/json' },
    },
  };
  const files = Object.fromEntries(
    Object.entries(manifest.artifacts).map(([name, { bytes, sha256 }]) => [name, { bytes, sha256 }])
  );
  Object.assign(sample, bounds, {
    title: '“Hello.”',
    titleCue: '1',
    activeSpeakers: 1,
    originalTitle: manifest.title,
    alignment: reference.alignment,
    review: reference.review,
    files,
    manifestSha256: pin(JSON.stringify(manifest)).sha256,
  });
  const request = async (url, options) => {
    assert.equal(options.redirect, 'error');
    if (url === baseUrl + 'sample.json') return Response.json(manifest);
    assert.equal(url, baseUrl + 'reference.json');
    return Response.json(reference);
  };
  return { index, manifest, reference, sample, request };
};

test('explicit verification checks pinned bytes, quote evidence, counts and file metadata', async () => {
  const { index, request } = fixture();
  assert.equal(await verifySampleMetadata(index, request), 1);
  for (const [mutate, reason] of [
    [f => (f.manifest.title = 'tampered'), /sample.json: Checksum mismatch/],
    [f => (f.reference.segments[0].text = 'tampered'), /reference.json: Checksum mismatch/],
    [f => (f.sample.title = '“Wrong.”'), /Quoted title mismatch/],
    [f => (f.sample.activeSpeakers = 2), /speaker count mismatch/],
    [f => f.sample.files['audio.mp3'].bytes++, /Artifact pins mismatch/],
    [f => f.sample.sourceStartMs++, /sourceStartMs/],
    [f => (f.sample.originalTitle = 'Wrong'), /Original title mismatch/],
  ]) {
    const f = fixture();
    mutate(f);
    await assert.rejects(verifySampleMetadata(f.index, f.request), reason);
  }
});

test('metadata failures identify the affected URL and never fall back to stale data', async () => {
  const { index } = fixture();
  await assert.rejects(
    verifySampleMetadata(index, async () => new Response(null, { status: 503 })),
    /sample.json: HTTP 503/
  );
  await assert.rejects(
    verifySampleMetadata(index, async () => {
      throw new Error('offline');
    }),
    /sample.json: offline/
  );
});

test('reject mismatched cuts, missing provenance and invalid media metadata', () => {
  for (const [mutate, reason] of [
    [m => (m.sourceEndMs = m.sourceStartMs), /Invalid cut/],
    [m => (m.credit = ''), /credit/],
    [m => (m.inputs = {}), /Missing source inputs/],
    [m => (m.artifacts['audio.mp3'].durationMs -= 1), /Duration mismatch/],
    [m => (m.artifacts['audio.mp3'].streams = []), /Invalid audio/],
    [m => (m.audioOnly = false), /Media kind mismatch/],
    [(m, r) => (r.segments[0].speaker = 'B'), /Unknown speaker/],
    [
      m =>
        (m.indexedRange = {
          headerBytes: [0, 1],
          speechBytes: [10, 30],
          sourceBytes: 20,
          headerSha256: m.scriptSha256,
          speechSha256: m.scriptSha256,
        }),
      /Invalid indexed/,
    ],
    [m => (m.artifacts['reference.txt'].mime = 'audio/mpeg'), /Incorrect MIME/],
    [m => (m.artifacts['audio.mp3'].sha256 = 'bad'), /SHA-256/],
    [(m, r) => (r.sourceStartMs += 1), /Reference mismatch/],
    [(m, r) => (r.segments[0].endMs = 65601), /Invalid cue/],
    [(m, r) => r.segments.push(r.segments[0]), /Duplicate cue/],
  ]) {
    const { manifest, reference } = fixture();
    mutate(manifest, reference);
    assert.throws(() => validateRevision(manifest, reference), reason);
  }
});

test('generation needs only the catalogue and check mode reports drift without rewriting', t => {
  const temp = mkdtempSync(resolve(tmpdir(), 'sample-catalog-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  mkdirSync(resolve(temp, 'resources/samples'), { recursive: true });
  writeFileSync(
    resolve(temp, 'resources/samples/catalog.json'),
    JSON.stringify(read('catalog.json'))
  );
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
});
